-- =====================================================================
-- Testes das regras de negócio e do RLS
-- Rodar depois de: supabase_stub.sql → migrações → seed.sql
-- Cada teste imprime "ok - ..." ou para o script com "FALHOU".
--
-- Os testes logam como cada perfil (set role authenticated + usuário
-- no JWT simulado), então o RLS vale de verdade, como no Supabase.
-- =====================================================================
\set ON_ERROR_STOP 1
\set QUIET 1
\o /dev/null
set client_min_messages = notice;

-- ---------------------------------------------------------------------
-- Ferramentas de teste
-- ---------------------------------------------------------------------
create schema teste;
grant usage on schema teste to authenticated, anon;

create table teste.ctx (k text primary key, v uuid);
grant select, insert, update on teste.ctx to authenticated;

create function teste.guardar(p_k text, p_v uuid) returns void language sql as $$
  insert into teste.ctx values (p_k, p_v) on conflict (k) do update set v = excluded.v;
$$;
create function teste.pegar(p_k text) returns uuid language sql stable as $$
  select v from teste.ctx where k = p_k;
$$;

-- Lê ignorando RLS (para conferir resultado sem depender do perfil logado)
create function teste.prod(p_sku text, p_org uuid default '00000000-0000-0000-0000-00000000a001')
returns products language sql stable security definer set search_path = public as $$
  select * from products where sku = p_sku and organization_id = p_org;
$$;
create function teste.contar(p_sql text) returns bigint
language plpgsql security definer set search_path = public as $$
declare n bigint; begin execute 'select count(*) from (' || p_sql || ') x' into n; return n; end $$;

create function teste.como(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p_user::text, false);
$$;

create function teste.ok(p_cond boolean, p_nome text) returns void language plpgsql as $$
begin
  if p_cond is not true then raise exception 'FALHOU: %', p_nome; end if;
  raise notice 'ok - %', p_nome;
end $$;

-- Executa p_sql e exige que dê erro contendo p_trecho
create function teste.erro(p_sql text, p_trecho text, p_nome text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlerrm ilike '%' || p_trecho || '%' then
      raise notice 'ok - % (bloqueado: %)', p_nome, sqlerrm;
      return;
    end if;
    raise exception 'FALHOU: % — erro inesperado: %', p_nome, sqlerrm;
  end;
  raise exception 'FALHOU: % — deveria ter dado erro', p_nome;
end $$;

grant execute on all functions in schema teste to authenticated, anon;

-- ---------------------------------------------------------------------
-- Cenário: usuários da Montesc e de uma segunda empresa
-- ---------------------------------------------------------------------
insert into auth.users (id, email) values
  ('10000000-0000-0000-0000-000000000001', 'gestor@montesc.test'),
  ('10000000-0000-0000-0000-000000000002', 'balcao@montesc.test'),
  ('10000000-0000-0000-0000-000000000003', 'eletricista1@montesc.test'),
  ('10000000-0000-0000-0000-000000000004', 'eletricista2@montesc.test'),
  ('20000000-0000-0000-0000-000000000001', 'gestor@outra.test');

insert into organizations (id, name) values ('00000000-0000-0000-0000-00000000b001', 'Outra Empresa');

insert into profiles (id, organization_id, full_name, role) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000a001', 'Dono Montesc',  'gestor'),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000a001', 'Atendente',     'atendente'),
  ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000a001', 'Eletricista 1', 'eletricista'),
  ('10000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-00000000a001', 'Eletricista 2', 'eletricista'),
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000b001', 'Gestor Outra',  'gestor');

insert into products (organization_id, sku, name, sale_price)
values ('00000000-0000-0000-0000-00000000b001', 'X-1', 'Produto da outra empresa', 10);

insert into clients (id, organization_id, name, phone, address)
values ('00000000-0000-0000-0000-00000000c001', '00000000-0000-0000-0000-00000000a001',
        'Maria Cliente', '(47) 99999-0000', 'Rua das Flores, 100 - Itajaí');

