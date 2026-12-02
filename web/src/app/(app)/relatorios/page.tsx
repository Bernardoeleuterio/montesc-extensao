import type { Metadata } from "next";
import Link from "next/link";
import { ErroCarga, Titulo, Vazio } from "@/components/ui";
import { mensagemErro } from "@/lib/acoes";
import { exigirPerfil } from "@/lib/auth";
import { dinheiro, mes, quantidade } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { ItemAbc } from "@/lib/types";
import { SeletorMes } from "../financeiro/abas";

export const metadata: Metadata = { title: "Relatórios" };

// Uma série só (receita por produto): uma cor, sem legenda.
const COR = "#257de0";

const CLASSES = {
  A: "Até 80% da receita: nunca pode faltar",
  B: "Os próximos 15%: acompanhar",
  C: "O resto: comprar sob demanda",
};

export default async function Relatorios({ searchParams }: PageProps<"/relatorios">) {
  await exigirPerfil("gestor");
  const periodo = mes((await searchParams).mes);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("curva_abc", { p_inicio: periodo.inicio, p_fim: periodo.fim });
  const itens = (data ?? []) as ItemAbc[];
  const maior = Math.max(1, ...itens.map((i) => Number(i.receita)));
  const total = itens.reduce((s, i) => s + Number(i.receita), 0);
  const porClasse = (c: ItemAbc["classe"]) => itens.filter((i) => i.classe === c);

  return (
    <>
      <Titulo sub="Curva ABC: os produtos que mais trazem receita no material aplicado nas ordens de serviço.">Relatórios</Titulo>
      <SeletorMes base="/relatorios" {...periodo} />

      {error && <ErroCarga mensagem={mensagemErro(error)} />}
      {!error && itens.length === 0 && <Vazio>Nenhum material saiu neste mês.</Vazio>}

      {itens.length > 0 && (
        <>
          <div className="mb-6 grid gap-3 sm:grid-cols-3">
            {(["A", "B", "C"] as const).map((c) => {
              const grupo = porClasse(c);
              const receita = grupo.reduce((s, i) => s + Number(i.receita), 0);
              return (
                <div key={c} className="cartao">
                  <p className="text-sm text-stone-600">Classe {c} · {grupo.length} produto(s)</p>
                  <p className="mt-1 text-xl font-bold">{dinheiro(receita)}</p>
                  <p className="text-xs text-stone-500">{CLASSES[c]}</p>
                </div>
              );
            })}
          </div>

          <div className="cartao overflow-x-auto p-0 sm:p-0">
            <table className="tabela">
              <thead>
                <tr>
                  <th className="w-10">Classe</th>
                  <th>Produto</th>
                  <th className="hidden w-1/3 md:table-cell">Receita</th>
                  <th className="text-right">Valor</th>
                  <th className="text-right">Qtd.</th>
                  <th className="text-right">% / acumulado</th>
                </tr>
              </thead>
              <tbody>
                {itens.map((i) => (
                  <tr key={i.product_id}>
                    <td className="text-center font-bold">{i.classe}</td>
                    <td>
                      <Link href={`/produtos/${i.product_id}`} className="hover:text-marca">{i.nome}</Link>
                      <div className="text-xs text-stone-500">{i.sku}</div>
                    </td>
                    <td className="hidden align-middle md:table-cell">
                      <div className="h-2.5 rounded-r" style={{ width: `${(Number(i.receita) / maior) * 100}%`, background: COR, minWidth: 2 }} />
                    </td>
                    <td className="text-right whitespace-nowrap font-medium">{dinheiro(i.receita)}</td>
                    <td className="text-right whitespace-nowrap">{quantidade(i.quantidade, i.unidade)}</td>
                    <td className="text-right whitespace-nowrap text-stone-600">
                      {String(i.participacao).replace(".", ",")}% · {String(i.acumulado).replace(".", ",")}%
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td></td>
                  <td className="font-semibold">Total</td>
                  <td className="hidden md:table-cell"></td>
                  <td className="text-right font-semibold">{dinheiro(total)}</td>
                  <td colSpan={2}></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      )}
    </>
  );
}
