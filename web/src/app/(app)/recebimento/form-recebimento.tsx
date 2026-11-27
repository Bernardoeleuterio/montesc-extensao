"use client";

import { useState } from "react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { dinheiro, quantidade, UNIDADES } from "@/lib/format";
import type { Fornecedor } from "@/lib/types";
import { receberMercadoria } from "./actions";

export type ProdutoEntrada = {
  id: string;
  sku: string;
  name: string;
  unit_of_sale: string;
  unit_of_purchase: string;
  conversion_factor: number;
  average_cost: number;
};

type Linha = { chave: number; product_id: string; qtd: string; custo: string };

const novaLinha = (chave: number): Linha => ({ chave, product_id: "", qtd: "", custo: "" });
// chave sempre maior que as existentes (estável entre servidor e navegador)
const proximaChave = (ls: Linha[]) => Math.max(0, ...ls.map((l) => l.chave)) + 1;

export function FormRecebimento({ produtos, fornecedores }: { produtos: ProdutoEntrada[]; fornecedores: Fornecedor[] }) {
  const [linhas, setLinhas] = useState<Linha[]>(() => [novaLinha(0)]);
  const porId = new Map(produtos.map((p) => [p.id, p]));

  const atualizar = (chave: number, campo: keyof Linha, valor: string) =>
    setLinhas((ls) => ls.map((l) => (l.chave === chave ? { ...l, [campo]: valor } : l)));

  const itens = linhas
    .filter((l) => l.product_id)
    .map((l) => ({ product_id: l.product_id, qtd_compra: Number(l.qtd), custo_unit_compra: Number(l.custo) }));
  const totalNota = itens.reduce((s, i) => s + (i.qtd_compra || 0) * (i.custo_unit_compra || 0), 0);

  return (
    <FormAcao
      acao={receberMercadoria}
      className="space-y-4"
      limparAoConcluir
      aoConcluir={() => setLinhas((ls) => [novaLinha(proximaChave(ls))])}
    >
      <input type="hidden" name="itens" value={JSON.stringify(itens)} />

      <div className="cartao grid gap-3 sm:grid-cols-2">
        <div>
          <label className="rotulo" htmlFor="supplier_id">Fornecedor</label>
          <select id="supplier_id" name="supplier_id" className="campo" defaultValue="">
            <option value="">Não informado</option>
            {fornecedores.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
        </div>
        <div>
          <label className="rotulo" htmlFor="obs">Nota fiscal / observação</label>
          <input id="obs" name="obs" className="campo" placeholder="NF 1234" />
        </div>
      </div>

      <div className="cartao space-y-3">
        {linhas.map((l, i) => {
          const p = porId.get(l.product_id);
          const qtd = Number(l.qtd);
          const custo = Number(l.custo);
          const fator = Number(p?.conversion_factor ?? 1);
          return (
            <div key={l.chave} className="grid gap-2 border-b border-stone-100 pb-3 last:border-0 last:pb-0 sm:grid-cols-[1fr_7rem_8rem_2rem] sm:items-end">
              <div>
                <label className="rotulo" htmlFor={`p-${l.chave}`}>Produto {i + 1}</label>
                <select id={`p-${l.chave}`} value={l.product_id} onChange={(e) => atualizar(l.chave, "product_id", e.target.value)} className="campo">
                  <option value="">Escolha…</option>
                  {produtos.map((op) => <option key={op.id} value={op.id}>{op.name} ({op.sku})</option>)}
                </select>
              </div>
              <div>
                <label className="rotulo" htmlFor={`q-${l.chave}`}>Qtd. {p ? `(${p.unit_of_purchase})` : ""}</label>
                <input id={`q-${l.chave}`} type="number" min="0.001" step="0.001" value={l.qtd}
                  onChange={(e) => atualizar(l.chave, "qtd", e.target.value)} className="campo" />
              </div>
              <div>
                <label className="rotulo" htmlFor={`c-${l.chave}`}>Custo por {p ? p.unit_of_purchase : "unid."}</label>
                <input id={`c-${l.chave}`} type="number" min="0" step="0.01" value={l.custo}
                  onChange={(e) => atualizar(l.chave, "custo", e.target.value)} className="campo" />
              </div>
              <button type="button" aria-label="Remover linha" onClick={() => setLinhas((ls) => (ls.length > 1 ? ls.filter((x) => x.chave !== l.chave) : [novaLinha(proximaChave(ls))]))}
                className="pb-2 text-stone-400 hover:text-red-700">✕</button>
              {p && qtd > 0 && (
                <p className="text-xs text-stone-500 sm:col-span-4">
                  Entra no estoque: <strong>{quantidade(qtd * fator, p.unit_of_sale)}</strong>
                  {custo > 0 && <> a {dinheiro(custo / fator)} por {UNIDADES[p.unit_of_sale] ?? p.unit_of_sale} (custo médio atual {dinheiro(p.average_cost)})</>}
                </p>
              )}
            </div>
          );
        })}
        <button type="button" onClick={() => setLinhas((ls) => [...ls, novaLinha(proximaChave(ls))])} className="botao-secundario">
          + Adicionar item
        </button>
      </div>

      <div className="cartao flex flex-wrap items-end gap-3">
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" name="gerar_conta" /> Lançar conta a pagar ao fornecedor
        </label>
        <div>
          <label className="rotulo" htmlFor="vencimento">Vencimento</label>
          <input id="vencimento" name="vencimento" type="date" className="campo" />
        </div>
        <p className="text-xs text-stone-500">Vai para o financeiro como &quot;Compra de mercadoria&quot;, no valor total da nota.</p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-stone-600">
          Total da nota: <strong className="text-stone-900">{dinheiro(totalNota)}</strong>
        </p>
        <BotaoEnviar>Registrar recebimento</BotaoEnviar>
      </div>
    </FormAcao>
  );
}
