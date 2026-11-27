-- =====================================================================
-- Etapa 2 · Migração 1/3 — Schema
-- Sistema de estoque e financeiro · Eletro Comercial Montesc
--
-- Tabelas, tipos, restrições e índices. As regras de negócio que
-- dependem de mais de uma linha ficam na migração 2 (triggers).
-- Referência dos requisitos: nota "Etapa 1 - Requisitos" (RF/RN).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------

create type user_role as enum ('gestor', 'atendente', 'eletricista');

-- Sinal da quantidade em stock_movements depende do tipo (ver check).
create type movement_type as enum (
  'entrada',               -- compra de fornecedor            (+)
  'venda',                 -- item de venda de balcão         (-)
  'estorno_venda',         -- item removido / venda cancelada (+)
  'servico',               -- retirada para ordem de serviço  (-)
  'devolucao_servico',     -- sobra que volta da obra         (+)
  'perda',                 -- quebra, extravio                (-)
  'devolucao_fornecedor',  -- devolução ao fornecedor         (-)
  'ajuste'                 -- correção de inventário          (+/-)
);

create type payment_method     as enum ('pix', 'dinheiro', 'debito', 'credito');
create type sale_status        as enum ('aberta', 'fechada', 'cancelada');
create type service_status     as enum ('aberta', 'fechada', 'cancelada');
create type transaction_type   as enum ('receita', 'despesa');
create type transaction_status as enum ('pendente', 'pago', 'cancelado');
create type business_front     as enum ('balcao', 'servico', 'geral');  -- RF20: balcão × serviços

-- ---------------------------------------------------------------------
-- Empresa e usuários
-- ---------------------------------------------------------------------

create table organizations (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  cnpj        text,
  created_at  timestamptz not null default now()
);

