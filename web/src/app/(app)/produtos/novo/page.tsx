import type { Metadata } from "next";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Titulo, Voltar } from "@/components/ui";
import { exigirPerfil } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Categoria } from "@/lib/types";
import { criarProduto } from "../actions";
import { CamposProduto } from "../campos-produto";

export const metadata: Metadata = { title: "Novo produto" };

export default async function NovoProduto() {
  await exigirPerfil("gestor");
  const supabase = await createClient();
  const { data: categorias } = await supabase.from("categories").select("id, name").order("name");

  return (
    <>
      <Voltar href="/produtos">Produtos</Voltar>
      <Titulo sub="O produto nasce com saldo zero. O estoque inicial entra como recebimento.">Novo produto</Titulo>
      <FormAcao acao={criarProduto} className="cartao max-w-3xl space-y-4">
        <CamposProduto categorias={(categorias ?? []) as Categoria[]} />
        <BotaoEnviar>Cadastrar produto</BotaoEnviar>
      </FormAcao>
    </>
  );
}