\echo
\echo '== RN07 + RN09 · entrada com conversão e custo médio'
set role authenticated;
select teste.como('10000000-0000-0000-0000-000000000001');   -- gestor

-- 2 rolos de 100 m a R$ 230 → +200 m a R$ 2,30/m
-- custo médio: (300 × 2,10 + 200 × 2,30) / 500 = 2,18
select registrar_entrada((teste.prod('CAB-FX-25-AZ')).id, 2, 230.00,
                         '00000000-0000-0000-0000-00000000f001', 'NF 1234');
select teste.ok((teste.prod('CAB-FX-25-AZ')).current_stock = 500, '2 rolos viram 200 m (saldo 500)');
select teste.ok((teste.prod('CAB-FX-25-AZ')).average_cost = 2.18, 'custo médio ponderado = 2,18');

\echo
\echo '== RN02 · saldo não se edita à mão'
select teste.erro($$ update products set current_stock = 999 where sku = 'CAB-FX-25-AZ' $$,
                  'só mudam por movimentação', 'UPDATE direto no saldo');
select teste.erro($$ insert into products (organization_id, sku, name, current_stock)
                     values ('00000000-0000-0000-0000-00000000a001', 'NOVO', 'Novo', 10) $$,
                  'saldo zero', 'produto novo com saldo');

\echo
\echo '== RN08 + baixa automática · venda de balcão'
select teste.como('10000000-0000-0000-0000-000000000002');   -- atendente
with v as (insert into sales (organization_id) values ('00000000-0000-0000-0000-00000000a001') returning id)
select teste.guardar('venda1', id) from v;

insert into sale_items (sale_id, product_id, quantity)
values (teste.pegar('venda1'), (teste.prod('CAB-FX-25-AZ')).id, 10),
       (teste.pegar('venda1'), (teste.prod('TOM-10A')).id, 2);

select teste.ok((teste.prod('CAB-FX-25-AZ')).current_stock = 490, 'baixa de 10 m ao lançar o item');
select teste.ok((select total from sales where id = teste.pegar('venda1')) = 56.00,
                'total da venda = 10 × 3,20 + 2 × 12,00 = 56,00');

\echo
\echo '== RN01 · estoque nunca negativo'
select teste.erro($$ insert into sale_items (sale_id, product_id, quantity)
                     values (teste.pegar('venda1'), (teste.prod('DR-BIP-40')).id, 5) $$,
                  'Estoque insuficiente', 'vender 5 DR com saldo 2');
select teste.ok((teste.prod('DR-BIP-40')).current_stock = 2, 'saldo do DR intacto após a recusa');

\echo
\echo '== Item removido de venda aberta volta ao estoque'
delete from sale_items where sale_id = teste.pegar('venda1') and product_id = (teste.prod('TOM-10A')).id;
select teste.ok((teste.prod('TOM-10A')).current_stock = 60, 'tomadas voltaram (60)');
select teste.ok((select total from sales where id = teste.pegar('venda1')) = 32.00, 'total recalculado = 32,00');

\echo
\echo '== RN04 · fechar venda gera receita'
select fechar_venda(teste.pegar('venda1'), 'pix');
select teste.ok((select count(*) from transactions) = 0, 'atendente não enxerga o financeiro');
select teste.erro($$ insert into sale_items (sale_id, product_id, quantity)
                     values (teste.pegar('venda1'), (teste.prod('TOM-10A')).id, 1) $$,
                  'não aceita itens', 'item em venda fechada');

reset role; set role authenticated;
select teste.como('10000000-0000-0000-0000-000000000001');   -- gestor
select teste.ok(exists (select 1 from transactions
                         where sale_id = teste.pegar('venda1') and type = 'receita'
                           and front = 'balcao' and amount = 32.00 and status = 'pago'),
                'receita de balcão de 32,00 criada');