-- Um perfil por usuário do Supabase Auth.
create table profiles (
  id               uuid primary key references auth.users (id) on delete cascade,
  organization_id  uuid not null references organizations (id),
  full_name        text not null,
  role             user_role not null,
  active           boolean not null default true,
  created_at       timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Cadastros
-- ---------------------------------------------------------------------

create table categories (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references organizations (id),
  name             text not null,
  unique (organization_id, name)
);

create table suppliers (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references organizations (id),
  name             text not null,
  cnpj             text,
  phone            text,
  email            text,
  created_at       timestamptz not null default now()
);

-- LGPD: só o mínimo necessário. document (CPF/CNPJ) é opcional.
-- anonymized_at marca cliente cujos dados pessoais foram apagados a pedido.
create table clients (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references organizations (id),
  name             text not null,
  phone            text,
  address          text,
  document         text,
  anonymized_at    timestamptz,
  created_at       timestamptz not null default now()
);

create table products (
  id                 uuid primary key default gen_random_uuid(),
  organization_id    uuid not null references organizations (id),
  category_id        uuid references categories (id),
  sku                text not null,
  name               text not null,
  unit_of_sale       text not null default 'un'
                     check (unit_of_sale in ('un', 'm', 'rolo', 'cx', 'pc', 'kg')),
  unit_of_purchase   text not null default 'un'
                     check (unit_of_purchase in ('un', 'm', 'rolo', 'cx', 'pc', 'kg')),
  conversion_factor  numeric(12,3) not null default 1 check (conversion_factor > 0),  -- RN07
  average_cost       numeric(12,4) not null default 0 check (average_cost >= 0),      -- RN09
  sale_price         numeric(12,2) not null default 0 check (sale_price >= 0),
  current_stock      numeric(12,3) not null default 0 check (current_stock >= 0),     -- RN01
  min_stock          numeric(12,3) not null default 0 check (min_stock >= 0),
  active             boolean not null default true,
  created_at         timestamptz not null default now(),
  unique (organization_id, sku)
);

comment on column products.current_stock is
  'Saldo em unidade de venda. Nunca editado à mão: é consequência de stock_movements (RN02).';
comment on column products.conversion_factor is
  'Quantas unidades de venda há em uma unidade de compra. Ex.: rolo de 100 m → 100.';

-- ---------------------------------------------------------------------
-- Vendas de balcão
-- ---------------------------------------------------------------------

create table sales (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references organizations (id),
  client_id        uuid references clients (id),          -- RF10: nulo = consumidor final
  status           sale_status not null default 'aberta',
  payment_method   payment_method,
  total            numeric(12,2) not null default 0 check (total >= 0),
  cancel_reason    text,
  created_by       uuid default auth.uid(),
  created_at       timestamptz not null default now(),
  closed_at        timestamptz,
  canceled_at      timestamptz,
  check (status <> 'fechada'   or (payment_method is not null and closed_at is not null)),
  check (status <> 'cancelada' or (canceled_at is not null and cancel_reason is not null))
);

create table sale_items (
  id               uuid primary key default gen_random_uuid(),
  sale_id          uuid not null references sales (id),
  organization_id  uuid not null references organizations (id),
  product_id       uuid not null references products (id),
  quantity         numeric(12,3) not null check (quantity > 0),
  unit_price       numeric(12,2) not null check (unit_price >= 0),   -- RN08: congelado na venda
  unit_cost        numeric(12,4) not null default 0,                -- custo médio no momento (margem)
  subtotal         numeric(12,2) generated always as (round(quantity * unit_price, 2)) stored
);

-- ---------------------------------------------------------------------
-- Ordens de serviço (instalações)
-- Achado da Etapa 1. O material da OS não tem tabela própria:
-- é a soma das movimentações 'servico' e 'devolucao_servico' com o
-- service_order_id dela — o razão de estoque já é o registro.
-- ---------------------------------------------------------------------

create table service_orders (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references organizations (id),
  client_id         uuid not null references clients (id),
  assigned_to       uuid references profiles (id),       -- eletricista responsável
  address           text not null,
  description       text not null,
  status            service_status not null default 'aberta',
  labor_value       numeric(12,2) not null default 0 check (labor_value >= 0),
  material_cost     numeric(12,2) not null default 0,    -- custo (preenchido ao fechar)
  material_billed   numeric(12,2) not null default 0,    -- cobrado do cliente (preenchido ao fechar)
  created_by        uuid default auth.uid(),
  opened_at         timestamptz not null default now(),
  closed_at         timestamptz,
  check (status <> 'fechada' or closed_at is not null)
);

-- ---------------------------------------------------------------------
-- Razão de estoque: toda entrada e saída (RN02, RN03)
-- ---------------------------------------------------------------------

create table stock_movements (
  id                bigint generated always as identity primary key,
  organization_id   uuid not null references organizations (id),
  product_id        uuid not null references products (id),
  type              movement_type not null,
  quantity          numeric(12,3) not null,        -- em unidade de venda, com sinal
  unit_cost         numeric(12,4),                 -- custo unitário (entrada) ou custo médio (saída)
  unit_price        numeric(12,2),                 -- preço praticado (venda e serviço)
  supplier_id       uuid references suppliers (id),
  sale_id           uuid references sales (id),
  service_order_id  uuid references service_orders (id),
  reason            text,
  created_by        uuid default auth.uid(),
  created_at        timestamptz not null default now(),

  -- O sinal tem que bater com o tipo.
  check (
    (type in ('entrada', 'estorno_venda', 'devolucao_servico') and quantity > 0) or
    (type in ('venda', 'servico', 'perda', 'devolucao_fornecedor') and quantity < 0) or
    (type = 'ajuste' and quantity <> 0)
  ),
  -- Cada tipo aponta para a origem certa.
  check (type not in ('venda', 'estorno_venda') or sale_id is not null),
  check (type not in ('servico', 'devolucao_servico') or service_order_id is not null),
  check (type <> 'entrada' or unit_cost is not null),
  -- Perda e ajuste exigem justificativa.
  check (type not in ('perda', 'ajuste') or nullif(trim(reason), '') is not null)
);

-- ---------------------------------------------------------------------
-- Financeiro
-- ---------------------------------------------------------------------

create table transactions (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references organizations (id),
  type              transaction_type not null,
  front             business_front not null default 'geral',
  category          text not null,
  description       text,
  amount            numeric(12,2) not null check (amount > 0),
  payment_method    payment_method,
  due_date          date not null default current_date,
  paid_at           timestamptz,
  status            transaction_status not null default 'pendente',
  sale_id           uuid unique references sales (id),            -- no máximo uma receita por venda
  service_order_id  uuid unique references service_orders (id),   -- no máximo uma receita por OS
  created_by        uuid default auth.uid(),
  created_at        timestamptz not null default now(),
  check (status <> 'pago' or paid_at is not null)
);

-- ---------------------------------------------------------------------
-- Alertas de estoque mínimo (preenchida por trigger, lida pelo painel)
-- ---------------------------------------------------------------------

create table stock_alerts (
  id               bigint generated always as identity primary key,
  organization_id  uuid not null references organizations (id),
  product_id       uuid not null references products (id),
  stock_at_alert   numeric(12,3) not null,
  min_stock        numeric(12,3) not null,
  created_at       timestamptz not null default now(),
  resolved_at      timestamptz
);

-- Só um alerta aberto por produto.
create unique index stock_alerts_one_open on stock_alerts (product_id) where resolved_at is null;

-- ---------------------------------------------------------------------
-- Auditoria
-- ---------------------------------------------------------------------

create table audit_logs (
  id               bigint generated always as identity primary key,
  organization_id  uuid,
  table_name       text not null,
  record_id        text not null,
  action           text not null check (action in ('UPDATE', 'DELETE')),
  old_data         jsonb,
  new_data         jsonb,
  user_id          uuid default auth.uid(),
  created_at       timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Índices (consultas mais frequentes + chaves estrangeiras)
-- ---------------------------------------------------------------------

create index on profiles        (organization_id);
create index on products        (organization_id, category_id);
create index on products        (organization_id, name);
create index on stock_movements (product_id, created_at desc);
create index on stock_movements (organization_id, created_at desc);
create index on stock_movements (sale_id)          where sale_id is not null;
create index on stock_movements (service_order_id) where service_order_id is not null;
create index on sales           (organization_id, created_at desc);
create index on sale_items      (sale_id);
create index on service_orders  (organization_id, status);
create index on service_orders  (assigned_to);          -- RLS do eletricista
create index on service_orders  (client_id);
create index on sales           (client_id) where client_id is not null;
create index on sale_items      (product_id);
create index on stock_movements (supplier_id) where supplier_id is not null;
create index on stock_alerts    (product_id);
create index on products        (category_id);
create index on transactions    (organization_id, due_date);
create index on transactions    (organization_id, status) where status = 'pendente';
create index on clients         (organization_id, name);
create index on audit_logs      (organization_id, created_at desc);
