-- =====================================================================
-- Etapa 2 · Migração 2/3 — Funções e triggers (PL/pgSQL)
--
-- Aqui as regras de negócio da Etapa 1 viram código do banco.
-- Vale para qualquer caminho de escrita: tela, script ou SQL direto.
--
-- Funções que escrevem em outras tabelas são SECURITY DEFINER: o
-- usuário não precisa (nem deve) ter permissão direta nessas tabelas.
-- Por isso cada uma confere empresa e perfil por conta própria.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Quem está logado
-- ---------------------------------------------------------------------

create or replace function current_org_id() returns uuid
language sql stable security definer set search_path = public as $$
  select organization_id from profiles where id = auth.uid() and active;
$$;

create or replace function current_user_role() returns user_role
language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid() and active;
$$;

-- Garante perfil e empresa; usado pelas funções de negócio.
create or replace function exigir_perfil(p_org uuid, variadic p_roles user_role[])
returns void language plpgsql stable security definer set search_path = public as $$
begin
  if current_org_id() is null then
    raise exception 'Usuário sem perfil ativo.' using errcode = '42501';
  end if;
  if p_org is distinct from current_org_id() then
    raise exception 'Registro de outra empresa.' using errcode = '42501';
  end if;
  if not current_user_role() = any (p_roles) then
    raise exception 'Perfil "%" não pode executar esta operação.', current_user_role()
      using errcode = '42501';
  end if;
end $$;

-- =====================================================================
-- ESTOQUE
-- =====================================================================

-- ---------------------------------------------------------------------
-- RN01 + snapshots: valida a movimentação antes de gravar
-- Trava a linha do produto (FOR UPDATE) para duas vendas simultâneas
-- do último item não passarem as duas.
-- ---------------------------------------------------------------------
create or replace function trg_movimento_validar() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  p  products%rowtype;
  os service_orders%rowtype;
begin
  select * into p from products where id = new.product_id for update;
  if not found then
    raise exception 'Produto % não existe.', new.product_id;
  end if;

  new.organization_id := coalesce(new.organization_id, p.organization_id);
  if new.organization_id <> p.organization_id then
    raise exception 'Produto pertence a outra empresa.';
  end if;

  if new.service_order_id is not null then
    select * into os from service_orders where id = new.service_order_id;
    if os.organization_id <> new.organization_id then
      raise exception 'Ordem de serviço pertence a outra empresa.';
    end if;
    if os.status <> 'aberta' then
      raise exception 'A OS está %; não aceita retirada nem devolução.', os.status;
    end if;
  end if;

  if new.supplier_id is not null and not exists (
    select 1 from suppliers where id = new.supplier_id and organization_id = new.organization_id
  ) then
    raise exception 'Fornecedor pertence a outra empresa.';
  end if;

  -- RN01: estoque nunca negativo
  if new.quantity < 0 and p.current_stock + new.quantity < 0 then
    raise exception 'Estoque insuficiente de "%" (SKU %): saldo %, saída %.',
      p.name, p.sku, trim_scale(p.current_stock), trim_scale(abs(new.quantity))
      using errcode = '23514';
  end if;

  -- Fotografias do momento (custo para margem, preço para cobrança)
  if new.type <> 'entrada' and new.unit_cost is null then
    new.unit_cost := p.average_cost;
  end if;
  if new.type in ('venda', 'estorno_venda', 'servico', 'devolucao_servico')
     and new.unit_price is null then
    new.unit_price := p.sale_price;
  end if;

  return new;
end $$;

create trigger movimento_validar
  before insert on stock_movements
  for each row execute function trg_movimento_validar();

-- ---------------------------------------------------------------------
-- RN02 + RN09: aplica a movimentação no saldo e no custo médio
-- ---------------------------------------------------------------------
create or replace function trg_movimento_aplicar() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  p products%rowtype;
  novo_custo numeric(12,4);