\echo
\echo '== RN08 · preço congelado na venda'
update products set sale_price = 3.50 where sku = 'CAB-FX-25-AZ';
select teste.ok((select unit_price from sale_items where sale_id = teste.pegar('venda1')) = 3.20,
                'item antigo continua a 3,20 depois do reajuste');

\echo
\echo '== Receita gerada por venda é protegida'
select teste.erro($$ update transactions set amount = 1 where sale_id = teste.pegar('venda1') $$,
                  'só a situação do pagamento', 'mudar valor da receita da venda');

\echo
\echo '== RN04 · cancelamento estorna estoque e receita'
select teste.como('10000000-0000-0000-0000-000000000002');   -- atendente
select teste.erro($$ select cancelar_venda(teste.pegar('venda1'), 'erro') $$,
                  'não pode executar', 'atendente cancelando venda');
select teste.como('10000000-0000-0000-0000-000000000001');   -- gestor
select cancelar_venda(teste.pegar('venda1'), 'Cliente desistiu');
select teste.ok((teste.prod('CAB-FX-25-AZ')).current_stock = 500, 'cabo voltou ao estoque (500)');
select teste.ok((select status from transactions where sale_id = teste.pegar('venda1')) = 'cancelado',
                'receita marcada como cancelada');

\echo
\echo '== RN03 · razão de estoque é imutável'
-- Pelo app: sem política de UPDATE/DELETE, o RLS nem deixa chegar na linha.
with u as (update stock_movements set reason = 'adulterado' returning 1)
select teste.ok(count(*) = 0, 'gestor não altera o razão (RLS: 0 linhas)') from u;
with d as (delete from stock_movements returning 1)
select teste.ok(count(*) = 0, 'gestor não apaga o razão (RLS: 0 linhas)') from d;
-- Mesmo com acesso total (SQL direto, service role), o trigger barra.
reset role;
select teste.erro($$ update stock_movements set quantity = 1 $$, 'não podem ser alteradas', 'UPDATE no razão como superusuário');
select teste.erro($$ delete from stock_movements $$,               'não podem ser alteradas', 'DELETE no razão como superusuário');
set role authenticated;

\echo
\echo '== Venda vazia não fecha'
with v as (insert into sales (organization_id) values ('00000000-0000-0000-0000-00000000a001') returning id)
select teste.guardar('vazia', id) from v;
select teste.erro($$ select fechar_venda(teste.pegar('vazia'), 'dinheiro') $$, 'sem itens', 'fechar venda vazia');

\echo
\echo '== RN06 · alerta de estoque mínimo'
select teste.ok(exists (select 1 from stock_alerts where product_id = (teste.prod('DR-BIP-40')).id
                         and resolved_at is null), 'DR abaixo do mínimo tem alerta aberto');
select teste.ok((select count(*) from v_reposicao) = 2, 'lista de reposição tem 2 itens');
select registrar_entrada((teste.prod('DR-BIP-40')).id, 5, 97.00);
select teste.ok(not exists (select 1 from stock_alerts where product_id = (teste.prod('DR-BIP-40')).id
                             and resolved_at is null), 'alerta resolvido após reposição');

\echo
\echo '== RF06 · ajuste de inventário'
select ajustar_inventario((teste.prod('FITA-ISO-20')).id, 10, 'Contagem mensal');
select teste.ok((teste.prod('FITA-ISO-20')).current_stock = 10, 'saldo = contagem física (10)');
select teste.ok((select quantity from stock_movements where type = 'ajuste' order by id desc limit 1) = -2,
                'movimentação de diferença = -2');

\echo
\echo '== RN05 · ordem de serviço'
with os as (
  insert into service_orders (organization_id, client_id, assigned_to, address, description)
  values ('00000000-0000-0000-0000-00000000a001', '00000000-0000-0000-0000-00000000c001',
          '10000000-0000-0000-0000-000000000003', 'Rua das Flores, 100', 'Troca do quadro')
  returning id)
