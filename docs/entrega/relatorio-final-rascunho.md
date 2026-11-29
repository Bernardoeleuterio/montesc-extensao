# Relatório Final de Atividade de Extensão — RASCUNHO

> **Como usar este rascunho.** As partes técnicas descrevem o que existe no repositório e podem ser conferidas. Os trechos marcados **[PREENCHER]** só você sabe — período, horas, como foi o treinamento, o que a empresa achou. As seções de reflexão (6 e 7) estão só com perguntas-guia: elas precisam ser escritas por você, com as suas palavras. Antes de entregar, confira se a faculdade tem modelo próprio de relatório e regra sobre uso de IA.

---

## Identificação

| | |
| :--- | :--- |
| Estudante | Bernardo de Moraes Eleuterio |
| Curso / instituição | **[PREENCHER]** |
| Professor(a) orientador(a) | **[PREENCHER]** |
| Entidade beneficiada | Eletro Comercial Montesc — Itajaí/SC |
| Carga horária | 240 horas (registro em `controle-de-horas.xlsx`) |
| Período | **[PREENCHER]** a **[PREENCHER]** |
| Repositório | https://github.com/Bernardoeleuterio/montesc-extensao |

---

## 1. Introdução e justificativa

A Eletro Comercial Montesc atua em duas frentes: o comércio de material elétrico no balcão e a execução de serviços de instalação elétrica, nos quais utiliza material do próprio estoque. O controle de estoque e de caixa era feito em caderno e planilha, sem um registro único das entradas e saídas.

Desse cenário decorriam quatro problemas, levantados na etapa de requisitos: o saldo de estoque só era conhecido pela contagem física; a reposição dependia da memória, gerando compra duplicada de alguns itens e falta de outros; o material retirado para as obras não ficava vinculado ao serviço, impedindo saber o custo de cada instalação; e as receitas do balcão e dos serviços se misturavam, sem permitir saber qual das frentes sustentava a empresa.

## 2. Objetivos

**Geral:** desenvolver e implantar na empresa um sistema web de controle de estoque, vendas, ordens de serviço e gestão financeira.

**Específicos:**
- manter um registro único e imutável de toda movimentação de estoque;
- vincular o material retirado a cada ordem de serviço;
- gerar automaticamente as receitas de vendas e serviços;
- separar o resultado do balcão e dos serviços;
- capacitar a equipe da empresa para o uso do sistema.

## 3. Metodologia

O trabalho foi dividido em cinco etapas, com o núcleo de banco de dados priorizado sobre as funcionalidades opcionais:

| Etapa | Conteúdo | Horas previstas |
| :--- | :--- | :---: |
| 1. Entender a operação | Levantamento de requisitos, regras de negócio, LGPD | 30 |
| 2. Construir o banco | Modelagem, schema, triggers, RLS, testes | 60 |
| 3. Estoque e vendas em uso | Telas de produtos, venda de balcão, recebimento, ordens de serviço | 75 |
| 4. Financeiro e incrementos | Contas, fluxo de caixa, DRE, curva ABC, código de barras | 45 |
| 5. Implantar e capacitar | Publicação, importação do catálogo, treinamento, acompanhamento | 30 |

**Levantamento de requisitos.** **[PREENCHER — descrever como foi feito. Na Etapa 1 o levantamento foi feito sem entrevistas formais, a partir do conhecimento da operação da empresa e de premissas validadas depois. Descreva com o que, de fato, foi validado com a empresa.]**

**Tecnologias.** PostgreSQL (Supabase) para o banco, com as regras de negócio implementadas em funções e triggers PL/pgSQL e isolamento de dados por Row Level Security; Next.js e TypeScript para a interface; Tailwind CSS; versionamento no GitHub; publicação na Vercel. Todas em plano gratuito, sem custo mensal para a empresa.

**Uso de inteligência artificial.** **[PREENCHER — descrever com honestidade. Sugestão de ponto de partida, a ajustar ao que de fato aconteceu: "O desenvolvimento contou com o apoio de um assistente de IA (Claude, da Anthropic) na redação do código, das migrações de banco e da documentação. As decisões de escopo, a validação junto à empresa, a revisão, os testes, a implantação e o treinamento foram conduzidos por mim."]**

