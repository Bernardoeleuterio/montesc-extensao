import type { Metadata } from "next";
import { Titulo, Voltar } from "@/components/ui";
import { exigirPerfil } from "@/lib/auth";
import { FormImportar } from "./form-importar";

export const metadata: Metadata = { title: "Importar produtos" };

export default async function Importar() {
  await exigirPerfil("gestor");
  return (
    <>
      <Voltar href="/produtos">Produtos</Voltar>
      <Titulo
        sub="Para a implantação: o catálogo inteiro de uma vez, com estoque inicial. SKU que já existe é ignorado."
        acoes={<a href="/modelo-produtos.csv" download className="botao-secundario">Baixar modelo</a>}
      >
        Importar produtos
      </Titulo>

      <details className="cartao mb-4 text-sm">
        <summary className="cursor-pointer font-semibold">Colunas da planilha</summary>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-stone-700">
          <li><strong>sku, nome, preco</strong> — obrigatórias</li>
          <li><strong>categoria</strong> — se não existir, é criada</li>
          <li><strong>unidade_venda</strong> e <strong>unidade_compra</strong> — un, m, rolo, cx, pc ou kg (aceita &quot;metro&quot;, &quot;caixa&quot;…)</li>
          <li><strong>fator</strong> — quantas unidades de venda vêm em uma de compra (rolo de 100 m = 100)</li>
          <li><strong>estoque_inicial</strong> e <strong>custo_unitario</strong> — na unidade de venda (metros, peças)</li>
          <li><strong>estoque_minimo</strong>, <strong>codigo_barras</strong> — opcionais</li>
        </ul>
        <p className="mt-2 text-stone-500">Se uma linha tiver erro, nada é gravado e a mensagem diz qual linha corrigir.</p>
      </details>

      <FormImportar />
    </>
  );
}
