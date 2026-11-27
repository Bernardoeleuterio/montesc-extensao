"use server";

import { revalidatePath } from "next/cache";
import { mensagemErro, texto, type Resultado } from "@/lib/acoes";
import { exigirPerfil } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

type LinhaEntrada = { product_id: string; qtd_compra: number; custo_unit_compra: number };

export async function receberMercadoria(_: Resultado, form: FormData): Promise<Resultado> {
  await exigirPerfil("gestor");

  let itens: LinhaEntrada[];
  try {
    itens = JSON.parse(String(form.get("itens") ?? "[]"));
  } catch {
    return { erro: "Lista de itens inválida." };
  }
  itens = itens.filter((i) => i.product_id);
  if (itens.length === 0) return { erro: "Adicione pelo menos um item." };
  if (itens.some((i) => !(Number(i.qtd_compra) > 0) || !(Number(i.custo_unit_compra) >= 0)))
    return { erro: "Toda linha precisa de quantidade maior que zero e custo." };

  const supabase = await createClient();
  // Todas as linhas numa transação: se uma falhar, nenhuma entra
  const vencimento = form.get("gerar_conta") === "on" ? texto(form, "vencimento") : "";
  if (form.get("gerar_conta") === "on" && !vencimento) return { erro: "Informe o vencimento da conta a pagar." };

  // receber_nota = registrar_entradas + (opcional) conta a pagar, tudo junto
  const { data, error } = await supabase.rpc("receber_nota", {
    p_itens: itens,
    p_supplier_id: texto(form, "supplier_id") || null,
    p_obs: texto(form, "obs") || null,
    p_vencimento: vencimento || null,
  });
  if (error) return { erro: mensagemErro(error) };

  revalidatePath("/produtos");
  revalidatePath("/reposicao");
  revalidatePath("/financeiro");
  return {
    ok: `${data} item(ns) recebido(s). Saldo e custo médio atualizados.${vencimento ? " Conta a pagar lançada." : ""}`,
  };
}