select teste.guardar('os1', id) from os;

select teste.como('10000000-0000-0000-0000-000000000003');   -- eletricista 1
select movimentar_material_os(teste.pegar('os1'), (teste.prod('CAB-FX-25-AZ')).id, 30);
select movimentar_material_os(teste.pegar('os1'), (teste.prod('QD-12')).id, 1);
select teste.ok((teste.prod('CAB-FX-25-AZ')).current_stock = 470, 'retirada de 30 m baixou o estoque');
select movimentar_material_os(teste.pegar('os1'), (teste.prod('CAB-FX-25-AZ')).id, 5, true);
select teste.ok((teste.prod('CAB-FX-25-AZ')).current_stock = 475, 'sobra de 5 m devolvida');
select teste.erro($$ select movimentar_material_os(teste.pegar('os1'), (teste.prod('CAB-FX-25-AZ')).id, 30, true) $$,
                  'Só saíram', 'devolver mais do que saiu');
select teste.ok((select count(*) from clients) = 1, 'eletricista vê o cliente da OS dele');

select teste.como('10000000-0000-0000-0000-000000000004');   -- eletricista 2
select teste.ok((select count(*) from service_orders) = 0, 'outro eletricista não vê a OS');
select teste.ok((select count(*) from clients) = 0, 'outro eletricista não vê o cliente');
select teste.erro($$ select movimentar_material_os(teste.pegar('os1'), (teste.prod('TOM-10A')).id, 1) $$,
                  'outro eletricista', 'retirar material de OS alheia');

select teste.como('10000000-0000-0000-0000-000000000003');   -- eletricista 1
select fechar_os(teste.pegar('os1'), 350.00);
-- material: 25 m × 3,50 (preço atual) + 1 quadro × 98,00 = 185,50 cobrado
--           25 m × 2,18 (custo médio)  + 1 quadro × 55,00 = 109,50 de custo
select teste.ok((select material_billed from service_orders where id = teste.pegar('os1')) = 185.50,
                'material cobrado = 185,50');
select teste.ok((select material_cost from service_orders where id = teste.pegar('os1')) = 109.50,
                'custo do material = 109,50');
select teste.erro($$ select movimentar_material_os(teste.pegar('os1'), (teste.prod('TOM-10A')).id, 1) $$,
                  'não aceita retirada', 'retirar material de OS fechada');

select teste.como('10000000-0000-0000-0000-000000000001');   -- gestor
select teste.ok(exists (select 1 from transactions
                         where service_order_id = teste.pegar('os1') and front = 'servico'
                           and amount = 535.50 and status = 'pendente'),
                'receita de serviço 535,50 (350 + 185,50) a receber');

\echo
\echo '== RF20 · resultado separado por frente'
select teste.ok((select margem from v_resultado_por_frente where frente = 'servico') = 426.00,
                'margem do serviço = 535,50 − 109,50 = 426,00');

\echo
\echo '== Auditoria'
update transactions set status = 'pago', paid_at = now() where service_order_id = teste.pegar('os1');
select teste.ok(exists (select 1 from audit_logs where table_name = 'transactions' and action = 'UPDATE'
                         and old_data ->> 'status' = 'pendente' and new_data ->> 'status' = 'pago'),
                'baixa do recebimento ficou registrada');
select teste.ok(exists (select 1 from audit_logs where table_name = 'products'
                         and old_data ->> 'sale_price' = '3.20' and new_data ->> 'sale_price' = '3.50'),
                'reajuste de preço ficou registrado');
select teste.ok(not exists (select 1 from audit_logs where table_name = 'products'
                             and old_data ->> 'sale_price' = new_data ->> 'sale_price'),
                'movimentação de estoque não polui a auditoria');

