# Sistema de estoque e financeiro — Eletro Comercial Montesc

Projeto de extensão universitária. Controle de estoque, ordens de serviço (instalações) e financeiro para uma empresa de instalação elétrica de Itajaí/SC.

> **Vendas de balcão desligadas.** A Montesc não vende mais no balcão, então as telas de venda estão escondidas (`web/src/lib/modulos.ts`, `VENDAS_ATIVAS = false`). O banco, as regras e os testes de venda continuam; para religar, basta trocar para `true`.

**Etapas prontas:** 1 (requisitos), 2 (banco de dados), 3 (estoque, vendas e ordens de serviço) e 4 (financeiro, relatórios e código de barras). **Em andamento:** 5 (implantação na Montesc — roteiro em `docs/IMPLANTACAO.md`). As regras de negócio moram no banco, em triggers e funções, e valem para qualquer caminho de escrita — a tela só chama.

## Estrutura

```
supabase/
  migrations/
    20261127120000_schema.sql               tabelas, tipos, restrições, índices
    20261127120100_funcoes_e_triggers.sql   regras de negócio em PL/pgSQL
    20261127120200_rls_e_views.sql          Row Level Security e views
    20261127130000_operacoes_atomicas.sql   venda e recebimento numa transação só
    20261127140000_financeiro.sql           fluxo de caixa, DRE, curva ABC, código de barras
    20261127150000_permissoes_api.sql       fecha as funções para quem não está logado
    20261127160000_ajustes_advisor.sql      correções apontadas pelo Supabase Advisor
    20261129120000_importacao.sql           importação do catálogo por planilha
  seed.sql                                  empresa, categorias e 19 produtos de exemplo
web/                                        app Next.js (telas)
docs/
  modelo.dbml                               diagrama ER (abrir no dbdiagram.io)
  IMPLANTACAO.md                            roteiro da implantação (Vercel, Supabase, troca dos dados de teste)
  entrega/                                  manual do usuário, treinamento, declaração, relatório, controle de horas
tests/
  supabase_stub.sql                         imita o auth do Supabase (só para teste local)
  test_regras.sql                           101 testes das regras e do RLS
  rodar_testes.sh                           recria o banco e roda tudo
```

## Projeto no Supabase

Já existe um projeto criado e com todas as migrações aplicadas: **montesc-extensao** (região São Paulo, plano gratuito), com o seed e três usuários de teste (gestor, atendente, eletricista). Os logins de teste ficam no arquivo `ACESSOS-TESTE.txt`, que está no `.gitignore` e não vai para o GitHub.

As migrações foram aplicadas pelo painel/MCP, então o histórico remoto tem versões diferentes dos nomes destes arquivos. Antes de usar `supabase db push`, alinhe com `supabase migration repair`.

## Subir num projeto novo do Supabase

