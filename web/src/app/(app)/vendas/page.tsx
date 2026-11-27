import type { Metadata } from "next";
import Link from "next/link";
import { ErroCarga, Selo, Titulo, Vazio } from "@/components/ui";
import { exigirPerfil } from "@/lib/auth";
import { dataHora, dinheiro, PAGAMENTOS, STATUS } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { Venda } from "@/lib/types";

export const metadata: Metadata = { title: "Vendas" };

type VendaLista = Venda & { sale_items: { count: number }[] };

export default async function Vendas({ searchParams }: PageProps<"/vendas">) {
  await exigirPerfil("gestor", "atendente");
  const { status } = await searchParams;
  const filtro = typeof status === "string" && status in STATUS ? status : "";

  const supabase = await createClient();
  let consulta = supabase
    .from("sales")
    .select("*, sale_items(count)")
    .neq("status", "aberta")
    .order("created_at", { ascending: false })
    .limit(100);
  if (filtro) consulta = consulta.eq("status", filtro);
  const { data, error } = await consulta;
  const vendas = (data ?? []) as VendaLista[];

  return (
    <>
      <Titulo sub="Últimas 100 vendas de balcão." acoes={<Link href="/vendas/nova" className="botao-primario">Nova venda</Link>}>
        Vendas
      </Titulo>

      <div className="mb-4 flex gap-2 text-sm">
        {[["", "Todas"], ["fechada", "Fechadas"], ["cancelada", "Canceladas"]].map(([v, r]) => (
          <Link
            key={v}
            href={v ? `/vendas?status=${v}` : "/vendas"}
            className={`rounded-full px-3 py-1 ${filtro === v ? "bg-stone-800 text-white" : "bg-white text-stone-700 ring-1 ring-stone-200"}`}
          >
            {r}
          </Link>
        ))}
      </div>

      {error && <ErroCarga mensagem={error.message} />}
      {!error && vendas.length === 0 && <Vazio>Nenhuma venda ainda.</Vazio>}

      {vendas.length > 0 && (
        <div className="cartao overflow-x-auto p-0 sm:p-0">
          <table className="tabela">
            <thead>
              <tr>
                <th>Data</th>
                <th>Itens</th>
                <th>Pagamento</th>
                <th className="text-right">Total</th>
                <th>Situação</th>
              </tr>
            </thead>
            <tbody>
              {vendas.map((v) => (
                <tr key={v.id}>
                  <td className="whitespace-nowrap">
                    <Link href={`/vendas/${v.id}`} className="hover:text-marca">{dataHora(v.closed_at ?? v.created_at)}</Link>
                  </td>
                  <td>{v.sale_items?.[0]?.count ?? 0}</td>
                  <td>{v.payment_method ? PAGAMENTOS[v.payment_method] : "—"}</td>
                  <td className={`text-right font-medium ${v.status === "cancelada" ? "text-stone-400 line-through" : ""}`}>
                    {dinheiro(v.total)}
                  </td>
                  <td><Selo status={v.status}>{STATUS[v.status]}</Selo></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