## 4. Desenvolvimento

### 4.1 Requisitos (Etapa 1)
24 requisitos funcionais classificados em núcleo e incremento, 10 regras de negócio, requisitos não funcionais e decisões de LGPD (coleta mínima, acesso restrito por perfil, anonimização a pedido). Emissão de nota fiscal ficou fora do escopo. O principal achado foi a necessidade de **ordens de serviço** no modelo, ausente na proposta inicial.

### 4.2 Banco de dados (Etapa 2)
Decisões centrais:
- **O saldo é consequência, não dado:** só muda por movimentação; edição direta é bloqueada por trigger.
- **Histórico imutável:** movimentações não se alteram nem se apagam; erros se corrigem por estorno.
- **Custo médio ponderado** recalculado a cada entrada; preço e custo congelados em cada venda.
- **Ordem de serviço sem tabela própria de itens:** o material consumido é a soma das movimentações vinculadas à OS.
- **Isolamento por empresa e perfil** (gestor, atendente, eletricista) via Row Level Security.
- **Auditoria** de alterações retroativas, sem guardar dados pessoais de clientes.

A camada de banco é coberta por **101 testes automatizados** (`tests/test_regras.sql`), que simulam o login de cada perfil e de uma segunda empresa.

### 4.3 Telas (Etapas 3 e 4)
Venda de balcão com busca por nome, SKU ou leitor de código de barras; recebimento de notas com conversão de unidade (rolo → metro) e geração de conta a pagar; ordens de serviço para uso no celular; contas a pagar e a receber; fluxo de caixa; DRE por competência com margem separada entre balcão e serviços; curva ABC; gestão da equipe; importação do catálogo por planilha.

### 4.4 Implantação (Etapa 5)
**[PREENCHER — data da publicação, quantos produtos foram importados, quantos usuários criados, como foi a contagem de estoque inicial, problemas encontrados no primeiro uso e como foram resolvidos.]**

## 5. Ação de extensão: capacitação

**[PREENCHER — data, duração, número de participantes por perfil (lista de presença em anexo), o que funcionou e o que precisou ser explicado de novo. Usar as respostas da avaliação rápida do roteiro de treinamento.]**

## 6. Resultados e impacto na comunidade

*(Escrever você. Perguntas-guia:)*
- O que mudou na rotina da empresa na primeira semana de uso?
- A empresa passou a saber algo que não sabia antes (ex.: a margem do balcão × serviços)?
- O que a equipe disse sobre o sistema?
- O que ainda não está sendo usado, e por quê?

## 7. Dificuldades e aprendizados

*(Escrever você. Perguntas-guia:)*
- O que foi mais difícil: técnico, prazo, relação com a empresa?
- O que você faria diferente se começasse de novo?
- O que aprendeu de banco de dados, de desenvolvimento e de trabalhar com uma empresa real?
- Como avalia o uso de IA no projeto: onde ajudou, onde precisou corrigir?

## 8. Conclusão

**[PREENCHER — 1 parágrafo: os objetivos foram atingidos? o que fica para a empresa?]**

## Referências

- POSTGRESQL GLOBAL DEVELOPMENT GROUP. *PostgreSQL Documentation*. Disponível em: https://www.postgresql.org/docs/.
- SUPABASE. *Supabase Documentation — Row Level Security*. Disponível em: https://supabase.com/docs/guides/database/postgres/row-level-security.
- VERCEL. *Next.js Documentation*. Disponível em: https://nextjs.org/docs.
- BRASIL. Lei nº 13.709, de 14 de agosto de 2018 — Lei Geral de Proteção de Dados Pessoais (LGPD).

**[PREENCHER — completar com o acesso (data) e com o que mais tiver consultado.]**

## Anexos

1. Declaração da entidade beneficiada (`declaracao-montesc.md`, assinada)
2. Lista de presença do treinamento (`treinamento.md`, assinada)
3. Manual do usuário (`manual-do-usuario.md`)
4. Controle de horas (`controle-de-horas.xlsx`)
5. Modelo de dados (`docs/modelo.dbml`) e repositório no GitHub
