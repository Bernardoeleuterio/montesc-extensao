import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Selo, Titulo, Voltar } from "@/components/ui";
import { exigirPerfil } from "@/lib/auth";
import { dataHora, dinheiro, PAGAMENTOS, quantidade, STATUS } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { ItemVenda, Venda } from "@/lib/types";
import { cancelarVenda } from "../actions";

export const metadata: Metadata = { title: "Venda" };

export default async function VendaDetalhe({ params }: PageProps<"/vendas/[id]">) {
  const { id } = await params;
  const usuario = await exigirPerfil("gestor", "atendente");
  const supabase = await createClient();

  const [{ data: venda }, { data: itens }] = await Promise.all([
    supabase.from("sales").select("*").eq("id", id).maybeSingle(),
    supabase.from("sale_items").select("id, quantity, unit_price, subtotal, products(name, sku, unit_of_sale)").eq("sale_id", id),
  ]);
  if (!venda) notFound();
  const v = venda as Venda;
  const lista = (itens ?? []) as unknown as ItemVenda[];

  return (
    <>
      <Voltar href="/vendas">Vendas</Voltar>
      <Titulo sub={`${dataHora(v.closed_at ?? v.created_at)} · ${v.payment_method ? PAGAMENTOS[v.payment_method] : "sem pagamento"}`}
        acoes={<Selo status={v.status}>{STATUS[v.status]}</Selo>}>
        Venda {dinheiro(v.total)}
      </Titulo>

      {v.status === "cancelada" && (
        <p className="mb-4 rounded-lg bg-stone-100 px-3 py-2 text-sm text-stone-700">
          Cancelada em {dataHora(v.canceled_at)}: {v.cancel_reason}
        </p>
      )}

      <div className="cartao mb-6 overflow-x-auto">
        <table className="tabela">
          <thead>
            <tr>
              <th>Produto</th>
              <th className="text-right">Qtd.</th>
              <th className="text-right">Preço</th>
              <th className="text-right">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {lista.map((i) => (
              <tr key={i.id}>
                <td>
                  {i.products?.name}
                  <div className="text-xs text-stone-500">{i.products?.sku}</div>
                </td>
                <td className="text-right whitespace-nowrap">{quantidade(i.quantity, i.products?.unit_of_sale)}</td>
                <td className="text-right">{dinheiro(i.unit_price)}</td>
                <td className="text-right font-medium">{dinheiro(i.subtotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {usuario.perfil === "gestor" && v.status === "fechada" && (
        <FormAcao acao={cancelarVenda.bind(null, v.id)} className="cartao max-w-lg space-y-3">
          <h2 className="font-semibold">Cancelar venda</h2>
          <p className="text-sm text-stone-600">Os itens voltam ao estoque e a receita é estornada. Fica registrado na auditoria.</p>
          <input name="motivo" required placeholder="Motivo do cancelamento" className="campo" />
          <BotaoEnviar variante="perigo">Cancelar venda</BotaoEnviar>
        </FormAcao>
      )}
    </>
  );
}