begin
  select * into p from products where id = new.product_id;

  novo_custo := p.average_cost;
  if new.type = 'entrada' then
    -- custo médio ponderado
    novo_custo := round(
      (p.current_stock * p.average_cost + new.quantity * new.unit_cost)
      / (p.current_stock + new.quantity), 4);
  end if;

  -- libera a trava do RN02 só durante este UPDATE
  perform set_config('app.movimento_em_andamento', 'on', true);
  update products
     set current_stock = current_stock + new.quantity,
         average_cost  = novo_custo
   where id = new.product_id;
  perform set_config('app.movimento_em_andamento', 'off', true);

  return null;
end $$;

create trigger movimento_aplicar
  after insert on stock_movements
  for each row execute function trg_movimento_aplicar();

-- ---------------------------------------------------------------------
-- RN03: o razão é imutável
-- ---------------------------------------------------------------------
create or replace function trg_movimento_imutavel() returns trigger
language plpgsql as $$
begin
  raise exception 'Movimentações de estoque não podem ser alteradas nem apagadas. Registre um estorno ou ajuste.'
    using errcode = '42501';
end $$;

create trigger movimento_imutavel
  before update or delete on stock_movements
  for each row execute function trg_movimento_imutavel();

-- ---------------------------------------------------------------------
-- RN02: saldo e custo médio não se editam à mão
-- ---------------------------------------------------------------------
create or replace function trg_produto_protege_saldo() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if new.current_stock <> 0 or new.average_cost <> 0 then
      raise exception 'Produto nasce com saldo zero. Lance o estoque inicial como entrada ou ajuste.';
    end if;
  elsif (new.current_stock, new.average_cost) is distinct from (old.current_stock, old.average_cost)
        and coalesce(current_setting('app.movimento_em_andamento', true), 'off') <> 'on' then
    raise exception 'Saldo e custo médio só mudam por movimentação de estoque.'
      using errcode = '42501';
  end if;
  return new;
end $$;

create trigger produto_protege_saldo
  before insert or update on products
  for each row execute function trg_produto_protege_saldo();

-- ---------------------------------------------------------------------
-- RN06: alerta de estoque mínimo
-- Abre um alerta quando o saldo chega ao mínimo e fecha quando repõe.
-- O painel lê stock_alerts (dá para assinar via Supabase Realtime).
-- ---------------------------------------------------------------------
create or replace function trg_alerta_estoque() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.min_stock > 0 and new.current_stock <= new.min_stock then
    insert into stock_alerts (organization_id, product_id, stock_at_alert, min_stock)
    values (new.organization_id, new.id, new.current_stock, new.min_stock)
    on conflict (product_id) where resolved_at is null do nothing;
  else
    update stock_alerts set resolved_at = now()
     where product_id = new.id and resolved_at is null;
  end if;
  return null;
end $$;

create trigger alerta_estoque
  after update of current_stock, min_stock on products
  for each row execute function trg_alerta_estoque();

-- ---------------------------------------------------------------------
-- RN07: entrada de compra com conversão de unidade
-- Ex.: 2 rolos de 100 m a R$ 180,00 → +200 m a R$ 1,80/m
-- ---------------------------------------------------------------------
create or replace function registrar_entrada(
  p_product_id        uuid,
  p_qtd_compra        numeric,
  p_custo_unit_compra numeric,
  p_supplier_id       uuid default null,
  p_obs               text default null
) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  p  products%rowtype;
  id_mov bigint;
begin
  select * into p from products where id = p_product_id;
  if not found then raise exception 'Produto não encontrado.'; end if;
  perform exigir_perfil(p.organization_id, 'gestor');

  if p_qtd_compra <= 0 or p_custo_unit_compra < 0 then
    raise exception 'Quantidade deve ser positiva e custo não pode ser negativo.';
  end if;

  insert into stock_movements
    (organization_id, product_id, type, quantity, unit_cost, supplier_id, reason)
  values
    (p.organization_id, p.id, 'entrada',
     p_qtd_compra * p.conversion_factor,
     p_custo_unit_compra / p.conversion_factor,
     p_supplier_id, p_obs)
  returning id into id_mov;

  return id_mov;
