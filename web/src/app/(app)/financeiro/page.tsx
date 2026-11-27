import type { Metadata } from "next";
import Link from "next/link";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { ErroCarga, Selo, Titulo, Vazio } from "@/components/ui";
import { exigirPerfil } from "@/lib/auth";
import { CATEGORIAS_DESPESA, CATEGORIAS_RECEITA, PAGAMENTOS, data, dataHora, dinheiro, hojeSP } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { Fornecedor, FormaPagamento, Lancamento } from "@/lib/types";
import { AbasFinanceiro } from "./abas";
import { cancelarLancamento, criarLancamento, marcarPago } from "./actions";

export const metadata: Metadata = { title: "Financeiro" };

const SITUACOES = [
  ["pendentes", "Em aberto"],
  ["vencidas", "Vencidas"],
  ["pagas", "Pagas"],
  ["todas", "Todas"],
] as const;

export default async function Contas({ searchParams }: PageProps<"/financeiro">) {
  await exigirPerfil("gestor");
  const params = await searchParams;
  const tipo = params.tipo === "receita" ? "receita" : "despesa";
  const situacao = SITUACOES.some(([v]) => v === params.situacao) ? String(params.situacao) : "pendentes";
  const hoje = hojeSP();

  const supabase = await createClient();
  let consulta = supabase
    .from("transactions")
    .select("*, suppliers(name)")
    .eq("type", tipo)
    .order("due_date", { ascending: situacao !== "pagas" })
    .limit(200);
  if (situacao === "pendentes") consulta = consulta.eq("status", "pendente");
  if (situacao === "vencidas") consulta = consulta.eq("status", "pendente").lt("due_date", hoje);
  if (situacao === "pagas") consulta = consulta.eq("status", "pago");

  const [{ data: dados, error }, { data: abertos }, { data: fornecedores }] = await Promise.all([
    consulta,
    supabase.from("transactions").select("type, amount, due_date").eq("status", "pendente"),
    supabase.from("suppliers").select("id, name").order("name"),
  ]);
  const lancamentos = (dados ?? []) as Lancamento[];

  const pend = (abertos ?? []) as { type: string; amount: number; due_date: string }[];
  const soma = (f: (l: (typeof pend)[number]) => boolean) => pend.filter(f).reduce((s, l) => s + Number(l.amount), 0);
  const aReceber = soma((l) => l.type === "receita");
  const aPagar = soma((l) => l.type === "despesa");
  const vencido = soma((l) => l.type === "despesa" && l.due_date < hoje);

  const link = (t: string, s: string) => `/financeiro?tipo=${t}&situacao=${s}`;

  return (
    <>
      <Titulo sub="Contas a pagar e a receber. Vendas de balcão e ordens de serviço entram aqui sozinhas.">Financeiro</Titulo>
      <AbasFinanceiro atual="/financeiro" />

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <div className="cartao">
          <p className="text-sm text-stone-600">A receber</p>
          <p className="mt-1 text-2xl font-bold">{dinheiro(aReceber)}</p>
        </div>
        <div className="cartao">
          <p className="text-sm text-stone-600">A pagar</p>
          <p className="mt-1 text-2xl font-bold">{dinheiro(aPagar)}</p>
        </div>
        <div className="cartao">
          <p className="text-sm text-stone-600">Contas vencidas</p>
          <p className={`mt-1 text-2xl font-bold ${vencido > 0 ? "text-red-700" : ""}`}>{dinheiro(vencido)}</p>
          {vencido > 0 && <Link href={link("despesa", "vencidas")} className="text-xs text-marca hover:underline">ver quais</Link>}
        </div>
      </div>

      <details className="cartao mb-6">
        <summary className="cursor-pointer font-semibold">+ Novo lançamento</summary>
        <FormAcao acao={criarLancamento} className="mt-4 grid gap-3 sm:grid-cols-2" limparAoConcluir>
          <div>
            <label className="rotulo" htmlFor="type">Tipo</label>
            <select id="type" name="type" defaultValue="despesa" className="campo">
              <option value="despesa">Despesa (a pagar)</option>
              <option value="receita">Receita (a receber)</option>
            </select>
          </div>
          <div>
            <label className="rotulo" htmlFor="category">Categoria</label>
            <input id="category" name="category" list="categorias" required className="campo" placeholder="Aluguel" />
            <datalist id="categorias">
              {[...CATEGORIAS_DESPESA, ...CATEGORIAS_RECEITA].map((c) => <option key={c} value={c} />)}
            </datalist>
          </div>
          <div>
            <label className="rotulo" htmlFor="amount">Valor (R$)</label>
            <input id="amount" name="amount" type="number" step="0.01" min="0.01" required className="campo" />
          </div>
          <div>
            <label className="rotulo" htmlFor="due_date">Vencimento</label>
            <input id="due_date" name="due_date" type="date" defaultValue={hoje} required className="campo" />
          </div>
          <div>
            <label className="rotulo" htmlFor="description">Descrição</label>
            <input id="description" name="description" className="campo" placeholder="Opcional" />
          </div>
          <div>
            <label className="rotulo" htmlFor="supplier_id">Fornecedor</label>
            <select id="supplier_id" name="supplier_id" defaultValue="" className="campo">
              <option value="">—</option>
              {((fornecedores ?? []) as Fornecedor[]).map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </div>
          <div className="flex flex-wrap items-end gap-3 sm:col-span-2">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="ja_pago" /> Já foi pago
            </label>
            <select name="payment_method" defaultValue="pix" className="campo w-auto" aria-label="Forma de pagamento">
              {(Object.keys(PAGAMENTOS) as FormaPagamento[]).map((f) => <option key={f} value={f}>{PAGAMENTOS[f]}</option>)}
            </select>
            <BotaoEnviar>Lançar</BotaoEnviar>
          </div>
          <p className="text-xs text-stone-500 sm:col-span-2">
            &quot;Compra de mercadoria&quot; vira estoque e não entra como despesa no DRE. &quot;Impostos&quot; entra como dedução da receita.
          </p>
        </FormAcao>
      </details>

      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
        {(["despesa", "receita"] as const).map((t) => (
          <Link key={t} href={link(t, situacao)}
            className={`rounded-lg px-3 py-1.5 font-medium ${tipo === t ? "bg-stone-800 text-white" : "bg-white ring-1 ring-stone-200"}`}>
            {t === "despesa" ? "A pagar" : "A receber"}
          </Link>
        ))}
        <span className="mx-1 text-stone-300">|</span>
        {SITUACOES.map(([v, r]) => (
          <Link key={v} href={link(tipo, v)}
            className={`rounded-full px-3 py-1 ${situacao === v ? "bg-marca text-white" : "bg-white text-stone-700 ring-1 ring-stone-200"}`}>
            {r}
          </Link>
        ))}
      </div>

      {error && <ErroCarga mensagem={error.message} />}
      {!error && lancamentos.length === 0 && <Vazio>Nada aqui.</Vazio>}

      {lancamentos.length > 0 && (
        <div className="cartao overflow-x-auto p-0 sm:p-0">
          <table className="tabela">
            <thead>
              <tr>
                <th>Vencimento</th>
                <th>Descrição</th>
                <th className="text-right">Valor</th>
                <th>Situação</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {lancamentos.map((l) => {
                const vencida = l.status === "pendente" && l.due_date < hoje;
                const manual = !l.sale_id && !l.service_order_id;
                return (
                  <tr key={l.id} className={l.status === "cancelado" ? "opacity-50" : ""}>
                    <td className={`whitespace-nowrap ${vencida ? "font-semibold text-red-700" : ""}`}>{data(l.due_date)}</td>
                    <td>
                      {l.description ?? l.category}
                      <div className="text-xs text-stone-500">
                        {l.category}
                        {l.suppliers?.name && ` · ${l.suppliers.name}`}
                        {l.sale_id && <> · <Link className="hover:text-marca" href={`/vendas/${l.sale_id}`}>venda</Link></>}
                        {l.service_order_id && <> · <Link className="hover:text-marca" href={`/os/${l.service_order_id}`}>OS</Link></>}
                      </div>
                    </td>
                    <td className="text-right whitespace-nowrap font-medium">{dinheiro(l.amount)}</td>
                    <td>
                      <Selo status={vencida ? "cancelada" : l.status === "pago" ? "pago" : l.status === "cancelado" ? "cancelada" : "pendente"}>
                        {vencida ? "Vencida" : l.status === "pago" ? `Pago${l.payment_method ? ` · ${PAGAMENTOS[l.payment_method]}` : ""}` : l.status === "cancelado" ? "Cancelado" : "Em aberto"}
                      </Selo>
                      {l.paid_at && <div className="mt-0.5 text-xs text-stone-500">{dataHora(l.paid_at)}</div>}
                    </td>
                    <td className="whitespace-nowrap">
                      {l.status === "pendente" && (
                        <div className="flex items-start gap-2">
                          <FormAcao acao={marcarPago.bind(null, l.id)} className="flex items-center gap-1">
                            <select name="payment_method" defaultValue="pix" className="campo w-auto py-1 text-sm" aria-label="Forma de pagamento">
                              {(Object.keys(PAGAMENTOS) as FormaPagamento[]).map((f) => <option key={f} value={f}>{PAGAMENTOS[f]}</option>)}
                            </select>
                            <BotaoEnviar variante="secundario" className="py-1">{tipo === "despesa" ? "Pagar" : "Recebido"}</BotaoEnviar>
                          </FormAcao>
                          {manual && (
                            <FormAcao acao={cancelarLancamento.bind(null, l.id)}>
                              <BotaoEnviar variante="perigo" className="py-1">Cancelar</BotaoEnviar>
                            </FormAcao>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