\echo
\echo '== LGPD'
select teste.como('10000000-0000-0000-0000-000000000002');   -- atendente
select teste.ok((select count(*) from clients) = 0, 'atendente não lê a tabela de clientes');
select teste.ok((select count(*) from buscar_clientes('maria')) = 1, 'atendente busca cliente pelo nome');
select teste.ok((select count(*) from clients_basic) = 0, 'view clients_basic respeita o RLS (atendente não lê)');
select teste.erro($$ select anonimizar_cliente('00000000-0000-0000-0000-00000000c001') $$,
                  'não pode executar', 'atendente anonimizando');

select teste.como('10000000-0000-0000-0000-000000000001');   -- gestor
select anonimizar_cliente('00000000-0000-0000-0000-00000000c001');
select teste.ok((select name from clients where id = '00000000-0000-0000-0000-00000000c001') = 'Cliente anonimizado',
                'dados pessoais apagados');
select teste.ok(exists (select 1 from transactions where service_order_id = teste.pegar('os1')),
                'histórico financeiro da OS preservado');
select teste.ok(not exists (select 1 from audit_logs
                             where old_data::text ilike '%99999%' or old_data::text ilike '%Flores%'),
                'auditoria não guardou telefone nem endereço');

\echo
\echo '== RN10 · isolamento entre empresas (RLS)'
select teste.como('20000000-0000-0000-0000-000000000001');   -- gestor da outra empresa
select teste.ok((select count(*) from products) = 1, 'vê só o próprio produto');
select teste.ok((select count(*) from stock_movements) = 0, 'não vê o razão da Montesc');
select teste.ok((select count(*) from transactions) = 0, 'não vê o financeiro da Montesc');
select teste.ok((select count(*) from audit_logs) = 0, 'não vê a auditoria da Montesc');
select teste.erro($$ select registrar_entrada((teste.prod('CAB-FX-25-AZ')).id, 1, 1) $$,
                  'outra empresa', 'lançar entrada em produto alheio');
select teste.erro($$ insert into sales (organization_id) values ('00000000-0000-0000-0000-00000000a001') $$,
                  'row-level security', 'criar venda na Montesc');
update products set sale_price = 0 where sku = 'CAB-FX-25-AZ';  -- RLS: afeta 0 linhas
select teste.ok((teste.prod('CAB-FX-25-AZ')).sale_price = 3.50, 'UPDATE em produto alheio não tem efeito');

\echo
\echo '== Venda de balcão atômica (registrar_venda)'
select teste.como('10000000-0000-0000-0000-000000000002');   -- atendente
select teste.guardar('venda_pdv', registrar_venda(
  jsonb_build_array(
    jsonb_build_object('product_id', (teste.prod('TOM-20A')).id,   'quantity', 3),
    jsonb_build_object('product_id', (teste.prod('DJ-BIP-32')).id, 'quantity', 1)),
  'dinheiro'));
select teste.ok((teste.prod('TOM-20A')).current_stock = 37 and (teste.prod('DJ-BIP-32')).current_stock = 7,
                'carrinho inteiro baixou do estoque');
select teste.ok((select status from sales where id = teste.pegar('venda_pdv')) = 'fechada'
                and (select total from sales where id = teste.pegar('venda_pdv')) = 107.00,
                'venda fechada com total 3 × 14 + 65 = 107,00');
select teste.ok(teste.contar($$ select 1 from transactions where sale_id = '$$ || teste.pegar('venda_pdv') || $$' and amount = 107 $$) = 1,
                'receita gerada na mesma chamada');

select teste.ok(teste.contar('select 1 from sales') = 3, 'antes da venda que vai falhar: 3 vendas');
select teste.erro($$ select registrar_venda(jsonb_build_array(
                       jsonb_build_object('product_id', (teste.prod('TOM-20A')).id,   'quantity', 2),
                       jsonb_build_object('product_id', (teste.prod('DR-BIP-40')).id, 'quantity', 999)), 'pix') $$,
                  'Estoque insuficiente', 'carrinho com item sem estoque');
