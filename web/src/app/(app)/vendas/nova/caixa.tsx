"use client";

import { useMemo, useState } from "react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { dinheiro, PAGAMENTOS, quantidade } from "@/lib/format";
import type { FormaPagamento } from "@/lib/types";
import { registrarVenda } from "../actions";

export type ProdutoCaixa = {
  id: string;
  sku: string;
  name: string;
  unit_of_sale: string;
  sale_price: number;
  current_stock: number;
  barcode: string | null;
};

type Linha = { id: string; qtd: number };

// "cabo 2,5" acha "Cabo flexível 2,5 mm²"; ignora acento e maiúscula
function normalizar(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

// Metro e quilo aceitam fração; o resto é inteiro
const fracionado = (unidade: string) => unidade === "m" || unidade === "kg";

export function Caixa({ produtos }: { produtos: ProdutoCaixa[] }) {
  const [busca, setBusca] = useState("");
  const [carrinho, setCarrinho] = useState<Linha[]>([]);
  const [pagamento, setPagamento] = useState<FormaPagamento>("pix");

  const porId = useMemo(() => new Map(produtos.map((p) => [p.id, p])), [produtos]);

  const resultados = useMemo(() => {
    // Leitor de código de barras: "digita" o código inteiro e aperta Enter
    const codigo = busca.trim();
    const porCodigo = codigo.length >= 6 ? produtos.find((p) => p.barcode === codigo) : undefined;
    if (porCodigo) return [porCodigo];

    const termos = normalizar(busca).split(/\s+/).filter(Boolean);
    if (termos.length === 0) return [];
    return produtos
      .filter((p) => {
        const alvo = normalizar(`${p.name} ${p.sku}`);
        return termos.every((t) => alvo.includes(t));
      })
      .slice(0, 8);
  }, [busca, produtos]);

  function adicionar(id: string) {
    setCarrinho((c) =>
      c.some((l) => l.id === id) ? c.map((l) => (l.id === id ? { ...l, qtd: l.qtd + 1 } : l)) : [...c, { id, qtd: 1 }],
    );
    setBusca("");
  }

  const linhas = carrinho
    .map((l) => ({ ...l, p: porId.get(l.id) }))
    .filter((l): l is Linha & { p: ProdutoCaixa } => Boolean(l.p));
  const total = linhas.reduce((s, l) => s + l.qtd * Number(l.p.sale_price), 0);
  const semSaldo = linhas.filter((l) => l.qtd > Number(l.p.current_stock));

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
      <section className="cartao">
        <label htmlFor="busca" className="rotulo">Buscar produto</label>
        <input
          id="busca"
          autoFocus
          autoComplete="off"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && resultados[0]) {
              e.preventDefault();
              adicionar(resultados[0].id);
            }
          }}
          placeholder="Nome, SKU ou leitor de código de barras"
          className="campo"
        />
        {resultados.length > 0 && (
          <ul className="mt-2 divide-y divide-stone-100 rounded-lg border border-stone-200">
            {resultados.map((p) => {
              const esgotado = Number(p.current_stock) <= 0;
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    disabled={esgotado}
                    onClick={() => adicionar(p.id)}
                    className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-stone-50 disabled:opacity-40"
                  >
                    <span>
                      <span className="font-medium">{p.name}</span>
                      <span className="block text-xs text-stone-500">
                        {p.sku} · {esgotado ? "sem estoque" : `${quantidade(p.current_stock, p.unit_of_sale)} disponíveis`}
                      </span>
                    </span>
                    <span className="whitespace-nowrap font-semibold">{dinheiro(p.sale_price)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {busca && resultados.length === 0 && <p className="mt-2 text-sm text-stone-500">Nada encontrado.</p>}

        <div className="mt-5">
          {linhas.length === 0 ? (
            <p className="rounded-lg border border-dashed border-stone-300 p-6 text-center text-sm text-stone-500">
              Carrinho vazio. Busque um produto acima.
            </p>
          ) : (
            <table className="tabela">
              <thead>
                <tr>
                  <th>Item</th>
                  <th className="w-32">Qtd.</th>
                  <th className="text-right">Subtotal</th>
                  <th className="w-8"></th>
                </tr>
              </thead>
              <tbody>
                {linhas.map((l) => (
                  <tr key={l.id}>
                    <td>
                      {l.p.name}
                      <div className="text-xs text-stone-500">
                        {dinheiro(l.p.sale_price)}/{l.p.unit_of_sale}
                        {l.qtd > Number(l.p.current_stock) && (
                          <span className="ml-1 text-red-700">· só há {quantidade(l.p.current_stock, l.p.unit_of_sale)}</span>
                        )}
                      </div>
                    </td>
                    <td>
                      <input
                        type="number"
                        aria-label={`Quantidade de ${l.p.name}`}
                        min={fracionado(l.p.unit_of_sale) ? 0.1 : 1}
                        step={fracionado(l.p.unit_of_sale) ? 0.1 : 1}
                        value={l.qtd}
                        onChange={(e) => {
                          const qtd = Number(e.target.value);
                          setCarrinho((c) => c.map((x) => (x.id === l.id ? { ...x, qtd } : x)));
                        }}
                        className="campo py-1"
                      />
                    </td>
                    <td className="text-right whitespace-nowrap">{dinheiro(l.qtd * Number(l.p.sale_price))}</td>
                    <td>
                      <button
                        type="button"
                        aria-label={`Remover ${l.p.name}`}
                        onClick={() => setCarrinho((c) => c.filter((x) => x.id !== l.id))}
                        className="text-stone-400 hover:text-red-700"
                      >
                        ✕
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      <FormAcao acao={registrarVenda} className="cartao h-fit space-y-4 lg:sticky lg:top-4" aoConcluir={() => setCarrinho([])}>
        <input type="hidden" name="itens" value={JSON.stringify(linhas.map((l) => ({ product_id: l.id, quantity: l.qtd })))} />
        <input type="hidden" name="pagamento" value={pagamento} />

        <div>
          <p className="text-sm text-stone-600">Total</p>
          <p className="text-3xl font-bold">{dinheiro(total)}</p>
          <p className="text-xs text-stone-500">{linhas.length} item(ns)</p>
        </div>

        <fieldset>
          <legend className="rotulo">Pagamento</legend>
          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(PAGAMENTOS) as FormaPagamento[]).map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={pagamento === f}
                onClick={() => setPagamento(f)}
                className={pagamento === f ? "botao-primario" : "botao-secundario"}
              >
                {PAGAMENTOS[f]}
              </button>
            ))}
          </div>
        </fieldset>

        {semSaldo.length > 0 && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Quantidade acima do saldo em {semSaldo.length} item(ns). O sistema vai recusar.
          </p>
        )}

        <BotaoEnviar className="w-full py-3 text-base">Finalizar venda</BotaoEnviar>
      </FormAcao>
    </div>
  );
}
