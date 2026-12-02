import Link from "next/link";
import { redirect } from "next/navigation";
import { Titulo } from "@/components/ui";
import { getUsuario } from "@/lib/auth";
import { VENDAS_ATIVAS } from "@/lib/modulos";
import { dinheiro, inicioDeHoje, quantidade } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { ItemReposicao } from "@/lib/types";

export default async function Inicio() {
  const usuario = await getUsuario();
  if (usuario.perfil === "eletricista") redirect("/os");

  const supabase = await createClient();
  const [vendasHoje, reposicao, osAbertas] = await Promise.all([
    VENDAS_ATIVAS
      ? supabase.from("sales").select("total").eq("status", "fechada").gte("closed_at", inicioDeHoje())
      : Promise.resolve({ data: [] as { total: number }[] }),
    supabase.from("v_reposicao").select("*").order("falta", { ascending: false }),
    usuario.perfil === "gestor"
      ? supabase.from("service_orders").select("id", { count: "exact", head: true }).eq("status", "aberta")
      : Promise.resolve({ count: null }),
  ]);

  const vendas = vendasHoje.data ?? [];
  const totalHoje = vendas.reduce((s, v) => s + Number(v.total), 0);
  const repor = (reposicao.data ?? []) as ItemReposicao[];

  return (
    <>
      <Titulo sub={`Olá, ${usuario.nome.split(" ")[0]}.`}>Início</Titulo>

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        {VENDAS_ATIVAS && (
          <div className="cartao">
            <p className="text-sm text-stone-600">Vendido hoje no balcão</p>
            <p className="mt-1 text-2xl font-bold">{dinheiro(totalHoje)}</p>
            <p className="text-xs text-stone-500">{vendas.length} venda(s)</p>
          </div>
        )}
        <div className="cartao">
          <p className="text-sm text-stone-600">Produtos para repor</p>
          <p className={`mt-1 text-2xl font-bold ${repor.length ? "text-amber-700" : ""}`}>{repor.length}</p>
          <Link href="/reposicao" className="text-xs text-marca hover:underline">ver lista</Link>
        </div>
        {osAbertas.count !== null && (
          <div className="cartao">
            <p className="text-sm text-stone-600">Ordens de serviço abertas</p>
            <p className="mt-1 text-2xl font-bold">{osAbertas.count}</p>
            <Link href="/os" className="text-xs text-marca hover:underline">ver ordens</Link>
          </div>
        )}
      </div>

      <div className="mb-6 flex flex-wrap gap-2">
        {VENDAS_ATIVAS && <Link href="/vendas/nova" className="botao-primario">Nova venda</Link>}
        {usuario.perfil === "gestor" && (
          <>
            <Link href="/os/nova" className={VENDAS_ATIVAS ? "botao-secundario" : "botao-primario"}>Nova ordem de serviço</Link>
            <Link href="/recebimento" className="botao-secundario">Receber mercadoria</Link>
          </>
        )}
        {!VENDAS_ATIVAS && usuario.perfil !== "gestor" && (
          <Link href="/produtos" className="botao-primario">Consultar produtos</Link>
        )}
      </div>

      {repor.length > 0 && (
        <section className="cartao">
          <h2 className="mb-3 font-semibold">Acabando</h2>
          <ul className="divide-y divide-stone-100">
            {repor.slice(0, 5).map((p) => (
              <li key={p.id} className="flex items-center justify-between py-2 text-sm">
                <Link href={`/produtos/${p.id}`} className="hover:text-marca">{p.name}</Link>
                <span className="text-amber-700">
                  {quantidade(p.current_stock, p.unit_of_sale)} (mín. {quantidade(p.min_stock)})
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
