"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { mensagemErro, numero, texto, type Resultado } from "@/lib/acoes";
import { exigirPerfil } from "@/lib/auth";
import { dinheiro, quantidade } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export async function criarOS(_: Resultado, form: FormData): Promise<Resultado> {
  const usuario = await exigirPerfil("gestor");
  const supabase = await createClient();

  const endereco = texto(form, "address");
  const descricao = texto(form, "description");
  const eletricista = texto(form, "assigned_to");
  if (!endereco || !descricao) return { erro: "Endereço e descrição do serviço são obrigatórios." };
  if (!eletricista) return { erro: "Escolha o eletricista responsável." };

  let clienteId = texto(form, "client_id");
  if (!clienteId) {
    const nome = texto(form, "cliente_nome");
    if (!nome) return { erro: "Escolha um cliente ou cadastre um novo." };
    const { data, error } = await supabase
      .from("clients")
      .insert({
        organization_id: usuario.organizationId,
        name: nome,
        phone: texto(form, "cliente_telefone") || null,
        address: endereco,
      })
      .select("id")
      .single();
    if (error) return { erro: mensagemErro(error) };
    clienteId = data.id;
  }

  const { data: os, error } = await supabase
    .from("service_orders")
    .insert({
      organization_id: usuario.organizationId,
      client_id: clienteId,
      assigned_to: eletricista,
      address: endereco,
      description: descricao,
    })
    .select("id")
    .single();
  if (error) return { erro: mensagemErro(error) };

  revalidatePath("/os");
  redirect(`/os/${os.id}`);
}

export async function movimentarMaterial(
  osId: string,
  devolucao: boolean,
  _: Resultado,
  form: FormData,
): Promise<Resultado> {
  await exigirPerfil("gestor", "eletricista");
  const produto = texto(form, "product_id");
  const qtd = numero(form, "quantidade");
  if (!produto) return { erro: "Escolha o produto." };
  if (!(qtd > 0)) return { erro: "Informe a quantidade." };

  const supabase = await createClient();
  // A função confere se a OS está aberta, se é do eletricista e se há saldo
  const { error } = await supabase.rpc("movimentar_material_os", {
    p_os_id: osId,
    p_product_id: produto,
    p_quantidade: qtd,
    p_devolucao: devolucao,
  });
  if (error) return { erro: mensagemErro(error) };

  revalidatePath(`/os/${osId}`);
  return { ok: devolucao ? `Devolução de ${quantidade(qtd)} registrada.` : `Retirada de ${quantidade(qtd)} registrada.` };
}

export async function fecharOS(osId: string, _: Resultado, form: FormData): Promise<Resultado> {
  await exigirPerfil("gestor", "eletricista");
  const maoDeObra = numero(form, "mao_de_obra");
  if (!(maoDeObra >= 0)) return { erro: "Informe o valor da mão de obra (pode ser zero)." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("fechar_os", { p_os_id: osId, p_mao_de_obra: maoDeObra });
  if (error) return { erro: mensagemErro(error) };

  const { data } = await supabase
    .from("service_orders")
    .select("labor_value, material_billed")
    .eq("id", osId)
    .single();

  revalidatePath(`/os/${osId}`);
  revalidatePath("/os");
  const total = Number(data?.labor_value ?? 0) + Number(data?.material_billed ?? 0);
  return { ok: `OS fechada. Valor do serviço: ${dinheiro(total)} (a receber).` };
}

// Assinatura (estado, form) exigida pelo <FormAcao>; nenhum campo é lido.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function cancelarOS(osId: string, _estado: Resultado, _form: FormData): Promise<Resultado> {
  await exigirPerfil("gestor");
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancelar_os", { p_os_id: osId });
  if (error) return { erro: mensagemErro(error) };

  revalidatePath(`/os/${osId}`);
  revalidatePath("/os");
  return { ok: "OS cancelada." };
}