end $$;

-- ---------------------------------------------------------------------
-- RF06: ajuste de inventário a partir da contagem física
-- ---------------------------------------------------------------------
create or replace function ajustar_inventario(
  p_product_id uuid, p_contagem numeric, p_motivo text
) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  p products%rowtype;
  dif numeric;
  id_mov bigint;
begin
  select * into p from products where id = p_product_id;
  if not found then raise exception 'Produto não encontrado.'; end if;
  perform exigir_perfil(p.organization_id, 'gestor');

  if p_contagem < 0 then raise exception 'Contagem não pode ser negativa.'; end if;
  dif := p_contagem - p.current_stock;
  if dif = 0 then return null; end if;

  insert into stock_movements (organization_id, product_id, type, quantity, reason)
  values (p.organization_id, p.id, 'ajuste', dif, p_motivo)
  returning id into id_mov;
  return id_mov;
end $$;

-- =====================================================================
-- VENDAS DE BALCÃO
-- =====================================================================

-- ---------------------------------------------------------------------
-- Item de venda: valida e congela preço (RN08)
-- ---------------------------------------------------------------------
create or replace function trg_item_venda_validar() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  s sales%rowtype;
  p products%rowtype;
begin
  select * into s from sales where id = new.sale_id for update;
  if s.status <> 'aberta' then
    raise exception 'A venda está %; não aceita itens.', s.status;
  end if;

  select * into p from products where id = new.product_id;
  if p.organization_id <> s.organization_id then
    raise exception 'Produto pertence a outra empresa.';
  end if;
  if not p.active then
    raise exception 'Produto "%" está inativo.', p.name;
  end if;

  new.organization_id := s.organization_id;
  new.unit_price := coalesce(new.unit_price, p.sale_price);
  new.unit_cost  := p.average_cost;
  return new;
end $$;

create trigger item_venda_validar
  before insert on sale_items
  for each row execute function trg_item_venda_validar();

-- ---------------------------------------------------------------------
-- Item gravado → baixa no estoque + total da venda
-- (antes chamado de trigger_update_stock_on_sale)
-- ---------------------------------------------------------------------
create or replace function trg_item_venda_baixar() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into stock_movements
    (organization_id, product_id, type, quantity, unit_cost, unit_price, sale_id)
  values
    (new.organization_id, new.product_id, 'venda', -new.quantity,
     new.unit_cost, new.unit_price, new.sale_id);

  update sales set total = total + new.subtotal where id = new.sale_id;
  return null;
end $$;

create trigger item_venda_baixar
  after insert on sale_items
  for each row execute function trg_item_venda_baixar();

-- ---------------------------------------------------------------------
-- Item removido de venda ABERTA → devolve ao estoque
-- Item não se edita: remove e lança de novo.
-- ---------------------------------------------------------------------
create or replace function trg_item_venda_alterar() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  s sales%rowtype;
begin
  if tg_op = 'UPDATE' then
    raise exception 'Item de venda não se edita. Remova e lance de novo.';
  end if;

  select * into s from sales where id = old.sale_id for update;
  if s.status <> 'aberta' then
    raise exception 'A venda está %; para desfazer, cancele a venda.', s.status;
  end if;

  insert into stock_movements
    (organization_id, product_id, type, quantity, unit_cost, unit_price, sale_id, reason)
  values
    (old.organization_id, old.product_id, 'estorno_venda', old.quantity,
     old.unit_cost, old.unit_price, old.sale_id, 'Item removido da venda');

  update sales set total = total - old.subtotal where id = old.sale_id;
  return old;
end $$;

