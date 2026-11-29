"use client";

import { useState } from "react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { importarProdutos } from "../actions";
import { lerPlanilha, type LinhaImportacao } from "./ler-planilha";

export function FormImportar() {
  const [linhas, setLinhas] = useState<LinhaImportacao[]>([]);
  const [erros, setErros] = useState<string[]>([]);
  const [arquivo, setArquivo] = useState("");

  async function carregar(f: File | undefined) {
    if (!f) return;
    setArquivo(f.name);
    const lido = lerPlanilha(await f.text());
    setLinhas(lido.linhas);
    setErros(lido.erros);
  }

  return (
    <div className="space-y-4">
      <div className="cartao space-y-3">
        <label className="rotulo" htmlFor="arquivo">Planilha em CSV</label>
        <input id="arquivo" type="file" accept=".csv,text/csv" onChange={(e) => carregar(e.target.files?.[0])} className="block text-sm" />
        <p className="text-xs text-stone-500">
          No Excel: Arquivo → Salvar como → &quot;CSV (separado por ponto e vírgula)&quot;. Use o modelo para acertar as colunas.
        </p>
      </div>

      {erros.length > 0 && (
        <div role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          <p className="mb-1 font-semibold">Corrija antes de importar:</p>
          <ul className="list-disc pl-5">{erros.slice(0, 15).map((e) => <li key={e}>{e}</li>)}</ul>
          {erros.length > 15 && <p>… e mais {erros.length - 15}.</p>}
        </div>
      )}

      {linhas.length > 0 && (
        <>
          <div className="cartao overflow-x-auto p-0 sm:p-0">
            <p className="px-4 pt-3 text-sm text-stone-600">{arquivo}: {linhas.length} produto(s). Prévia das primeiras linhas:</p>
            <table className="tabela">
              <thead>
                <tr><th>SKU</th><th>Nome</th><th>Categoria</th><th>Unid.</th><th className="text-right">Preço</th><th className="text-right">Estoque</th><th className="text-right">Custo</th></tr>
              </thead>
              <tbody>
                {linhas.slice(0, 8).map((l, i) => (
                  <tr key={i}>
                    <td>{l.sku}</td><td>{l.nome}</td><td>{l.categoria || "—"}</td>
                    <td>{l.unidade_venda || "un"}{l.unidade_compra && l.unidade_compra !== l.unidade_venda ? ` (compra: ${l.unidade_compra} × ${l.fator || 1})` : ""}</td>
                    <td className="text-right">{l.preco}</td><td className="text-right">{l.estoque_inicial || "0"}</td><td className="text-right">{l.custo_unitario || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* fica montado para a mensagem de resultado continuar na tela */}
      <FormAcao acao={importarProdutos} aoConcluir={() => { setLinhas([]); setArquivo(""); }}>
        <input type="hidden" name="linhas" value={JSON.stringify(linhas)} />
        {linhas.length > 0 && erros.length === 0 && <BotaoEnviar>Importar {linhas.length} produto(s)</BotaoEnviar>}
      </FormAcao>
    </div>
  );
}