select teste.ok((teste.prod('TOM-20A')).current_stock = 37, 'item anterior do carrinho não baixou');
select teste.ok(teste.contar('select 1 from sales') = 3, 'nenhuma venda pela metade ficou gravada');
select teste.erro($$ select registrar_venda('[]'::jsonb, 'pix') $$, 'sem itens', 'carrinho vazio');

select teste.como('10000000-0000-0000-0000-000000000003');   -- eletricista
select teste.erro($$ select registrar_venda(jsonb_build_array(
                       jsonb_build_object('product_id', (teste.prod('TOM-20A')).id, 'quantity', 1)), 'pix') $$,
                  'não registra venda', 'eletricista registrando venda');

\echo
\echo '== Recebimento com vários itens (registrar_entradas)'
select teste.como('10000000-0000-0000-0000-000000000001');   -- gestor
select teste.ok(registrar_entradas(jsonb_build_array(
         jsonb_build_object('product_id', (teste.prod('CDT-34-AM')).id, 'qtd_compra', 2,  'custo_unit_compra', 45.00),
         jsonb_build_object('product_id', (teste.prod('CX-4X2')).id,    'qtd_compra', 1,  'custo_unit_compra', 40.00)),
       '00000000-0000-0000-0000-00000000f002', 'NF 5678') = 2, 'dois itens recebidos');
select teste.ok((teste.prod('CDT-34-AM')).current_stock = 250 and (teste.prod('CX-4X2')).current_stock = 250,
                '2 rolos de 50 m e 1 caixa de 50 un convertidos');
select teste.erro($$ select registrar_entradas(jsonb_build_array(
                       jsonb_build_object('product_id', (teste.prod('CDT-34-AM')).id, 'qtd_compra', 1, 'custo_unit_compra', 45),
                       jsonb_build_object('product_id', (teste.prod('CX-4X2')).id,    'qtd_compra', -1, 'custo_unit_compra', 40))) $$,
                  'Quantidade deve ser positiva', 'linha inválida no recebimento');
select teste.ok((teste.prod('CDT-34-AM')).current_stock = 250, 'linha válida anterior não foi gravada');
select teste.como('10000000-0000-0000-0000-000000000002');   -- atendente
select teste.erro($$ select registrar_entradas(jsonb_build_array(
                       jsonb_build_object('product_id', (teste.prod('CX-4X2')).id, 'qtd_compra', 1, 'custo_unit_compra', 40))) $$,
                  'não pode executar', 'atendente recebendo mercadoria');

\echo
\echo '== Etapa 4 · recebimento gera conta a pagar'
select teste.como('10000000-0000-0000-0000-000000000001');   -- gestor
select receber_nota(
  jsonb_build_array(jsonb_build_object('product_id', (teste.prod('LED-9W')).id, 'qtd_compra', 3, 'custo_unit_compra', 55.00)),
  '00000000-0000-0000-0000-00000000f002', 'NF 9001', (now() at time zone 'America/Sao_Paulo')::date + 30);
select teste.ok(exists (select 1 from transactions
                         where type = 'despesa' and category = 'Compra de mercadoria' and amount = 165.00
                           and status = 'pendente' and supplier_id = '00000000-0000-0000-0000-00000000f002'),
                'conta a pagar de 165,00 ao fornecedor, vencendo em 30 dias');
select teste.ok((teste.prod('LED-9W')).current_stock = 110, '3 caixas de 10 lâmpadas entraram (80 + 30)');

\echo
\echo '== Etapa 4 · lançamentos manuais'
insert into transactions (organization_id, type, category, description, amount, due_date, status, paid_at, payment_method)
values ('00000000-0000-0000-0000-00000000a001', 'despesa', 'Aluguel', 'Aluguel da loja', 1500,
        (now() at time zone 'America/Sao_Paulo')::date, 'pago', now(), 'pix'),
       ('00000000-0000-0000-0000-00000000a001', 'despesa', 'Impostos', 'DAS do mês', 200,
        (now() at time zone 'America/Sao_Paulo')::date, 'pendente', null, null);
