-- =====================================================================
-- Etapa 4 · Migração 5 — Financeiro e incrementos
--
--   • código de barras no produto (leitor USB no balcão)
--   • fornecedor no lançamento financeiro (contas a pagar)
--   • recebimento de mercadoria pode gerar a conta a pagar
--   • fluxo_caixa()  — entradas e saídas por dia + o que vence
--   • dre()          — Demonstração do Resultado por competência
--   • curva_abc()    — o que mais gera receita
--
-- As três funções de relatório são SECURITY INVOKER: leem com as
-- permissões de quem chama (o RLS vale) e ainda conferem se é gestor.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Código de barras (RF23). Um leitor USB "digita" o código e aperta
-- Enter — a busca do caixa já trata isso.
-- ---------------------------------------------------------------------
alter table products add column barcode text;
create unique index products_barcode_unico on products (organization_id, barcode) where barcode is not null;

-- ---------------------------------------------------------------------
-- Fornecedor no lançamento (conta a pagar)
-- ---------------------------------------------------------------------
alter table transactions add column supplier_id uuid references suppliers (id);
create index on transactions (supplier_id) where supplier_id is not null;
create index on transactions (organization_id, paid_at) where status = 'pago';

-- Categoria reservada: compra de mercadoria vira estoque, não despesa.
-- No DRE ela não entra (o custo aparece quando o material sai, no CMV);
-- no fluxo de caixa entra normalmente, porque o dinheiro saiu.
comment on column transactions.category is
  'Texto livre. "Compra de mercadoria" é tratada à parte no DRE; "Impostos" entra como dedução da receita.';

-- ---------------------------------------------------------------------
-- Recebimento + conta a pagar numa transação só.
-- p_vencimento preenchido → lança a despesa com o total da nota.
-- ---------------------------------------------------------------------
drop function if exists registrar_entradas(jsonb, uuid, text);

create function registrar_entradas(
  p_itens       jsonb,                -- [{"product_id": "...", "qtd_compra": 2, "custo_unit_compra": 230.00}, ...]
  p_supplier_id uuid default null,
  p_obs         text default null,
  p_vencimento  date default null     -- gera conta a pagar com esse vencimento
) returns integer
language plpgsql set search_path = public as $$
declare
  item  jsonb;
  n     integer := 0;
  total numeric := 0;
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
    total := total + (item ->> 'qtd_compra')::numeric * (item ->> 'custo_unit_compra')::numeric;
    n := n + 1;
  end loop;

  if p_vencimento is not null and total > 0 then
    insert into transactions
      (organization_id, type, front, category, description, amount, due_date, supplier_id)
    values
      (current_org_id(), 'despesa', 'geral', 'Compra de mercadoria',
       coalesce('Compra · ' || nullif(trim(p_obs), ''), 'Compra de mercadoria'),
       round(total, 2), p_vencimento, p_supplier_id);
  end if;

  return n;
end $$;

-- ---------------------------------------------------------------------
-- Fluxo de caixa (RF19)
-- entradas/saídas: o que foi pago, pelo dia do pagamento
-- a_receber/a_pagar: o que está pendente, pelo vencimento
-- ---------------------------------------------------------------------
create function fluxo_caixa(p_inicio date, p_fim date)
returns table (dia date, entradas numeric, saidas numeric, a_receber numeric, a_pagar numeric)
language plpgsql stable set search_path = public as $$
declare
  ini timestamptz := p_inicio::timestamp at time zone 'America/Sao_Paulo';
  fim timestamptz := (p_fim + 1)::timestamp at time zone 'America/Sao_Paulo';
begin
  if current_user_role() is distinct from 'gestor' then
    raise exception 'Só o gestor vê o financeiro.' using errcode = '42501';
  end if;
  if p_fim < p_inicio or p_fim - p_inicio > 370 then
    raise exception 'Período inválido (máximo de um ano).';
  end if;

  return query
  with dias as (
    select generate_series(p_inicio, p_fim, interval '1 day')::date as dia
  ),
  pagos as (
    select (t.paid_at at time zone 'America/Sao_Paulo')::date as dia,
           coalesce(sum(t.amount) filter (where t.type = 'receita'), 0) as e,
           coalesce(sum(t.amount) filter (where t.type = 'despesa'), 0) as s
      from transactions t
     where t.status = 'pago' and t.paid_at >= ini and t.paid_at < fim
     group by 1
  ),
  pendentes as (
    select t.due_date as dia,
           coalesce(sum(t.amount) filter (where t.type = 'receita'), 0) as r,
           coalesce(sum(t.amount) filter (where t.type = 'despesa'), 0) as p
      from transactions t
     where t.status = 'pendente' and t.due_date between p_inicio and p_fim
     group by 1
  )
  select d.dia,
         coalesce(pg.e, 0)::numeric, coalesce(pg.s, 0)::numeric,
         coalesce(pe.r, 0)::numeric, coalesce(pe.p, 0)::numeric
    from dias d
    left join pagos pg on pg.dia = d.dia
    left join pendentes pe on pe.dia = d.dia
   order by d.dia;
end $$;

-- ---------------------------------------------------------------------
-- DRE simplificado por competência (RF21)
-- Receita: venda fechada / OS fechada no período (independe de pagamento)
-- Custo:   custo médio do material no momento em que saiu
-- Despesa: lançamentos pelo vencimento, menos compra de mercadoria
-- Valores de custo e despesa vêm negativos.
-- ---------------------------------------------------------------------
create function dre(p_inicio date, p_fim date)
returns table (ordem integer, tipo text, linha text, valor numeric)
language plpgsql stable set search_path = public as $$
declare
  ini timestamptz := p_inicio::timestamp at time zone 'America/Sao_Paulo';
  fim timestamptz := (p_fim + 1)::timestamp at time zone 'America/Sao_Paulo';
  rec_balcao  numeric;  cmv_balcao  numeric;
  rec_servico numeric;  cmv_servico numeric;
  impostos    numeric;  perdas      numeric;
  despesas    numeric;
  r record;
  i integer := 20;
