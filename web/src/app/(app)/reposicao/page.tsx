import type { Metadata } from "next";
import Link from "next/link";
import { ErroCarga, Titulo, Vazio } from "@/components/ui";
import { exigirPerfil } from "@/lib/auth";
import { quantidade } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { ItemReposicao } from "@/lib/types";

export const metadata: Metadata = { title: "Reposição" };

export default async function Reposicao() {
  const usuario = await exigirPerfil("gestor", "atendente");
  const supabase = await createClient();
  const { data, error } = await supabase.from("v_reposicao").select("*").order("falta", { ascending: false });
  const itens = (data ?? []) as ItemReposicao[];

  return (
    <>
      <Titulo
        sub="Produtos com saldo no estoque mínimo ou abaixo dele. Sai daqui sozinho quando o recebimento é lançado."
        acoes={usuario.perfil === "gestor" && <Link href="/recebimento" className="botao-primario">Receber mercadoria</Link>}
      >
        Lista de reposição
      </Titulo>

      {error && <ErroCarga mensagem={error.message} />}
      {!error && itens.length === 0 && <Vazio>Nada para repor. Todos os produtos estão acima do mínimo.</Vazio>}

      {itens.length > 0 && (
        <div className="cartao overflow-x-auto p-0 sm:p-0">
          <table className="tabela">
            <thead>
              <tr>
                <th>Produto</th>
                <th className="hidden sm:table-cell">Categoria</th>
                <th className="text-right">Saldo</th>
                <th className="text-right">Mínimo</th>
                <th className="text-right">Falta</th>
              </tr>
            </thead>
            <tbody>
              {itens.map((i) => (
                <tr key={i.id}>
                  <td>
                    <Link href={`/produtos/${i.id}`} className="font-medium hover:text-marca">{i.name}</Link>
                    <div className="text-xs text-stone-500">{i.sku}</div>
                  </td>
                  <td className="hidden text-stone-600 sm:table-cell">{i.categoria ?? "—"}</td>
                  <td className={`text-right whitespace-nowrap ${Number(i.current_stock) <= 0 ? "text-red-700" : "text-amber-700"}`}>
                    {quantidade(i.current_stock, i.unit_of_sale)}
                  </td>
                  <td className="text-right whitespace-nowrap">{quantidade(i.min_stock, i.unit_of_sale)}</td>
                  <td className="text-right whitespace-nowrap font-semibold">{quantidade(i.falta, i.unit_of_sale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
