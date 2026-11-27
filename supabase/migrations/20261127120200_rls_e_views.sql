-- =====================================================================
-- Etapa 2 · Migração 3/3 — Row Level Security e views
--
-- RN10: cada usuário só enxerga a própria empresa.
-- Por cima disso, a matriz de permissões da Etapa 1 (gestor,
-- atendente, eletricista).
--
-- Nas políticas, as funções vão dentro de (select ...): o Postgres avalia
-- uma vez por consulta em vez de uma vez por linha.
--
-- Escritas que mexem em várias tabelas (fechar venda, retirar material,
-- fechar OS...) não aparecem aqui: passam pelas funções da migração 2,
-- que conferem perfil e empresa. Por isso várias tabelas não têm
-- política de UPDATE/DELETE — de propósito.
-- =====================================================================

alter table organizations   enable row level security;
alter table profiles        enable row level security;
alter table categories      enable row level security;
alter table suppliers       enable row level security;
alter table clients         enable row level security;
alter table products        enable row level security;
alter table stock_movements enable row level security;
alter table sales           enable row level security;
alter table sale_items      enable row level security;
alter table service_orders  enable row level security;
alter table transactions    enable row level security;
alter table stock_alerts    enable row level security;
alter table audit_logs      enable row level security;

-- Atalho legível para as políticas
create or replace function is_gestor() returns boolean
language sql stable security definer set search_path = public as $$
  select current_user_role() = 'gestor';
$$;
grant execute on function is_gestor() to authenticated;

-- ---------------------------------------------------------------------
-- Empresa e perfis
-- ---------------------------------------------------------------------
create policy org_ler on organizations for select to authenticated
  using (id = (select current_org_id()));

create policy perfil_ler on profiles for select to authenticated
  using (organization_id = (select current_org_id()));

create policy perfil_gestor_criar on profiles for insert to authenticated
  with check (organization_id = (select current_org_id()) and (select is_gestor()));

create policy perfil_gestor_editar on profiles for update to authenticated
  using (organization_id = (select current_org_id()) and (select is_gestor()))
  with check (organization_id = (select current_org_id()));

-- ---------------------------------------------------------------------
-- Cadastros simples: todos leem, gestor escreve
-- ---------------------------------------------------------------------
create policy categoria_ler on categories for select to authenticated
  using (organization_id = (select current_org_id()));
create policy categoria_gestor on categories for all to authenticated
  using (organization_id = (select current_org_id()) and (select is_gestor()))
  with check (organization_id = (select current_org_id()) and (select is_gestor()));

create policy fornecedor_ler on suppliers for select to authenticated
  using (organization_id = (select current_org_id()));
create policy fornecedor_gestor on suppliers for all to authenticated
  using (organization_id = (select current_org_id()) and (select is_gestor()))
  with check (organization_id = (select current_org_id()) and (select is_gestor()));

-- Produto: sem DELETE (desativa com active = false; o histórico depende dele)
create policy produto_ler on products for select to authenticated
  using (organization_id = (select current_org_id()));
create policy produto_gestor_criar on products for insert to authenticated
  with check (organization_id = (select current_org_id()) and (select is_gestor()));
create policy produto_gestor_editar on products for update to authenticated
  using (organization_id = (select current_org_id()) and (select is_gestor()))
  with check (organization_id = (select current_org_id()));

-- ---------------------------------------------------------------------
-- Clientes (LGPD: acesso mínimo)
--   gestor      → tudo, menos apagar (usa anonimizar_cliente)
--   eletricista → só clientes das OS atribuídas a ele
--   atendente   → cadastra; para buscar usa a view clients_basic (só nome)
-- ---------------------------------------------------------------------
create policy cliente_gestor_ler on clients for select to authenticated
  using (organization_id = (select current_org_id()) and (select is_gestor()));

create policy cliente_eletricista_ler on clients for select to authenticated
  using (
    organization_id = (select current_org_id())
    and (select current_user_role()) = 'eletricista'
    and exists (select 1 from service_orders os
                 where os.client_id = clients.id and os.assigned_to = (select auth.uid()))
  );

create policy cliente_criar on clients for insert to authenticated
  with check (organization_id = (select current_org_id())
              and (select current_user_role()) in ('gestor', 'atendente'));

create policy cliente_gestor_editar on clients for update to authenticated
  using (organization_id = (select current_org_id()) and (select is_gestor()))
  with check (organization_id = (select current_org_id()));

-- ---------------------------------------------------------------------
-- Razão de estoque: todos leem; gestor lança perda/devolução a
-- fornecedor direto. Entrada, ajuste, venda e OS vêm das funções.
-- Sem UPDATE/DELETE (e o trigger movimento_imutavel garante de novo).
-- ---------------------------------------------------------------------
create policy movimento_ler on stock_movements for select to authenticated
  using (organization_id = (select current_org_id()));

create policy movimento_gestor_lancar on stock_movements for insert to authenticated
  with check (organization_id = (select current_org_id()) and (select is_gestor())
              and type in ('perda', 'devolucao_fornecedor'));

-- ---------------------------------------------------------------------
-- Vendas: gestor e atendente. Fechar/cancelar só pelas funções.
-- ---------------------------------------------------------------------
create policy venda_ler on sales for select to authenticated
  using (organization_id = (select current_org_id())
         and (select current_user_role()) in ('gestor', 'atendente'));

