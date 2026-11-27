import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { SeloEstoque, Titulo, Vazio, Voltar } from "@/components/ui";
import { getUsuario } from "@/lib/auth";
import { dataHora, dinheiro, MOVIMENTOS, quantidade, UNIDADES } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { Categoria, Fornecedor, Movimento, Produto } from "@/lib/types";
import { ajustarInventario, editarProduto, registrarEntrada, registrarPerda } from "../actions";
import { CamposProduto } from "../campos-produto";

export const metadata: Metadata = { title: "Produto" };

export default async function ProdutoDetalhe({ params }: PageProps<"/produtos/[id]">) {
  const { id } = await params;
  const usuario = await getUsuario();
  const gestor = usuario.perfil === "gestor";
  const supabase = await createClient();

  const [{ data: produto }, { data: movimentos }, { data: categorias }, { data: fornecedores }] = await Promise.all([
    supabase.from("products").select("*, categories(name)").eq("id", id).maybeSingle(),
    supabase
      .from("stock_movements")
      .select("*, suppliers(name)")
      .eq("product_id", id)
      .order("id", { ascending: false })
      .limit(50),
    gestor ? supabase.from("categories").select("id, name").order("name") : Promise.resolve({ data: [] }),
    gestor ? supabase.from("suppliers").select("id, name").order("name") : Promise.resolve({ data: [] }),
  ]);

  if (!produto) notFound();
  const p = produto as Produto;
  const movs = (movimentos ?? []) as Movimento[];
  const conversao =
    p.unit_of_purchase !== p.unit_of_sale || Number(p.conversion_factor) !== 1
      ? `1 ${UNIDADES[p.unit_of_purchase] ?? p.unit_of_purchase} = ${quantidade(p.conversion_factor, p.unit_of_sale)}`
      : null;

  return (
    <>
      <Voltar href="/produtos">Produtos</Voltar>
      <Titulo sub={`${p.sku} · ${p.categories?.name ?? "sem categoria"}${p.active ? "" : " · INATIVO"}`}>{p.name}</Titulo>

      <div className="mb-6 grid gap-3 sm:grid-cols-4">
        <div className="cartao">
          <p className="text-sm text-stone-600">Saldo</p>
          <p className="mt-1 text-2xl font-bold">{quantidade(p.current_stock, p.unit_of_sale)}</p>
          <SeloEstoque saldo={p.current_stock} minimo={p.min_stock} />
        </div>
        <div className="cartao">
          <p className="text-sm text-stone-600">Preço de venda</p>
          <p className="mt-1 text-2xl font-bold">{dinheiro(p.sale_price)}</p>
          <p className="text-xs text-stone-500">por {UNIDADES[p.unit_of_sale] ?? p.unit_of_sale}</p>
        </div>
        <div className="cartao">
          <p className="text-sm text-stone-600">Estoque mínimo</p>
          <p className="mt-1 text-2xl font-bold">{quantidade(p.min_stock, p.unit_of_sale)}</p>
        </div>
        {gestor && (
          <div className="cartao">
            <p className="text-sm text-stone-600">Custo médio</p>
            <p className="mt-1 text-2xl font-bold">{dinheiro(p.average_cost)}</p>
            {conversao && <p className="text-xs text-stone-500">{conversao}</p>}
          </div>
        )}
      </div>

      {gestor && (
        <div className="mb-6 grid gap-4 lg:grid-cols-3">
          <FormAcao acao={registrarEntrada.bind(null, p.id)} className="cartao space-y-3" limparAoConcluir>
            <h2 className="font-semibold">Entrada</h2>
            <p className="text-xs text-stone-500">
              Em {UNIDADES[p.unit_of_purchase] ?? p.unit_of_purchase}. {conversao ?? ""}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="rotulo" htmlFor="qtd_compra">Quantidade</label>
                <input id="qtd_compra" name="qtd_compra" type="number" step="0.001" min="0.001" required className="campo" />
              </div>
              <div>
                <label className="rotulo" htmlFor="custo_unit_compra">Custo unit. (R$)</label>
                <input id="custo_unit_compra" name="custo_unit_compra" type="number" step="0.01" min="0" required className="campo" />
              </div>
            </div>
            <select name="supplier_id" className="campo" defaultValue="">
              <option value="">Fornecedor (opcional)</option>
              {((fornecedores ?? []) as Fornecedor[]).map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
            <input name="obs" placeholder="Nº da nota (opcional)" className="campo" />
            <BotaoEnviar>Registrar entrada</BotaoEnviar>
          </FormAcao>

          <FormAcao acao={ajustarInventario.bind(null, p.id)} className="cartao space-y-3" limparAoConcluir>
            <h2 className="font-semibold">Ajuste de inventário</h2>
            <p className="text-xs text-stone-500">Informe o que foi contado na prateleira. O sistema lança a diferença.</p>
            <div>
              <label className="rotulo" htmlFor="contagem">Contagem física ({p.unit_of_sale})</label>
              <input id="contagem" name="contagem" type="number" step="0.001" min="0" required className="campo" />
            </div>
            <input name="motivo" required placeholder="Motivo (ex.: contagem mensal)" className="campo" />
            <BotaoEnviar variante="secundario">Ajustar</BotaoEnviar>
          </FormAcao>

          <FormAcao acao={registrarPerda.bind(null, p.id)} className="cartao space-y-3" limparAoConcluir>
            <h2 className="font-semibold">Perda</h2>
            <p className="text-xs text-stone-500">Material quebrado, extraviado ou com defeito.</p>
            <div>
              <label className="rotulo" htmlFor="quantidade">Quantidade ({p.unit_of_sale})</label>
              <input id="quantidade" name="quantidade" type="number" step="0.001" min="0.001" required className="campo" />
            </div>
            <input name="motivo" required placeholder="Motivo" className="campo" />
            <BotaoEnviar variante="perigo">Registrar perda</BotaoEnviar>
          </FormAcao>
        </div>
      )}

      <section className="cartao mb-6 overflow-x-auto">
        <h2 className="mb-3 font-semibold">Histórico de movimentações</h2>
        {movs.length === 0 ? (
          <Vazio>Nenhuma movimentação ainda.</Vazio>
        ) : (
          <table className="tabela">
            <thead>
              <tr>
                <th>Data</th>
                <th>Tipo</th>
                <th className="text-right">Qtd.</th>
                <th>Detalhe</th>
              </tr>
            </thead>
            <tbody>
              {movs.map((m) => (
                <tr key={m.id}>
                  <td className="whitespace-nowrap text-stone-600">{dataHora(m.created_at)}</td>
                  <td>{MOVIMENTOS[m.type]}</td>
                  <td className={`text-right whitespace-nowrap font-medium ${Number(m.quantity) < 0 ? "text-red-700" : "text-emerald-700"}`}>
                    {Number(m.quantity) > 0 ? "+" : ""}
                    {quantidade(m.quantity, p.unit_of_sale)}
                  </td>
                  <td className="text-stone-600">
                    {m.suppliers?.name ?? ""}
                    {m.sale_id && <Link className="hover:text-marca" href={`/vendas/${m.sale_id}`}>venda</Link>}
                    {m.service_order_id && <Link className="hover:text-marca" href={`/os/${m.service_order_id}`}>ordem de serviço</Link>}
                    {m.reason ? ` ${m.reason}` : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {gestor && (
        <FormAcao acao={editarProduto.bind(null, p.id)} className="cartao space-y-4">
          <h2 className="font-semibold">Editar cadastro</h2>
          <CamposProduto categorias={(categorias ?? []) as Categoria[]} produto={p} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="active" defaultChecked={p.active} /> Produto ativo (desmarque para tirar das vendas)
          </label>
          <BotaoEnviar>Salvar alterações</BotaoEnviar>
        </FormAcao>
      )}
    </>
  );
}
