-- =====================================================================
-- Dados de exemplo — Eletro Comercial Montesc
-- Rodado pelo Supabase depois das migrações (supabase db reset).
-- Preços e custos são de referência para teste, não da empresa real.
-- Usuários não entram aqui: são criados no Supabase Auth e depois
-- ganham uma linha em profiles (ver README).
-- =====================================================================

insert into organizations (id, name)
values ('00000000-0000-0000-0000-00000000a001', 'Eletro Comercial Montesc');

insert into categories (organization_id, name)
select '00000000-0000-0000-0000-00000000a001', unnest(array[
  'Fios e cabos', 'Proteção', 'Tomadas e interruptores', 'Eletrodutos e conexões',
  'Caixas e quadros', 'Iluminação', 'Emendas e acabamento', 'Ferramentas'
]);

insert into suppliers (id, organization_id, name, phone)
values
  ('00000000-0000-0000-0000-00000000f001', '00000000-0000-0000-0000-00000000a001',
   'Distribuidora Elétrica Litoral', '(47) 0000-0001'),
  ('00000000-0000-0000-0000-00000000f002', '00000000-0000-0000-0000-00000000a001',
   'Atacado Vale do Itajaí',         '(47) 0000-0002');

-- ---------------------------------------------------------------------
-- Produtos (nascem com saldo zero — RN02)
-- ---------------------------------------------------------------------
with dados (sku, nome, categoria, und_venda, und_compra, fator, preco, minimo) as (values
  ('CAB-FX-25-AZ', 'Cabo flexível 2,5 mm² azul',          'Fios e cabos',            'm',  'rolo', 100, 3.20, 100),
  ('CAB-FX-25-VM', 'Cabo flexível 2,5 mm² vermelho',      'Fios e cabos',            'm',  'rolo', 100, 3.20, 100),
  ('CAB-FX-15-AZ', 'Cabo flexível 1,5 mm² azul',          'Fios e cabos',            'm',  'rolo', 100, 2.20, 100),
  ('CAB-FX-40-PT', 'Cabo flexível 4 mm² preto',           'Fios e cabos',            'm',  'rolo', 100, 5.00,  50),
  ('CAB-FX-60-PT', 'Cabo flexível 6 mm² preto',           'Fios e cabos',            'm',  'rolo', 100, 7.50,  50),
  ('DJ-MONO-16',   'Disjuntor monopolar 16 A',            'Proteção',                'un', 'un',     1, 16.00, 10),
  ('DJ-MONO-20',   'Disjuntor monopolar 20 A',            'Proteção',                'un', 'un',     1, 16.00, 10),
  ('DJ-BIP-32',    'Disjuntor bipolar 32 A',              'Proteção',                'un', 'un',     1, 65.00,  4),
  ('DR-BIP-40',    'Interruptor DR bipolar 40 A 30 mA',   'Proteção',                'un', 'un',     1, 159.00, 3),
  ('DPS-275-20',   'DPS 275 V 20 kA',                     'Proteção',                'un', 'un',     1, 49.00,  5),
  ('TOM-10A',      'Tomada 2P+T 10 A',                    'Tomadas e interruptores', 'un', 'un',     1, 12.00, 20),
  ('TOM-20A',      'Tomada 2P+T 20 A',                    'Tomadas e interruptores', 'un', 'un',     1, 14.00, 20),
  ('INT-SIMP',     'Interruptor simples',                 'Tomadas e interruptores', 'un', 'un',     1, 10.00, 20),
  ('CDT-34-AM',    'Conduíte corrugado 3/4" amarelo',     'Eletrodutos e conexões',  'm',  'rolo',  50, 1.90, 50),
  ('CX-4X2',       'Caixa de embutir 4x2',                'Caixas e quadros',        'un', 'cx',    50, 1.80, 50),
  ('QD-12',        'Quadro de distribuição 12 disjuntores','Caixas e quadros',       'un', 'un',     1, 98.00,  2),
  ('LED-9W',       'Lâmpada LED 9 W',                     'Iluminação',              'un', 'cx',    10, 11.00, 20),
  ('REF-LED-50',   'Refletor LED 50 W',                   'Iluminação',              'un', 'un',     1, 69.00,  3),
  ('FITA-ISO-20',  'Fita isolante 20 m',                  'Emendas e acabamento',    'un', 'un',     1,  8.00, 15)
)
insert into products (organization_id, category_id, sku, name, unit_of_sale,
                      unit_of_purchase, conversion_factor, sale_price, min_stock)
select '00000000-0000-0000-0000-00000000a001', c.id, d.sku, d.nome, d.und_venda,
       d.und_compra, d.fator, d.preco, d.minimo
  from dados d
  join categories c on c.name = d.categoria
                   and c.organization_id = '00000000-0000-0000-0000-00000000a001';

-- ---------------------------------------------------------------------
-- Estoque inicial como entrada (calcula o custo médio de verdade)
-- quantidade e custo já em unidade de venda
-- ---------------------------------------------------------------------
with inicial (sku, qtd, custo) as (values
  ('CAB-FX-25-AZ', 300, 2.10), ('CAB-FX-25-VM', 300, 2.10), ('CAB-FX-15-AZ', 200, 1.40),
  ('CAB-FX-40-PT', 100, 3.30), ('CAB-FX-60-PT', 100, 5.00),
  ('DJ-MONO-16',    30, 9.00), ('DJ-MONO-20',    30, 9.00), ('DJ-BIP-32',     8, 38.00),
  ('DR-BIP-40',      2, 95.00),                                   -- abaixo do mínimo → alerta
  ('DPS-275-20',    10, 28.00),
  ('TOM-10A',       60, 6.50), ('TOM-20A',       40, 7.50), ('INT-SIMP',     50, 5.50),
  ('CDT-34-AM',    150, 0.90), ('CX-4X2',       200, 0.80), ('QD-12',         4, 55.00),
  ('LED-9W',        80, 5.50), ('REF-LED-50',     6, 38.00), ('FITA-ISO-20',  12, 4.00)  -- abaixo → alerta
)
insert into stock_movements (product_id, type, quantity, unit_cost, supplier_id, reason)
select p.id, 'entrada', i.qtd, i.custo, '00000000-0000-0000-0000-00000000f001', 'Estoque inicial'
  from inicial i
  join products p on p.sku = i.sku
                 and p.organization_id = '00000000-0000-0000-0000-00000000a001';
