import { UNIDADES } from "@/lib/format";
import type { Categoria, Produto } from "@/lib/types";

// Campos do cadastro, usados em "novo" e "editar".
export function CamposProduto({ categorias, produto }: { categorias: Categoria[]; produto?: Produto }) {
  const unidades = Object.entries(UNIDADES);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div>
        <label className="rotulo" htmlFor="sku">SKU</label>
        <input id="sku" name="sku" required defaultValue={produto?.sku} className="campo uppercase" placeholder="CAB-FX-25-AZ" />
      </div>
      <div>
        <label className="rotulo" htmlFor="category_id">Categoria</label>
        <select id="category_id" name="category_id" defaultValue={produto?.category_id ?? ""} className="campo">
          <option value="">Sem categoria</option>
          {categorias.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </div>
      <div className="sm:col-span-2">
        <label className="rotulo" htmlFor="barcode">Código de barras</label>
        <input id="barcode" name="barcode" inputMode="numeric" defaultValue={produto?.barcode ?? ""} className="campo" placeholder="Opcional — clique aqui e passe o leitor no produto" />
      </div>
      <div className="sm:col-span-2">
        <label className="rotulo" htmlFor="name">Nome</label>
        <input id="name" name="name" required defaultValue={produto?.name} className="campo" placeholder="Cabo flexível 2,5 mm² azul" />
      </div>
      <div>
        <label className="rotulo" htmlFor="unit_of_sale">Vende por</label>
        <select id="unit_of_sale" name="unit_of_sale" defaultValue={produto?.unit_of_sale ?? "un"} className="campo">
          {unidades.map(([v, r]) => <option key={v} value={v}>{r} ({v})</option>)}
        </select>
      </div>
      <div>
        <label className="rotulo" htmlFor="unit_of_purchase">Compra por</label>
        <select id="unit_of_purchase" name="unit_of_purchase" defaultValue={produto?.unit_of_purchase ?? "un"} className="campo">
          {unidades.map(([v, r]) => <option key={v} value={v}>{r} ({v})</option>)}
        </select>
      </div>
      <div>
        <label className="rotulo" htmlFor="conversion_factor">Quantas unidades de venda vêm em 1 de compra</label>
        <input id="conversion_factor" name="conversion_factor" type="number" step="0.001" min="0.001" required
          defaultValue={produto?.conversion_factor ?? 1} className="campo" />
        <p className="mt-1 text-xs text-stone-500">Ex.: rolo de 100 m vendido por metro → 100.</p>
      </div>
      <div>
        <label className="rotulo" htmlFor="sale_price">Preço de venda (R$)</label>
        <input id="sale_price" name="sale_price" type="number" step="0.01" min="0" required
          defaultValue={produto?.sale_price ?? ""} className="campo" />
      </div>
      <div>
        <label className="rotulo" htmlFor="min_stock">Estoque mínimo</label>
        <input id="min_stock" name="min_stock" type="number" step="0.001" min="0" required
          defaultValue={produto?.min_stock ?? 0} className="campo" />
        <p className="mt-1 text-xs text-stone-500">Abaixo disso o produto entra na lista de reposição.</p>
      </div>
    </div>
  );
}
