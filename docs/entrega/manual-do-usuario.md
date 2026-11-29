# Manual do usuário — Sistema Montesc

Sistema de estoque, vendas, ordens de serviço e financeiro da Eletro Comercial Montesc.
Funciona no navegador do computador e do celular — não precisa instalar nada.

Cada pessoa vê só o que o seu perfil permite:

| Perfil | Para quem | O que usa |
| :--- | :--- | :--- |
| **Atendente** | Quem atende no balcão | Vendas, consulta de produtos, lista de reposição |
| **Eletricista** | Quem faz as instalações | As próprias ordens de serviço, consulta de produtos |
| **Gestor** | O dono / quem administra | Tudo, inclusive cadastros, financeiro e equipe |

---

## 1. Para todos

### Entrar
Abra o endereço do sistema, digite e-mail e senha e clique em **Entrar**.
O acesso é criado pelo gestor, na tela **Equipe**. Não existe "criar conta".

### Trocar a senha
No primeiro acesso, troque a senha provisória: clique no seu **nome** (no celular, **Minha conta**), no alto da tela → **Trocar senha**.

### Esqueci a senha
Peça ao gestor. Ele troca na tela **Equipe** → **Trocar senha**.

### Sair
Clique em **Sair**, no alto da tela. Em computador compartilhado, saia sempre.

### Consultar um produto
**Produtos** → busque pelo nome ou pelo código (SKU). A lista mostra o saldo e o preço.
Produtos com aviso **Repor** estão no estoque mínimo; **Sem estoque** acabaram.
Clique no produto para ver o histórico de tudo que entrou e saiu.

---

## 2. Atendente

### Fazer uma venda
1. **Nova venda**
2. No campo de busca, digite parte do nome (`cabo 2,5`, `disjuntor 16`) ou o SKU. Com **leitor de código de barras**, é só passar o produto.
3. **Enter** adiciona o primeiro resultado. Ou clique no produto da lista.
4. Ajuste a **quantidade** no carrinho. Cabo e fio aceitam fração (`12,5` metros).
5. Escolha o **pagamento**: Pix, Dinheiro, Débito ou Crédito.
6. **Finalizar venda.**

O estoque baixa na hora e a venda entra no caixa do dia.

> Se aparecer **"Estoque insuficiente de…"**, o sistema tem menos do que você tentou vender. Nada foi gravado: corrija a quantidade e finalize de novo. Se o produto está na prateleira mas o sistema diz que não tem, avise o gestor — o estoque precisa de ajuste.

### Errei a venda
Venda finalizada não se edita. Avise o gestor: ele cancela, e os itens voltam ao estoque.

### Ver as vendas
**Vendas** mostra as últimas vendas. Clique numa para ver os itens.

### Lista de reposição
**Reposição** mostra o que está acabando e quanto falta para o mínimo. Use para avisar o gestor do que comprar.

---

## 3. Eletricista

Pensado para o celular, na obra.

### Minhas ordens de serviço
Ao entrar, aparecem as OS abertas atribuídas a você. Clique numa para abrir.
Na tela da OS ficam o cliente, o endereço (com o telefone clicável) e o serviço a fazer.

### Retirar material
Antes de sair para a obra:
1. Abra a OS → **Retirar material**
2. Escolha o produto, digite a quantidade → **Registrar retirada**
3. Repita para cada material

### Devolver sobra
Voltou com material? Abra a OS → **Devolver sobra** → produto e quantidade.
Só dá para devolver até o que saiu para aquela OS.

### Fechar a OS
Ao terminar o serviço:
1. **Devolva as sobras primeiro**
2. **Fechar OS** → informe o valor da **mão de obra** → **Fechar OS**

O sistema calcula sozinho o material usado e lança o valor total (mão de obra + material) para o financeiro receber do cliente. OS fechada não aceita mais retirada.

---

## 4. Gestor

O gestor usa tudo que os outros perfis usam, mais o que vem abaixo.