begin
  if current_user_role() is distinct from 'gestor' then
    raise exception 'Só o gestor vê o financeiro.' using errcode = '42501';
  end if;
  if p_fim < p_inicio then raise exception 'Período inválido.'; end if;

  select coalesce(sum(it.subtotal), 0), coalesce(sum(it.quantity * it.unit_cost), 0)
    into rec_balcao, cmv_balcao
    from sales s join sale_items it on it.sale_id = s.id
   where s.status = 'fechada' and s.closed_at >= ini and s.closed_at < fim;

  select coalesce(sum(labor_value + material_billed), 0), coalesce(sum(material_cost), 0)
    into rec_servico, cmv_servico
    from service_orders
   where status = 'fechada' and closed_at >= ini and closed_at < fim;

  -- perda e ajuste de inventário: custo médio do que sumiu (ajuste positivo abate)
  select coalesce(sum(-quantity * unit_cost), 0)
    into perdas
    from stock_movements
   where type in ('perda', 'ajuste') and created_at >= ini and created_at < fim;

  select coalesce(sum(amount) filter (where category = 'Impostos'), 0),
         coalesce(sum(amount) filter (where category not in ('Impostos', 'Compra de mercadoria')), 0)
    into impostos, despesas
    from transactions
   where type = 'despesa' and status <> 'cancelado' and due_date between p_inicio and p_fim;

  ordem := 1;  tipo := 'receita';   linha := 'Vendas de balcão';                       valor := rec_balcao;  return next;
  ordem := 2;  tipo := 'receita';   linha := 'Serviços de instalação';                 valor := rec_servico; return next;
  ordem := 3;  tipo := 'subtotal';  linha := 'Receita bruta';                          valor := rec_balcao + rec_servico; return next;
  ordem := 4;  tipo := 'deducao';   linha := 'Impostos sobre vendas';                  valor := -impostos;   return next;
  ordem := 5;  tipo := 'subtotal';  linha := 'Receita líquida';                        valor := rec_balcao + rec_servico - impostos; return next;
  ordem := 6;  tipo := 'custo';     linha := 'Custo do material vendido no balcão';    valor := -round(cmv_balcao, 2); return next;
  ordem := 7;  tipo := 'custo';     linha := 'Custo do material aplicado em serviços'; valor := -cmv_servico; return next;
  ordem := 8;  tipo := 'subtotal';  linha := 'Lucro bruto';
  valor := rec_balcao + rec_servico - impostos - round(cmv_balcao, 2) - cmv_servico; return next;
  ordem := 10; tipo := 'despesa';   linha := 'Perdas e ajustes de estoque';            valor := -round(perdas, 2); return next;

  for r in
    select category, sum(amount) as total
      from transactions
     where type = 'despesa' and status <> 'cancelado' and due_date between p_inicio and p_fim
       and category not in ('Impostos', 'Compra de mercadoria')
     group by category
     order by sum(amount) desc
  loop
    ordem := i; tipo := 'despesa'; linha := r.category; valor := -r.total; return next;
    i := i + 1;
  end loop;

  ordem := 99; tipo := 'resultado'; linha := 'Resultado do período';
  valor := rec_balcao + rec_servico - impostos - round(cmv_balcao, 2) - cmv_servico - round(perdas, 2) - despesas;
  return next;
end $$;

-- ---------------------------------------------------------------------
-- Curva ABC (RF24): produtos pela receita que geraram no período
-- Conta venda de balcão e material de OS; estornos já abatem.
-- A = até 80% da receita acumulada, B = até 95%, C = o resto.
-- ---------------------------------------------------------------------
create function curva_abc(p_inicio date, p_fim date)
returns table (product_id uuid, sku text, nome text, unidade text,
               quantidade numeric, receita numeric, participacao numeric, acumulado numeric, classe text)
language plpgsql stable set search_path = public as $$
declare
  ini timestamptz := p_inicio::timestamp at time zone 'America/Sao_Paulo';
  fim timestamptz := (p_fim + 1)::timestamp at time zone 'America/Sao_Paulo';
begin
  if current_user_role() is distinct from 'gestor' then
    raise exception 'Só o gestor vê os relatórios.' using errcode = '42501';
  end if;
  if p_fim < p_inicio then raise exception 'Período inválido.'; end if;

  return query
  with base as (
    select m.product_id as pid,
           sum(-m.quantity) as qtd,
           sum(-m.quantity * m.unit_price) as rec
      from stock_movements m
     where m.type in ('venda', 'estorno_venda', 'servico', 'devolucao_servico')
       and m.created_at >= ini and m.created_at < fim
     group by m.product_id
    having sum(-m.quantity * m.unit_price) > 0
  ),
  total as (select sum(rec) as t from base),
  ordenado as (
    select b.*, b.rec / t.t as part,
           sum(b.rec) over (order by b.rec desc, b.pid) / t.t as acum
      from base b cross join total t
  )
  select o.pid, p.sku, p.name, p.unit_of_sale,
         o.qtd, round(o.rec, 2), round(o.part * 100, 2), round(o.acum * 100, 2),
         case when o.acum - o.part < 0.80 then 'A'
              when o.acum - o.part < 0.95 then 'B'
              else 'C' end
    from ordenado o
    join products p on p.id = o.pid
   order by o.rec desc;
end $$;
