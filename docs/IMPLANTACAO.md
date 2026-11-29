# Implantação na Eletro Comercial Montesc

Roteiro da Etapa 5, na ordem. Cada bloco diz quem faz.

---

## 1. Testar no seu computador (Bernardo)

Antes de publicar, rodar uma vez localmente com os usuários de teste.

```powershell
cd "$env:USERPROFILE\Desktop\Programação\Projeto de extensao\web"
Set-Content .env.local "NEXT_PUBLIC_SUPABASE_URL=https://ybtecpkrslhmmybahxiq.supabase.co`nNEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_eoWcFk5xRGk55UOZP6MV8w_3eiEVCpA"
npm install
npm run dev
```

Abrir http://localhost:3000 e entrar com cada login do `ACESSOS-TESTE.txt`. Roteiro mínimo:

- [ ] **Atendente:** fazer uma venda com 2 itens, conferir o estoque baixar
- [ ] **Gestor:** receber uma nota com conta a pagar; ver em Financeiro → Contas
- [ ] **Gestor:** abrir uma OS para o eletricista de teste
- [ ] **Eletricista:** retirar material, devolver uma sobra, fechar a OS
- [ ] **Gestor:** conferir o DRE e o fluxo de caixa do mês

O que der erro, anotar a mensagem exata.

---

## 2. Publicar na Vercel (Bernardo)

1. Entrar em vercel.com com a conta do GitHub
2. **Add New → Project** → importar `montesc-extensao`
3. **Root Directory:** `web`
4. **Environment Variables:**

   | Nome | Valor |
   | :--- | :--- |
   | `NEXT_PUBLIC_SUPABASE_URL` | `https://ybtecpkrslhmmybahxiq.supabase.co` |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_eoWcFk5xRGk55UOZP6MV8w_3eiEVCpA` |
   | `SUPABASE_SECRET_KEY` | Supabase → Project Settings → API Keys → *Secret key* |

   A secret key dá acesso total ao banco. Só na Vercel, nunca no código, nunca com `NEXT_PUBLIC_`. Ela serve só para a tela **Equipe** criar logins.

5. **Deploy.** O endereço fica algo como `montesc-extensao.vercel.app`.

A cada `git push`, a Vercel publica de novo sozinha.

---

## 3. Ajustes de segurança no Supabase (Bernardo)

No painel do projeto `montesc-extensao`:

- [ ] **Authentication → Sign In / Providers → Email:** desligar **"Allow new users to sign up"**. O acesso nasce na tela Equipe, ninguém se cadastra sozinho.
- [ ] **Authentication → URL Configuration → Site URL:** colocar o endereço da Vercel.
- [ ] **Project Settings → Integrations → GitHub:** desconectar o repositório, se estiver conectado (é o que gera o ❌ "Supabase Preview" no GitHub).

---

## 4. Trocar os dados de teste pelos reais (Bernardo + Montesc)

1. **Criar o gestor real.** Logado como gestor de teste → **Equipe** → adicionar o dono da Montesc como *Gestor*.
2. **Entrar como o gestor real** e conferir que funciona.
3. **Apagar os usuários de teste:** Supabase → Authentication → Users → apagar os três `@montesc.test`. Depois apagar o arquivo `ACESSOS-TESTE.txt`.
4. **Limpar os produtos de exemplo** — pedir para o Claude: os 19 produtos do seed e o histórico deles.
5. **Importar o catálogo real:** Produtos → **Importar planilha**. Baixar o modelo, preencher com os produtos da Montesc (pode ser exportado de onde eles controlam hoje), salvar como CSV e importar. O estoque inicial é a **contagem do dia** da implantação.
6. **Cadastrar a equipe:** Equipe → um acesso por pessoa (atendentes e eletricistas).

---

## 5. Treinamento (Bernardo, na Montesc)

Roteiro e lista de presença em `docs/entrega/treinamento.md`. Manual por perfil em `docs/entrega/manual-do-usuario.md`.

---

## 6. Encerramento (Bernardo)

- [ ] Acompanhar a primeira semana de uso e anotar o que mudou
- [ ] Declaração assinada pela Montesc (`docs/entrega/declaracao-montesc.md`)
- [ ] Relatório final (`docs/entrega/relatorio-final-rascunho.md`)
- [ ] Controle de horas (`docs/entrega/controle-de-horas.xlsx`)