### Produtos
- **Novo produto:** SKU, nome, categoria, como vende (metro, unidade…), como compra (rolo, caixa…) e o **fator** (rolo de 100 m = 100), preço, estoque mínimo e código de barras.
- O produto nasce com **saldo zero**. Estoque entra por recebimento ou ajuste.
- Para tirar um produto das vendas, desmarque **Produto ativo**. Não se apaga produto: o histórico depende dele.
- **Importar planilha:** para cadastrar muitos de uma vez (usado na implantação). Baixe o modelo, preencha e importe. Se uma linha tiver erro, nada é gravado e a mensagem diz qual linha corrigir.

### Entrada, ajuste e perda (na página do produto)
- **Entrada:** compra de um produto só. Quantidade na unidade de compra (rolos, caixas) — o sistema converte.
- **Ajuste de inventário:** digite o que **contou na prateleira**. O sistema lança a diferença e registra o motivo.
- **Perda:** material quebrado, extraviado ou com defeito. Entra como perda no resultado do mês.

### Recebimento de mercadoria
Para lançar uma nota inteira:
1. **Recebimento** → fornecedor e número da nota
2. Uma linha por produto: quantidade e custo **na unidade de compra**. Embaixo aparece quanto entra no estoque ("200 m a R$ 2,30 por metro")
3. Marque **Lançar conta a pagar ao fornecedor** e o vencimento, se a nota for paga depois
4. **Registrar recebimento**

O custo médio de cada produto é recalculado sozinho.

### Ordens de serviço
**Ordens de serviço → Nova OS:** cliente (já cadastrado ou novo), endereço da obra, o que será feito e o eletricista responsável.
Você vê todas as OS e pode cancelar uma aberta — desde que todo o material já tenha voltado.

### Cancelar venda
**Vendas** → abra a venda → **Cancelar venda** → motivo. Os itens voltam ao estoque e a receita é estornada. Fica registrado.

### Financeiro
- **Contas:** o que há a pagar e a receber. Vendas do balcão entram pagas; serviços entram "a receber". Use **Pagar / Recebido** para dar baixa. **+ Novo lançamento** para despesas como aluguel, energia, salários e impostos.
- **Fluxo de caixa:** quanto entrou e saiu em cada dia do mês, e o que vai vencer.
- **DRE:** o resultado do mês — receita, custo do material, despesas e lucro. Mostra separado quanto o **balcão** e os **serviços** deixam de margem.

> Duas regras do DRE: **compra de mercadoria** não é despesa (vira estoque e só vira custo quando o material sai); **impostos** são descontados da receita.

### Relatórios
**Curva ABC:** os produtos que mais trazem receita no mês. Classe **A** nunca pode faltar; **B** acompanhar; **C** comprar sob demanda.

### Equipe
- **Adicionar pessoa:** nome, e-mail (é o login), perfil e uma senha provisória. Passe a senha para a pessoa e peça para trocar no primeiro acesso.
- **Desativar:** quem saiu da empresa perde o acesso na hora. O histórico do que ela fez continua.
- **Trocar senha:** para quem esqueceu.

---

## 5. Mensagens que podem aparecer

| Mensagem | O que significa | O que fazer |
| :--- | :--- | :--- |
| Estoque insuficiente de "…" | Saída maior que o saldo | Corrigir a quantidade, ou o gestor ajustar o estoque |
| Sem permissão para esta operação | Seu perfil não faz isso | Pedir ao gestor |
| A OS está fechada; não aceita retirada | A OS já foi encerrada | Abrir outra OS se o serviço continuar |
| Só saíram X deste produto para a OS | Devolução maior do que a retirada | Conferir a quantidade |
| Saldo e custo médio só mudam por movimentação | Tentativa de editar o saldo à mão | Usar ajuste de inventário |
| Já existe um registro com esses dados | SKU ou código de barras repetido | Usar outro código |

---

## 6. Privacidade dos clientes (LGPD)

O sistema guarda só nome, telefone e endereço da obra. Atendentes não veem os dados dos clientes; eletricistas veem só os clientes das próprias OS.
Se um cliente pedir para apagar os dados dele, o gestor solicita a anonimização: nome, telefone e endereço são apagados e as vendas continuam no histórico sem identificar a pessoa.
