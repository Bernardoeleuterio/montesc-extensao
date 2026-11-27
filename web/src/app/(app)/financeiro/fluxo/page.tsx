import type { Metadata } from "next";
import { ErroCarga, Titulo } from "@/components/ui";
import { exigirPerfil } from "@/lib/auth";
import { data, dinheiro, hojeSP, mes } from "@/lib/format";
import { mensagemErro } from "@/lib/acoes";
import { createClient } from "@/lib/supabase/server";
import type { DiaFluxo } from "@/lib/types";
import { AbasFinanceiro, SeletorMes } from "../abas";
import { GraficoFluxo } from "./grafico-fluxo";

export const metadata: Metadata = { title: "Fluxo de caixa" };

export default async function Fluxo({ searchParams }: PageProps<"/financeiro/fluxo">) {
  await exigirPerfil("gestor");
  const periodo = mes((await searchParams).mes);
  const hoje = hojeSP();

  const supabase = await createClient();
  const { data: linhas, error } = await supabase.rpc("fluxo_caixa", { p_inicio: periodo.inicio, p_fim: periodo.fim });
  const dias = (linhas ?? []) as DiaFluxo[];

  const total = (k: keyof DiaFluxo) => dias.reduce((s, d) => s + Number(d[k]), 0);
  const entrou = total("entradas");
  const saiu = total("saidas");

  // saldo acumulado dia a dia, a partir de zero no dia 1
  const comSaldo = dias.reduce<(DiaFluxo & { saldo: number })[]>((acc, d) => {
    const anterior = acc.length ? acc[acc.length - 1].saldo : 0;
    acc.push({ ...d, saldo: anterior + Number(d.entradas) - Number(d.saidas) });
    return acc;
  }, []);
  const comMovimento = comSaldo.filter(
    (d) => Number(d.entradas) || Number(d.saidas) || Number(d.a_receber) || Number(d.a_pagar),
  );

  return (
    <>
      <Titulo sub="O que entrou e saiu do caixa (pelo dia do pagamento) e o que ainda vai vencer.">Financeiro</Titulo>
      <AbasFinanceiro atual="/financeiro/fluxo" />
      <SeletorMes base="/financeiro/fluxo" {...periodo} />

      {error && <ErroCarga mensagem={mensagemErro(error)} />}

      <div className="mb-6 grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="cartao"><p className="text-sm text-stone-600">Entrou</p><p className="mt-1 text-xl font-bold">{dinheiro(entrou)}</p></div>
        <div className="cartao"><p className="text-sm text-stone-600">Saiu</p><p className="mt-1 text-xl font-bold">{dinheiro(saiu)}</p></div>
        <div className="cartao">
          <p className="text-sm text-stone-600">Saldo do mês</p>
          <p className={`mt-1 text-xl font-bold ${entrou - saiu < 0 ? "text-red-700" : ""}`}>{dinheiro(entrou - saiu)}</p>
        </div>
        <div className="cartao"><p className="text-sm text-stone-600">A receber no mês</p><p className="mt-1 text-xl font-bold">{dinheiro(total("a_receber"))}</p></div>
        <div className="cartao"><p className="text-sm text-stone-600">A pagar no mês</p><p className="mt-1 text-xl font-bold">{dinheiro(total("a_pagar"))}</p></div>
      </div>

      {dias.length > 0 && <GraficoFluxo dias={dias} />}

      <div className="cartao overflow-x-auto">
        <h2 className="mb-3 font-semibold">Dia a dia</h2>
        {comMovimento.length === 0 ? (
          <p className="text-sm text-stone-500">Nenhuma movimentação neste mês.</p>
        ) : (
          <table className="tabela">
            <thead>
              <tr>
                <th>Dia</th>
                <th className="text-right">Entradas</th>
                <th className="text-right">Saídas</th>
                <th className="text-right">Saldo acumulado</th>
                <th className="text-right">Vence a receber</th>
                <th className="text-right">Vence a pagar</th>
              </tr>
            </thead>
            <tbody>
              {comMovimento.map((d) => (
                <tr key={d.dia} className={d.dia === hoje ? "bg-amber-50" : ""}>
                  <td className="whitespace-nowrap">{data(d.dia)}{d.dia === hoje && " (hoje)"}</td>
                  <td className="text-right">{Number(d.entradas) ? dinheiro(d.entradas) : "—"}</td>
                  <td className="text-right">{Number(d.saidas) ? dinheiro(d.saidas) : "—"}</td>
                  <td className={`text-right font-medium ${d.saldo < 0 ? "text-red-700" : ""}`}>{dinheiro(d.saldo)}</td>
                  <td className="text-right text-stone-600">{Number(d.a_receber) ? dinheiro(d.a_receber) : "—"}</td>
                  <td className="text-right text-stone-600">{Number(d.a_pagar) ? dinheiro(d.a_pagar) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="mt-3 text-xs text-stone-500">
          O saldo acumulado começa em zero no primeiro dia do mês: mostra o resultado do período, não o dinheiro em caixa.
        </p>
      </div>
    </>
  );
}