select teste.ok((select count(*) from transactions where sale_id is null and service_order_id is null) = 3,
                'gestor lança despesas manuais');

\echo
\echo '== Etapa 4 · fluxo de caixa'
select teste.ok((select entradas from fluxo_caixa((now() at time zone 'America/Sao_Paulo')::date, (now() at time zone 'America/Sao_Paulo')::date))
                = (select sum(amount) from transactions where type = 'receita' and status = 'pago'),
                'entradas do dia = receitas pagas (642,50)');
select teste.ok((select saidas from fluxo_caixa((now() at time zone 'America/Sao_Paulo')::date, (now() at time zone 'America/Sao_Paulo')::date)) = 1500,
                'saídas do dia = aluguel pago (1.500,00)');
select teste.ok((select a_pagar from fluxo_caixa((now() at time zone 'America/Sao_Paulo')::date, (now() at time zone 'America/Sao_Paulo')::date)) = 200,
                'a pagar hoje = imposto pendente (200,00); a compra vence depois');
select teste.ok((select count(*) from fluxo_caixa('2026-11-01', '2026-11-30')) = 30, 'um registro por dia do período');
select teste.erro($$ select * from fluxo_caixa('2026-01-01', '2027-06-30') $$, 'Período inválido', 'período maior que um ano');

\echo
\echo '== Etapa 4 · DRE'
select teste.ok((select valor from dre((now() at time zone 'America/Sao_Paulo')::date, (now() at time zone 'America/Sao_Paulo')::date)
                  where linha = 'Receita bruta') = 642.50,
                'receita bruta = 107,00 balcão + 535,50 serviço (venda cancelada fora)');
select teste.ok((select valor from dre((now() at time zone 'America/Sao_Paulo')::date, (now() at time zone 'America/Sao_Paulo')::date)
                  where linha = 'Custo do material vendido no balcão') = -60.50,
                'CMV balcão = 3 × 7,50 + 1 × 38,00');
select teste.ok((select valor from dre((now() at time zone 'America/Sao_Paulo')::date, (now() at time zone 'America/Sao_Paulo')::date)
                  where linha = 'Perdas e ajustes de estoque') = -8.00,
                'ajuste de −2 fitas a 4,00 entra como perda');
select teste.ok(not exists (select 1 from dre((now() at time zone 'America/Sao_Paulo')::date, (now() at time zone 'America/Sao_Paulo')::date)
                             where linha = 'Compra de mercadoria'),
                'compra de mercadoria não é despesa no DRE');
select teste.ok((select valor from dre((now() at time zone 'America/Sao_Paulo')::date, (now() at time zone 'America/Sao_Paulo')::date)
                  where tipo = 'resultado') = -1235.50,
                'resultado = 642,50 − 200 − 60,50 − 109,50 − 8 − 1.500 = −1.235,50');

\echo
\echo '== Etapa 4 · curva ABC'
select teste.ok((select count(*) from curva_abc((now() at time zone 'America/Sao_Paulo')::date, (now() at time zone 'America/Sao_Paulo')::date)) = 4,
                '4 produtos com receita (cabo da venda cancelada se anula)');
select teste.ok((select sku from curva_abc((now() at time zone 'America/Sao_Paulo')::date, (now() at time zone 'America/Sao_Paulo')::date) limit 1) = 'QD-12',
                'quadro de distribuição lidera (98,00)');
select teste.ok((select classe from curva_abc((now() at time zone 'America/Sao_Paulo')::date, (now() at time zone 'America/Sao_Paulo')::date)
                  where sku = 'TOM-20A') = 'B',
                'tomada 20 A fica na classe B');

\echo
\echo '== Etapa 4 · código de barras'
update products set barcode = '7891234567890' where sku = 'DJ-MONO-16';
select teste.erro($$ update products set barcode = '7891234567890' where sku = 'DJ-MONO-20' $$,
                  'duplicate key', 'mesmo código de barras em dois produtos');

