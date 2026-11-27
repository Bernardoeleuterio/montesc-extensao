-- =====================================================================
-- Etapa 3 · Migração 4 — Operações de tela numa chamada só
--
-- registrar_venda:    a tela de venda manda o carrinho inteiro
-- registrar_entradas: a tela de recebimento manda a nota inteira
--
-- Tudo numa única transação: se um item falhar (sem estoque, quantidade
-- inválida...), nada é gravado — nem os itens que vinham antes dele.
--
-- SECURITY INVOKER (padrão): rodam com as permissões de quem chama, então
-- o RLS vale normalmente. O preço de venda vem sempre do cadastro; o app
-- não consegue mandar preço próprio.
-- =====================================================================

create or replace function registrar_venda(
  p_itens      jsonb,                 -- [{"product_id": "...", "quantity": 10}, ...]
  p_pagamento  payment_method,
  p_client_id  uuid default null
) returns uuid
language plpgsql set search_path = public as $$
declare
  v_org   uuid := current_org_id();
  v_venda uuid;
  item    jsonb;
begin
  if v_org is null then
    raise exception 'Usuário sem perfil ativo.' using errcode = '42501';
  end if;
  if current_user_role() not in ('gestor', 'atendente') then
    raise exception 'Perfil "%" não registra venda.', current_user_role() using errcode = '42501';
  end if;
  if p_itens is null or jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) = 0 then
    raise exception 'Venda sem itens.';
  end if;

  insert into sales (organization_id, client_id)
  values (v_org, p_client_id)
  returning id into v_venda;

  for item in select * from jsonb_array_elements(p_itens) loop
    insert into sale_items (sale_id, product_id, quantity)
    values (v_venda, (item ->> 'product_id')::uuid, (item ->> 'quantity')::numeric);
  end loop;

  perform fechar_venda(v_venda, p_pagamento);
  return v_venda;
end $$;

revoke execute on function registrar_venda(jsonb, payment_method, uuid) from public;
grant execute on function registrar_venda(jsonb, payment_method, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Recebimento de mercadoria: vários itens de uma entrega (uma nota)
-- numa transação. Cada linha passa por registrar_entrada (conversão de
-- unidade + custo médio); se uma falhar, nenhuma é gravada.
-- ---------------------------------------------------------------------
create or replace function registrar_entradas(
  p_itens       jsonb,                -- [{"product_id": "...", "qtd_compra": 2, "custo_unit_compra": 230.00}, ...]
  p_supplier_id uuid default null,
  p_obs         text default null
) returns integer
language plpgsql set search_path = public as $$
declare
  item jsonb;
  n integer := 0;
begin
  if p_itens is null or jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) = 0 then
    raise exception 'Entrada sem itens.';
  end if;

  for item in select * from jsonb_array_elements(p_itens) loop
    perform registrar_entrada(
      (item ->> 'product_id')::uuid,
      (item ->> 'qtd_compra')::numeric,
      (item ->> 'custo_unit_compra')::numeric,
      p_supplier_id,
      p_obs);
    n := n + 1;
  end loop;
  return n;
end $$;

revoke execute on function registrar_entradas(jsonb, uuid, text) from public;
grant execute on function registrar_entradas(jsonb, uuid, text) to authenticated;
