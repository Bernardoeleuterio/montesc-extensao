"use server";

import { revalidatePath } from "next/cache";
import { mensagemErro, numero, texto, type Resultado } from "@/lib/acoes";
import { exigirPerfil } from "@/lib/auth";
import { PAGAMENTOS, dinheiro, hojeSP } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { FormaPagamento } from "@/lib/types";

function revalidar() {
  revalidatePath("/financeiro");
  revalidatePath("/financeiro/fluxo");
  revalidatePath("/financeiro/dre");
}

export async function criarLancamento(_: Resultado, form: FormData): Promise<Resultado> {
  const usuario = await exigirPerfil("gestor");
  const tipo = texto(form, "type");
  const categoria = texto(form, "category");
  const valor = numero(form, "amount");
  const vencimento = texto(form, "due_date") || hojeSP();
  const jaPago = form.get("ja_pago") === "on";
  const pagamento = texto(form, "payment_method") as FormaPagamento;

  if (tipo !== "receita" && tipo !== "despesa") return { erro: "Escolha receita ou despesa." };
  if (!categoria) return { erro: "Escolha a categoria." };
  if (!(valor > 0)) return { erro: "Informe um valor maior que zero." };
  if (jaPago && !(pagamento in PAGAMENTOS)) return { erro: "Informe como foi pago." };

  const supabase = await createClient();
  const { error } = await supabase.from("transactions").insert({
    organization_id: usuario.organizationId,
    type: tipo,
    category: categoria,
    description: texto(form, "description") || null,
    amount: valor,
    due_date: vencimento,
    supplier_id: texto(form, "supplier_id") || null,
    status: jaPago ? "pago" : "pendente",
    paid_at: jaPago ? new Date().toISOString() : null,
    payment_method: jaPago ? pagamento : null,
  });
  if (error) return { erro: mensagemErro(error) };

  revalidar();
  return { ok: `${tipo === "receita" ? "Receita" : "Despesa"} de ${dinheiro(valor)} lançada.` };
}

export async function marcarPago(id: string, _: Resultado, form: FormData): Promise<Resultado> {
  await exigirPerfil("gestor");
  const pagamento = texto(form, "payment_method") as FormaPagamento;
  if (!(pagamento in PAGAMENTOS)) return { erro: "Escolha a forma de pagamento." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("transactions")
    .update({ status: "pago", paid_at: new Date().toISOString(), payment_method: pagamento })
    .eq("id", id)
    .eq("status", "pendente");
  if (error) return { erro: mensagemErro(error) };

  revalidar();
  return { ok: "Baixa registrada." };
}

// Lançamento manual errado: cancela (fica na auditoria) em vez de apagar.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function cancelarLancamento(id: string, _estado: Resultado, _form: FormData): Promise<Resultado> {
  await exigirPerfil("gestor");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("transactions")
    .update({ status: "cancelado" })
    .eq("id", id)
    .is("sale_id", null)
    .is("service_order_id", null)
    .select("id");
  if (error) return { erro: mensagemErro(error) };
  if (!data?.length) return { erro: "Lançamento de venda ou OS se desfaz cancelando a venda ou a OS." };

  revalidar();
  return { ok: "Lançamento cancelado." };
}
