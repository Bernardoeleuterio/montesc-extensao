import type { Metadata } from "next";
import { ErroCarga, Titulo } from "@/components/ui";
import { exigirPerfil } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Fornecedor } from "@/lib/types";
import { FormRecebimento, type ProdutoEntrada } from "./form-recebimento";

export const metadata: Metadata = { title: "Recebimento" };

export default async function Recebimento() {
  await exigirPerfil("gestor");
  const supabase = await createClient();
  const [{ data: produtos, error }, { data: fornecedores }] = await Promise.all([
    supabase
      .from("products")
      .select("id, sku, name, unit_of_sale, unit_of_purchase, conversion_factor, average_cost")
      .eq("active", true)
      .order("name"),
    supabase.from("suppliers").select("id, name").order("name"),
  ]);

  return (
    <>
      <Titulo sub="Lance a nota inteira. As quantidades vão na unidade de compra (rolo, caixa...) e o sistema converte.">
        Recebimento de mercadoria
      </Titulo>
      {error ? (
        <ErroCarga mensagem={error.message} />
      ) : (
        <FormRecebimento produtos={(produtos ?? []) as ProdutoEntrada[]} fornecedores={(fornecedores ?? []) as Fornecedor[]} />
      )}
    </>
  );
}