Com a [Supabase CLI](https://supabase.com/docs/guides/cli) instalada, na raiz do projeto:

```bash
supabase init                 # cria supabase/config.toml (não mexe nas migrações)
supabase start                # banco local em Docker
supabase db reset             # aplica as migrações e o seed.sql
```

Para o projeto na nuvem: `supabase link --project-ref <id>` e depois `supabase db push`.

### Usuários

Usuários são criados no Supabase Auth (painel ou cadastro no app). Cada um precisa de uma linha em `profiles` dizendo empresa e perfil:

```sql
insert into profiles (id, organization_id, full_name, role)
values ('<id do usuário no Auth>', '00000000-0000-0000-0000-00000000a001', 'Nome', 'gestor');
```

Perfis: `gestor` (tudo), `atendente` (balcão), `eletricista` (as próprias ordens de serviço).

## Como o app conversa com o banco

Leituras e cadastros simples são `select`/`insert` normais — o RLS filtra. Operações que mexem em várias tabelas são funções, chamadas com `supabase.rpc(...)`:

| Função | O que faz | Quem pode |
| :--- | :--- | :--- |
| `registrar_entrada(produto, qtd_compra, custo_unit_compra, fornecedor, obs)` | Entrada de compra, convertendo unidade (rolo → metro) e recalculando o custo médio | gestor |
| `ajustar_inventario(produto, contagem, motivo)` | Lança a diferença entre a contagem física e o sistema | gestor |
| `fechar_venda(venda, forma_pagamento)` | Fecha a venda e gera a receita | gestor, atendente |
| `cancelar_venda(venda, motivo)` | Devolve os itens ao estoque e cancela a receita | gestor |
| `movimentar_material_os(os, produto, qtd, devolucao)` | Retirada ou devolução de material de uma OS | gestor, eletricista da OS |
| `fechar_os(os, mao_de_obra)` | Calcula material consumido e gera a receita a receber | gestor, eletricista da OS |
| `cancelar_os(os)` | Cancela OS sem material pendente | gestor |
| `anonimizar_cliente(cliente)` | Apaga dados pessoais (LGPD), mantém o histórico | gestor |
| `registrar_venda(itens, pagamento)` | Cria, lança itens e fecha a venda numa transação | gestor, atendente |
| `registrar_entradas(itens, fornecedor, obs)` | Recebe vários itens de uma nota numa transação | gestor |
| `receber_nota(itens, fornecedor, obs, vencimento)` | Recebimento + conta a pagar ao fornecedor | gestor |
| `fluxo_caixa(início, fim)` | Entradas, saídas e vencimentos por dia | gestor |
| `dre(início, fim)` | Demonstração do Resultado por competência | gestor |
| `curva_abc(início, fim)` | Produtos por receita, classes A/B/C | gestor |
| `buscar_clientes(termo)` | Busca de cliente só pelo nome (LGPD) | gestor, atendente |

Exemplo de venda de balcão (é o que a tela faz):

```js
await supabase.rpc('registrar_venda', {
  p_itens: [{ product_id: caboId, quantity: 10 }],   // preço vem do cadastro
  p_pagamento: 'pix',
})
```

Views prontas para o painel: `v_reposicao` (lista de compra), `v_resultado_por_frente` (margem balcão × serviço), `clients_basic` (busca de cliente sem dados pessoais).

## Rodar o app (pasta `web/`)

Next.js 16 + TypeScript + Tailwind, autenticação pelo Supabase Auth.

```bash
cd web
cp .env.example .env.local     # preencher URL e chave publicável (e a secret key, para a tela Equipe)
npm install
npm run dev                    # http://localhost:3000
```

Telas, por perfil:

| Tela | Gestor | Atendente | Eletricista |
| :--- | :---: | :---: | :---: |
| Início (vendas do dia, o que repor) | ✅ | ✅ | — |
| Nova venda (balcão) | ✅ | ✅ | — |
| Vendas (lista, detalhe, cancelar) | ✅ | lista e detalhe | — |
| Produtos (lista, saldo, histórico) | ✅ | ✅ | ✅ |
| Cadastro, entrada, ajuste e perda | ✅ | — | — |
| Recebimento de mercadoria | ✅ | — | — |
| Ordens de serviço | todas | — | só as dele |
| Reposição | ✅ | ✅ | — |
| Equipe (criar acesso, desativar, trocar senha) | ✅ | — | — |
| Importar produtos por planilha | ✅ | — | — |
| Minha conta (trocar a própria senha) | ✅ | ✅ | ✅ |
| Financeiro (contas, fluxo de caixa, DRE) | ✅ | — | — |
| Relatórios (curva ABC) | ✅ | — | — |

Publicação na Vercel: importar o repositório, *Root Directory* = `web`, e as duas variáveis do `.env.example`.

### Se der "permission denied for table"

Alguns projetos novos do Supabase não liberam tabelas novas para a API automaticamente. No SQL Editor:

```sql
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
```

O RLS continua filtrando tudo; isso só deixa a API enxergar as tabelas.

## Rodar os testes

Precisa de um PostgreSQL 15+ e um usuário que possa criar banco e papéis:

```bash
PGHOST=localhost PGUSER=postgres ./tests/rodar_testes.sh
```

O script recria o banco `montesc_teste`, aplica tudo e loga como cada perfil para testar o RLS de verdade. Termina com `TODOS OS TESTES PASSARAM` ou para no primeiro `FALHOU`.