create trigger item_venda_alterar
  before update or delete on sale_items
  for each row execute function trg_item_venda_alterar();

-- ---------------------------------------------------------------------
-- Ciclo de vida da venda: aberta → fechada → (cancelada)
-- ---------------------------------------------------------------------
create or replace function trg_venda_transicao() returns trigger
language plpgsql as $$
begin
  if old.status = 'cancelada' then
    raise exception 'Venda cancelada não pode ser alterada.';
  end if;
  if old.status = 'fechada' and new.status = 'aberta' then
    raise exception 'Venda fechada não volta a ficar aberta.';
  end if;
  if old.status = 'fechada' and new.status = 'fechada'
     and (new.total, new.payment_method, new.client_id)
         is distinct from (old.total, old.payment_method, old.client_id) then
    raise exception 'Venda fechada não pode ser alterada. Cancele e refaça.';
  end if;
  return new;
end $$;

create trigger venda_transicao
  before update on sales
  for each row execute function trg_venda_transicao();

-- ---------------------------------------------------------------------
-- RN04: fechou → gera receita; cancelou → estorna estoque e receita
-- (antes chamado de trigger_sync_financial_transaction)
-- ---------------------------------------------------------------------
create or replace function trg_venda_financeiro() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'fechada' and old.status = 'aberta' then
    insert into transactions
      (organization_id, type, front, category, description, amount,
       payment_method, status, paid_at, sale_id, created_by)
    values
      (new.organization_id, 'receita', 'balcao', 'Venda de balcão',
       'Venda ' || left(new.id::text, 8), new.total,
       new.payment_method, 'pago', new.closed_at, new.id, auth.uid());

  elsif new.status = 'cancelada' and old.status <> 'cancelada' then
    -- devolve cada item ao estoque
    insert into stock_movements
      (organization_id, product_id, type, quantity, unit_cost, unit_price, sale_id, reason)
    select organization_id, product_id, 'estorno_venda', quantity,
           unit_cost, unit_price, sale_id, 'Venda cancelada: ' || new.cancel_reason
      from sale_items
     where sale_id = new.id;

    update transactions set status = 'cancelado' where sale_id = new.id;
  end if;
  return null;
end $$;

create trigger venda_financeiro
  after update of status on sales
  for each row execute function trg_venda_financeiro();

create or replace function fechar_venda(p_sale_id uuid, p_pagamento payment_method)
returns void language plpgsql security definer set search_path = public as $$
declare
  s sales%rowtype;
begin
  select * into s from sales where id = p_sale_id for update;
  if not found then raise exception 'Venda não encontrada.'; end if;
  perform exigir_perfil(s.organization_id, 'gestor', 'atendente');

  if s.status <> 'aberta' then
    raise exception 'A venda já está %.', s.status;
  end if;
  if not exists (select 1 from sale_items where sale_id = s.id) then
    raise exception 'Venda sem itens não pode ser fechada.';
  end if;

  update sales
     set status = 'fechada', payment_method = p_pagamento, closed_at = now()
   where id = s.id;
end $$;