create policy venda_criar on sales for insert to authenticated
  with check (organization_id = (select current_org_id())
              and (select current_user_role()) in ('gestor', 'atendente')
              and status = 'aberta');

create policy item_ler on sale_items for select to authenticated
  using (organization_id = (select current_org_id())
         and (select current_user_role()) in ('gestor', 'atendente'));

-- organization_id é preenchido pelo trigger antes desta checagem
create policy item_criar on sale_items for insert to authenticated
  with check (organization_id = (select current_org_id())
              and (select current_user_role()) in ('gestor', 'atendente'));

create policy item_remover on sale_items for delete to authenticated
  using (organization_id = (select current_org_id())
         and (select current_user_role()) in ('gestor', 'atendente'));

-- ---------------------------------------------------------------------
-- Ordens de serviço
--   gestor      → vê e edita todas (enquanto abertas)
--   eletricista → vê e abre só as dele
-- ---------------------------------------------------------------------
create policy os_gestor on service_orders for all to authenticated
  using (organization_id = (select current_org_id()) and (select is_gestor()))
  with check (organization_id = (select current_org_id()) and (select is_gestor()));

create policy os_eletricista_ler on service_orders for select to authenticated
  using (organization_id = (select current_org_id())
         and (select current_user_role()) = 'eletricista'
         and assigned_to = (select auth.uid()));

create policy os_eletricista_abrir on service_orders for insert to authenticated
  with check (organization_id = (select current_org_id())
              and (select current_user_role()) = 'eletricista'
              and assigned_to = (select auth.uid())
              and status = 'aberta');

-- ---------------------------------------------------------------------
-- Financeiro: só gestor. Receitas geradas por venda/OS não se editam
-- nem se apagam à mão — se desfazem cancelando a origem.
-- ---------------------------------------------------------------------
create policy fin_ler on transactions for select to authenticated
  using (organization_id = (select current_org_id()) and (select is_gestor()));

create policy fin_criar on transactions for insert to authenticated
  with check (organization_id = (select current_org_id()) and (select is_gestor())
              and sale_id is null and service_order_id is null);

create policy fin_editar on transactions for update to authenticated
  using (organization_id = (select current_org_id()) and (select is_gestor()))
  with check (organization_id = (select current_org_id()));

create policy fin_apagar on transactions for delete to authenticated
  using (organization_id = (select current_org_id()) and (select is_gestor())
         and sale_id is null and service_order_id is null);

-- Gerada por venda/OS: só pode mudar a situação do pagamento.
create or replace function trg_fin_origem_protegida() returns trigger
language plpgsql as $$
begin
  if (old.sale_id is not null or old.service_order_id is not null)
     and (to_jsonb(new) - 'status' - 'paid_at' - 'payment_method')
         <> (to_jsonb(old) - 'status' - 'paid_at' - 'payment_method') then
    raise exception 'Lançamento gerado por venda/OS: só a situação do pagamento pode mudar.';
  end if;
  return new;
end $$;

create trigger fin_origem_protegida
  before update on transactions
  for each row execute function trg_fin_origem_protegida();

-- ---------------------------------------------------------------------
-- Alertas e auditoria: só leitura
-- ---------------------------------------------------------------------
create policy alerta_ler on stock_alerts for select to authenticated
  using (organization_id = (select current_org_id()));

create policy auditoria_ler on audit_logs for select to authenticated
  using (organization_id = (select current_org_id()) and (select is_gestor()));

-- =====================================================================
-- Views
-- =====================================================================

-- Busca de cliente no balcão sem expor telefone, endereço e documento.
-- Roda com o dono da view (ignora RLS), então filtra empresa e perfil aqui.
create view clients_basic as
  select id, organization_id, name, (anonymized_at is not null) as anonimizado
    from clients
   where organization_id = (select current_org_id())
     and (select current_user_role()) in ('gestor', 'atendente');

-- Lista de reposição (RF05). security_invoker: respeita o RLS de products.
create view v_reposicao with (security_invoker = true) as
  select p.id, p.sku, p.name, c.name as categoria, p.unit_of_sale,
         p.current_stock, p.min_stock, p.min_stock - p.current_stock as falta
    from products p
    left join categories c on c.id = p.category_id
   where p.active and p.min_stock > 0 and p.current_stock <= p.min_stock;

-- Resultado por frente (RF20): o "margem no escuro" da apresentação.
create view v_resultado_por_frente with (security_invoker = true) as
  select date_trunc('month', s.closed_at)::date as mes,
         'balcao'::business_front               as frente,
         sum(i.subtotal)                         as receita,
         round(sum(i.quantity * i.unit_cost), 2) as custo_material,
         sum(i.subtotal) - round(sum(i.quantity * i.unit_cost), 2) as margem
    from sales s
    join sale_items i on i.sale_id = s.id
   where s.status = 'fechada'
   group by 1
  union all
  select date_trunc('month', closed_at)::date,
         'servico',
         sum(labor_value + material_billed),
         sum(material_cost),
         sum(labor_value + material_billed - material_cost)
    from service_orders
   where status = 'fechada'
   group by 1;

grant select on clients_basic, v_reposicao, v_resultado_por_frente to authenticated;
