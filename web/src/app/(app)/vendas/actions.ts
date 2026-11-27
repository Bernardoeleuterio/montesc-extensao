"use server";

import { revalidatePath } from "next/cache";
import { mensagemErro, texto, type Resultado } from "@/lib/acoes";
import { exigirPerfil } from "@/lib/auth";
import { dinheiro, PAGAMENTOS } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { FormaPagamento } from "@/lib/types";

type ItemCarrinho = { product_id: string; quantity: number };

export async function registrarVenda(_: Resultado, form: FormData): Promise<Resultado> {
  await exigirPerfil("gestor", "atendente");

  const pagamento = texto(form, "pagamento") as FormaPagamento;
  if (!(pagamento in PAGAMENTOS)) return { erro: "Escolha a forma de pagamento." };

  let itens: ItemCarrinho[];
  try {
    itens = JSON.parse(String(form.get("itens") ?? "[]"));
  } catch {
    return { erro: "Carrinho inválido." };
  }
  itens = itens.filter((i) => i.product_id && Number(i.quantity) > 0);
  if (itens.length === 0) return { erro: "Adicione pelo menos um item." };

  const supabase = await createClient();
  // Venda, itens e fechamento numa transação só (ver registrar_venda no banco)
  const { data: vendaId, error } = await supabase.rpc("registrar_venda", {
    p_itens: itens,
    p_pagamento: pagamento,
  });
  if (error) return { erro: mensagemErro(error) };

  const { data: venda } = await supabase.from("sales").select("total").eq("id", vendaId).single();

  revalidatePath("/vendas/nova");
  revalidatePath("/vendas");
  return { ok: `Venda registrada: ${dinheiro(venda?.total)} no ${PAGAMENTOS[pagamento].toLowerCase()}.` };
}

export async function cancelarVenda(id: string, _: Resultado, form: FormData): Promise<Resultado> {
  await exigirPerfil("gestor");
  const motivo = texto(form, "motivo");
  if (!motivo) return { erro: "Informe o motivo do cancelamento." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("cancelar_venda", { p_sale_id: id, p_motivo: motivo });
  if (error) return { erro: mensagemErro(error) };

  revalidatePath(`/vendas/${id}`);
  revalidatePath("/vendas");
  return { ok: "Venda cancelada. Os itens voltaram ao estoque e a receita foi estornada." };
}