\echo
\echo '== Etapa 4 · acesso ao financeiro'
select teste.como('10000000-0000-0000-0000-000000000002');   -- atendente
select teste.erro($$ select * from dre(current_date, current_date) $$, 'Só o gestor', 'atendente abrindo o DRE');
select teste.erro($$ select * from fluxo_caixa(current_date, current_date) $$, 'Só o gestor', 'atendente abrindo o fluxo de caixa');
select teste.como('20000000-0000-0000-0000-000000000001');   -- gestor da outra empresa
select teste.ok((select valor from dre((now() at time zone 'America/Sao_Paulo')::date, (now() at time zone 'America/Sao_Paulo')::date)
                  where linha = 'Receita bruta') = 0,
                'gestor de outra empresa vê DRE zerado (nada da Montesc)');
reset role; set role anon;
select set_config('request.jwt.claim.sub', '', false);
select teste.erro($$ select * from dre(current_date, current_date) $$, 'permission denied', 'visitante sem login chamando o DRE');
reset role; set role authenticated;

\echo
\echo '== Etapa 5 · importação do catálogo'
select teste.como('10000000-0000-0000-0000-000000000001');   -- gestor
select teste.ok((importar_produtos(jsonb_build_array(
  jsonb_build_object('sku', 'cab-pp-3x15', 'nome', 'Cabo PP 3 x 1,5 mm²', 'categoria', 'Fios e cabos',
                     'unidade_venda', 'm', 'unidade_compra', 'rolo', 'fator', '100', 'preco', '6.90',
                     'estoque_minimo', '50', 'estoque_inicial', '200', 'custo_unitario', '4.10'),
  jsonb_build_object('sku', 'PLUG-10A', 'nome', 'Plugue macho 10 A', 'categoria', 'Plugues e adaptadores',
                     'unidade_venda', 'un', 'preco', '7', 'estoque_inicial', '0', 'codigo_barras', '7890000000017'),
  jsonb_build_object('sku', 'TOM-10A', 'nome', 'já existe', 'preco', '1')
)) ->> 'criados')::int = 2, 'dois produtos novos criados');
select teste.ok((teste.prod('CAB-PP-3X15')).current_stock = 200 and (teste.prod('CAB-PP-3X15')).average_cost = 4.10,
                'estoque inicial de 200 m a 4,10/m (2 rolos convertidos)');
select teste.ok((teste.prod('TOM-10A')).name = 'Tomada 2P+T 10 A', 'SKU existente não foi sobrescrito');
select teste.ok(exists (select 1 from categories where name = 'Plugues e adaptadores'), 'categoria nova criada');
select teste.erro($$ select importar_produtos(jsonb_build_array(
                       jsonb_build_object('sku', 'OK-1', 'nome', 'Válido', 'preco', '1'),
                       jsonb_build_object('sku', 'RUIM-1', 'nome', 'Unidade errada', 'unidade_venda', 'litro', 'preco', '1'))) $$,
                  'Linha 3 (SKU RUIM-1)', 'linha com unidade inválida aponta a linha');
select teste.ok(not exists (select 1 from products where sku = 'OK-1'), 'nada da importação com erro foi gravado');
select teste.como('10000000-0000-0000-0000-000000000002');   -- atendente
select teste.erro($$ select importar_produtos('[{"sku":"X","nome":"X"}]'::jsonb) $$, 'Só o gestor', 'atendente importando');

\echo
\echo '== Usuário sem login'
reset role; set role anon;
select set_config('request.jwt.claim.sub', '', false);
select teste.ok((select count(*) from products) = 0, 'anônimo não vê produtos');
select teste.ok((select count(*) from clients) = 0, 'anônimo não vê clientes');

reset role;
\echo
\echo '>>> TODOS OS TESTES PASSARAM'
