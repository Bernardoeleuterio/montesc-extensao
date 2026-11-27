import type { Metadata } from "next";
import { ErroCarga, Titulo } from "@/components/ui";
import { exigirPerfil } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Caixa, type ProdutoCaixa } from "./caixa";

export const metadata: Metadata = { title: "Nova venda" };

export default async function NovaVenda() {
  await exigirPerfil("gestor", "atendente");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .select("id, sku, name, unit_of_sale, sale_price, current_stock, barcode")
    .eq("active", true)
    .order("name");

  return (
    <>
      <Titulo sub="Venda de balcão para consumidor final. O estoque baixa ao finalizar.">Nova venda</Titulo>
      {error ? <ErroCarga mensagem={error.message} /> : <Caixa produtos={(data ?? []) as ProdutoCaixa[]} />}
    </>
  );
}
