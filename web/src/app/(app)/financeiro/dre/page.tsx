import type { Metadata } from "next";
import { ErroCarga, Titulo } from "@/components/ui";
import { mensagemErro } from "@/lib/acoes";
import { exigirPerfil } from "@/lib/auth";
import { dinheiro, mes } from "@/lib/format";
import { VENDAS_ATIVAS } from "@/lib/modulos";
import { createClient } from "@/lib/supabase/server";
import type { LinhaDre } from "@/lib/types";
import { AbasFinanceiro, SeletorMes } from "../abas";

export const metadata: Metadata = { title: "DRE" };

const ESTILO: Record<LinhaDre["tipo"], string> = {
  receita: "",
  deducao: "text-stone-700",
  custo: "text-stone-700",
  despesa: "text-stone-700",
  subtotal: "font-semibold bg-stone-50",
  resultado: "font-bold text-base bg-stone-100",
};

const pct = (v: number, base: number) => (base ? `${((v / base) * 100).toFixed(1).replace(".", ",")}%` : "—");

export default async function Dre({ searchParams }: PageProps<"/financeiro/dre">) {
  await exigirPerfil("gestor");
  const periodo = mes((await searchParams).mes);

  const supabase = await createClient();
  const { data: dados, error } = await supabase.rpc("dre", { p_inicio: periodo.inicio, p_fim: periodo.fim });
  const LINHAS_BALCAO = ["Vendas de balcão", "Custo do material vendido no balcão"];
  const todas = ((dados ?? []) as LinhaDre[]).sort((a, b) => a.ordem - b.ordem);
  // Sem vendas de balcão, as linhas do balcão só aparecem se tiverem valor (histórico antigo).
  const linhas = VENDAS_ATIVAS
    ? todas
    : todas.filter((l) => !LINHAS_BALCAO.includes(l.linha) || Number(l.valor) !== 0);

  const valor = (nome: string) => Number(todas.find((l) => l.linha === nome)?.valor ?? 0);
  const receitaLiquida = valor("Receita líquida");
  const balcao = valor("Vendas de balcão");
  const servico = valor("Serviços de instalação");
  const cmvBalcao = -valor("Custo do material vendido no balcão");
  const cmvServico = -valor("Custo do material aplicado em serviços");
  const resultado = Number(linhas.find((l) => l.tipo === "resultado")?.valor ?? 0);

  return (
    <>
      <Titulo sub="Demonstração do Resultado por competência: receita quando a OS fecha, não quando o dinheiro entra.">
        Financeiro
      </Titulo>
      <AbasFinanceiro atual="/financeiro/dre" />
      <SeletorMes base="/financeiro/dre" {...periodo} />

      {error && <ErroCarga mensagem={mensagemErro(error)} />}

      <div className={`mb-6 grid gap-3 ${VENDAS_ATIVAS ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
        {VENDAS_ATIVAS && (
          <div className="cartao">
            <p className="text-sm text-stone-600">Margem do balcão</p>
            <p className="mt-1 text-xl font-bold">{dinheiro(balcao - cmvBalcao)}</p>
            <p className="text-xs text-stone-500">{pct(balcao - cmvBalcao, balcao)} das vendas</p>
          </div>
        )}
        <div className="cartao">
          <p className="text-sm text-stone-600">Margem dos serviços</p>
          <p className="mt-1 text-xl font-bold">{dinheiro(servico - cmvServico)}</p>
          <p className="text-xs text-stone-500">{pct(servico - cmvServico, servico)} dos serviços</p>
        </div>
        <div className="cartao">
          <p className="text-sm text-stone-600">Resultado do mês</p>
          <p className={`mt-1 text-xl font-bold ${resultado < 0 ? "text-red-700" : "text-emerald-700"}`}>{dinheiro(resultado)}</p>
          <p className="text-xs text-stone-500">{pct(resultado, receitaLiquida)} da receita líquida</p>
        </div>
      </div>

      {linhas.length > 0 && (
        <div className="cartao max-w-3xl overflow-x-auto p-0 sm:p-0">
          <table className="tabela">
            <thead>
              <tr>
                <th></th>
                <th className="text-right">R$</th>
                <th className="text-right">% da receita líquida</th>
              </tr>
            </thead>
            <tbody>
              {linhas.map((l) => (
                <tr key={`${l.ordem}-${l.linha}`} className={ESTILO[l.tipo]}>
                  <td className={l.tipo === "subtotal" || l.tipo === "resultado" ? "" : "pl-6"}>
                    {l.tipo === "subtotal" || l.tipo === "resultado" ? "(=) " : Number(l.valor) < 0 ? "(−) " : "(+) "}
                    {l.linha}
                  </td>
                  <td className={`text-right whitespace-nowrap ${l.tipo === "resultado" && Number(l.valor) < 0 ? "text-red-700" : ""}`}>
                    {dinheiro(l.valor)}
                  </td>
                  <td className="text-right text-stone-500">{pct(Number(l.valor), receitaLiquida)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 max-w-3xl text-xs text-stone-500">
        Custo do material = custo médio no momento da saída. Compra de mercadoria não é despesa: vira estoque e aparece aqui
        como custo quando o material é vendido ou aplicado. Despesas entram pelo mês de vencimento.
      </p>
    </>
  );
}
