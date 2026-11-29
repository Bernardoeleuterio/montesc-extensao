import type { Metadata } from "next";
import Link from "next/link";
import { ErroCarga, SeloEstoque, Titulo, Vazio } from "@/components/ui";
import { getUsuario } from "@/lib/auth";
import { dinheiro, quantidade } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { Categoria, Produto } from "@/lib/types";

export const metadata: Metadata = { title: "Produtos" };

// Remove caracteres que têm significado no filtro do PostgREST
function limparBusca(q: string) {
  return q.replace(/[,()*%\\]/g, " ").trim();
}

export default async function Produtos({ searchParams }: PageProps<"/produtos">) {
  const usuario = await getUsuario();
  const params = await searchParams;
  const q = limparBusca(String(params.q ?? ""));
  const cat = String(params.cat ?? "");
  const inativos = params.inativos === "1" && usuario.perfil === "gestor";

  const supabase = await createClient();
  let consulta = supabase
    .from("products")
    .select("*, categories(name)")
    .order("name")
    .limit(300);
  if (!inativos) consulta = consulta.eq("active", true);
  if (q) consulta = consulta.or(`name.ilike.*${q}*,sku.ilike.*${q}*`);
  if (cat) consulta = consulta.eq("category_id", cat);

  const [{ data, error }, { data: categorias }] = await Promise.all([
    consulta,
    supabase.from("categories").select("id, name").order("name"),
  ]);
  const produtos = (data ?? []) as Produto[];

  return (
    <>
      <Titulo
        sub="Saldo atualizado a cada venda, entrada e retirada."
        acoes={usuario.perfil === "gestor" && (
          <>
            <Link href="/produtos/importar" className="botao-secundario">Importar planilha</Link>
            <Link href="/produtos/novo" className="botao-primario">Novo produto</Link>
          </>
        )}
      >
        Produtos
      </Titulo>

      <form className="mb-4 flex flex-wrap gap-2" method="get">
        <input name="q" defaultValue={q} placeholder="Buscar por nome ou SKU" className="campo max-w-xs" />
        <select name="cat" defaultValue={cat} className="campo max-w-[14rem]">
          <option value="">Todas as categorias</option>
          {((categorias ?? []) as Categoria[]).map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        {usuario.perfil === "gestor" && (
          <label className="flex items-center gap-2 text-sm text-stone-700">
            <input type="checkbox" name="inativos" value="1" defaultChecked={inativos} /> mostrar inativos
          </label>
        )}
        <button className="botao-secundario">Filtrar</button>
      </form>

      {error && <ErroCarga mensagem={error.message} />}
      {!error && produtos.length === 0 && <Vazio>Nenhum produto encontrado.</Vazio>}

      {produtos.length > 0 && (
        <div className="cartao overflow-x-auto p-0 sm:p-0">
          <table className="tabela">
            <thead>
              <tr>
                <th>Produto</th>
                <th className="hidden sm:table-cell">Categoria</th>
                <th className="text-right">Saldo</th>
                <th className="text-right">Preço</th>
              </tr>
            </thead>
            <tbody>
              {produtos.map((p) => (
                <tr key={p.id} className={p.active ? "" : "opacity-50"}>
                  <td>
                    <Link href={`/produtos/${p.id}`} className="font-medium hover:text-marca">{p.name}</Link>
                    <div className="text-xs text-stone-500">
                      {p.sku} {!p.active && "· inativo"}
                    </div>
                  </td>
                  <td className="hidden text-stone-600 sm:table-cell">{p.categories?.name ?? "—"}</td>
                  <td className="text-right whitespace-nowrap">
                    {quantidade(p.current_stock, p.unit_of_sale)}
                    <div><SeloEstoque saldo={p.current_stock} minimo={p.min_stock} /></div>
                  </td>
                  <td className="text-right whitespace-nowrap">
                    {dinheiro(p.sale_price)}
                    <span className="text-xs text-stone-500">/{p.unit_of_sale}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