create or replace function cancelar_venda(p_sale_id uuid, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
declare
  s sales%rowtype;
begin
  select * into s from sales where id = p_sale_id for update;
  if not found then raise exception 'Venda não encontrada.'; end if;
  perform exigir_perfil(s.organization_id, 'gestor');

  if s.status = 'cancelada' then raise exception 'A venda já está cancelada.'; end if;
  if nullif(trim(p_motivo), '') is null then raise exception 'Informe o motivo do cancelamento.'; end if;

  update sales
     set status = 'cancelada', canceled_at = now(), cancel_reason = p_motivo
   where id = s.id;
end $$;

-- =====================================================================
-- ORDENS DE SERVIÇO
-- =====================================================================

create or replace function trg_os_transicao() returns trigger
language plpgsql as $$
begin
  if old.status <> 'aberta' and new is distinct from old then
    -- única exceção: anonimização LGPD do endereço
    if (to_jsonb(new) - 'address') = (to_jsonb(old) - 'address') then
      return new;
    end if;
    raise exception 'A OS está % e não pode ser alterada.', old.status;
  end if;
  return new;
end $$;

create trigger os_transicao
  before update on service_orders
  for each row execute function trg_os_transicao();

-- RN05: material só vira custo ao fechar; receita = mão de obra + material
create or replace function trg_os_financeiro() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'fechada' and old.status = 'aberta'
     and new.labor_value + new.material_billed > 0 then
    insert into transactions
      (organization_id, type, front, category, description, amount,
       status, service_order_id, created_by)
    values
      (new.organization_id, 'receita', 'servico', 'Serviço de instalação',
       'OS ' || left(new.id::text, 8) || ': ' || new.description,
       new.labor_value + new.material_billed,
       'pendente', new.id, auth.uid());   -- serviço costuma ser recebido depois
  end if;
  return null;
end $$;

create trigger os_financeiro
  after update of status on service_orders
  for each row execute function trg_os_financeiro();

-- Retirada (quantidade positiva = quanto sai) e devolução de material.
create or replace function movimentar_material_os(
  p_os_id uuid, p_product_id uuid, p_quantidade numeric, p_devolucao boolean default false
) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  os service_orders%rowtype;
  id_mov bigint;
  liquido numeric;
begin
  select * into os from service_orders where id = p_os_id;
  if not found then raise exception 'OS não encontrada.'; end if;
  perform exigir_perfil(os.organization_id, 'gestor', 'eletricista');

  if current_user_role() = 'eletricista' and os.assigned_to is distinct from auth.uid() then
    raise exception 'Esta OS está atribuída a outro eletricista.' using errcode = '42501';
  end if;
  if p_quantidade <= 0 then raise exception 'Quantidade deve ser positiva.'; end if;

  if p_devolucao then
    -- não dá para devolver mais do que saiu para esta OS
    select coalesce(-sum(quantity), 0) into liquido
      from stock_movements
     where service_order_id = os.id and product_id = p_product_id;
    if p_quantidade > liquido then
      raise exception 'Só saíram % deste produto para a OS; devolução de % recusada.', trim_scale(liquido), trim_scale(p_quantidade);
    end if;
  end if;

  insert into stock_movements (organization_id, product_id, type, quantity, service_order_id)
  values (os.organization_id, p_product_id,
          case when p_devolucao then 'devolucao_servico'::movement_type else 'servico' end,
          case when p_devolucao then p_quantidade else -p_quantidade end,
          os.id)
  returning id into id_mov;
  return id_mov;
end $$;

create or replace function fechar_os(p_os_id uuid, p_mao_de_obra numeric)
returns void language plpgsql security definer set search_path = public as $$
declare
  os service_orders%rowtype;
  custo numeric;
  cobrado numeric;
begin
  select * into os from service_orders where id = p_os_id for update;
  if not found then raise exception 'OS não encontrada.'; end if;
  perform exigir_perfil(os.organization_id, 'gestor', 'eletricista');

  if current_user_role() = 'eletricista' and os.assigned_to is distinct from auth.uid() then
    raise exception 'Esta OS está atribuída a outro eletricista.' using errcode = '42501';
  end if;
  if os.status <> 'aberta' then raise exception 'A OS já está %.', os.status; end if;
  if p_mao_de_obra < 0 then raise exception 'Mão de obra não pode ser negativa.'; end if;

  select coalesce(sum(-quantity * unit_cost), 0),
         coalesce(sum(-quantity * unit_price), 0)
    into custo, cobrado
    from stock_movements
   where service_order_id = os.id;

  update service_orders
     set status = 'fechada', closed_at = now(), labor_value = p_mao_de_obra,
         material_cost = round(custo, 2), material_billed = round(cobrado, 2)
   where id = os.id;
end $$;

create or replace function cancelar_os(p_os_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  os service_orders%rowtype;
begin
  select * into os from service_orders where id = p_os_id for update;
  if not found then raise exception 'OS não encontrada.'; end if;
  perform exigir_perfil(os.organization_id, 'gestor');
  if os.status <> 'aberta' then raise exception 'A OS já está %.', os.status; end if;

  if exists (
    select 1 from stock_movements where service_order_id = os.id
    group by product_id having sum(quantity) <> 0
  ) then
    raise exception 'Há material desta OS fora do estoque. Registre a devolução antes de cancelar.';
  end if;

  update service_orders set status = 'cancelada' where id = os.id;
end $$;

-- =====================================================================
-- LGPD
-- =====================================================================

-- Apaga os dados pessoais do cliente; vendas e OS continuam existindo.
create or replace function anonimizar_cliente(p_client_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  c clients%rowtype;
begin
  select * into c from clients where id = p_client_id for update;
  if not found then raise exception 'Cliente não encontrado.'; end if;
  perform exigir_perfil(c.organization_id, 'gestor');

  update clients
     set name = 'Cliente anonimizado', phone = null, address = null,
         document = null, anonymized_at = now()
   where id = c.id;

  update service_orders set address = 'Endereço removido (LGPD)'
   where client_id = c.id;
end $$;

-- =====================================================================
-- AUDITORIA (antes chamado de trigger_audit_financial_changes)
-- Registra alteração retroativa e exclusão. Ignora o que já tem
-- rastro próprio (saldo mexido pelo razão, total de venda em aberto).
-- =====================================================================
create or replace function trg_auditar() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  antes  jsonb := to_jsonb(old);
  depois jsonb := case when tg_op = 'UPDATE' then to_jsonb(new) end;
  pessoais text[] := array['name', 'phone', 'address', 'document'];
begin
  if tg_op = 'UPDATE' then
    if tg_table_name = 'products'
       and (antes - 'current_stock' - 'average_cost') = (depois - 'current_stock' - 'average_cost') then
      return null;
    end if;
    if tg_table_name in ('sales', 'service_orders')
       and (antes ->> 'status') = 'aberta' and (depois ->> 'status') = 'aberta' then
      return null;
    end if;
  end if;

  -- LGPD: o log não pode guardar o dado pessoal que foi apagado.
  if tg_table_name = 'clients' then
    antes  := antes  - pessoais;
    depois := depois - pessoais;
  end if;
  if tg_table_name = 'service_orders' then
    antes  := antes  - 'address';
    depois := depois - 'address';
  end if;

  insert into audit_logs (organization_id, table_name, record_id, action, old_data, new_data)
  values ((antes ->> 'organization_id')::uuid, tg_table_name, antes ->> 'id', tg_op, antes, depois);
  return null;
end $$;

create trigger auditar after update or delete on products       for each row execute function trg_auditar();
create trigger auditar after update or delete on sales          for each row execute function trg_auditar();
create trigger auditar after update or delete on service_orders for each row execute function trg_auditar();
create trigger auditar after update or delete on transactions   for each row execute function trg_auditar();
create trigger auditar after update or delete on clients        for each row execute function trg_auditar();

-- =====================================================================
-- Permissões de execução
-- Funções de negócio: só usuários logados. Funções de trigger: ninguém.
-- =====================================================================
revoke execute on all functions in schema public from public;

grant execute on function
  current_org_id(), current_user_role(),
  registrar_entrada(uuid, numeric, numeric, uuid, text),
  ajustar_inventario(uuid, numeric, text),
  fechar_venda(uuid, payment_method),
  cancelar_venda(uuid, text),
  movimentar_material_os(uuid, uuid, numeric, boolean),
  fechar_os(uuid, numeric),
  cancelar_os(uuid),
  anonimizar_cliente(uuid)
to authenticated;
