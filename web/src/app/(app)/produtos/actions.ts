"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { mensagemErro, numero, texto, type Resultado } from "@/lib/acoes";
import { exigirPerfil } from "@/lib/auth";
import { quantidade } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

const UNIDADES_VALIDAS = ["un", "m", "rolo", "cx", "pc", "kg"];

function lerProduto(form: FormData) {
  const dados = {
    sku: texto(form, "sku").toUpperCase(),
    name: texto(form, "name"),
    barcode: texto(form, "barcode").replace(/\s/g, "") || null,
    category_id: texto(form, "category_id") || null,
    unit_of_sale: texto(form, "unit_of_sale"),
    unit_of_purchase: texto(form, "unit_of_purchase"),
    conversion_factor: numero(form, "conversion_factor"),
    sale_price: numero(form, "sale_price"),
    min_stock: numero(form, "min_stock"),
  };
  if (!dados.sku || !dados.name) return { erro: "SKU e nome são obrigatórios." } as const;
  if (!UNIDADES_VALIDAS.includes(dados.unit_of_sale) || !UNIDADES_VALIDAS.includes(dados.unit_of_purchase))
    return { erro: "Unidade inválida." } as const;
  if (!(dados.conversion_factor > 0)) return { erro: "O fator de conversão precisa ser maior que zero." } as const;
  if (!(dados.sale_price >= 0) || !(dados.min_stock >= 0))
    return { erro: "Preço e estoque mínimo não podem ser negativos." } as const;
  return { dados } as const;
}

export async function criarProduto(_: Resultado, form: FormData): Promise<Resultado> {
  const usuario = await exigirPerfil("gestor");
  const lido = lerProduto(form);
  if ("erro" in lido) return { erro: lido.erro };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("products")
    .insert({ ...lido.dados, organization_id: usuario.organizationId })
    .select("id")
    .single();
  if (error) return { erro: mensagemErro(error) };

  revalidatePath("/produtos");
  redirect(`/produtos/${data.id}`);
}

export async function editarProduto(id: string, _: Resultado, form: FormData): Promise<Resultado> {
  await exigirPerfil("gestor");
  const lido = lerProduto(form);
  if ("erro" in lido) return { erro: lido.erro };

  const supabase = await createClient();
  const { error } = await supabase
    .from("products")
    .update({ ...lido.dados, active: form.get("active") === "on" })
    .eq("id", id);
  if (error) return { erro: mensagemErro(error) };

  revalidatePath(`/produtos/${id}`);
  revalidatePath("/produtos");
  return { ok: "Produto atualizado." };
}

export async function registrarEntrada(id: string, _: Resultado, form: FormData): Promise<Resultado> {
  await exigirPerfil("gestor");
  const qtd = numero(form, "qtd_compra");
  const custo = numero(form, "custo_unit_compra");
  if (!(qtd > 0)) return { erro: "Informe a quantidade recebida." };
  if (!(custo >= 0)) return { erro: "Informe o custo unitário." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("registrar_entrada", {
    p_product_id: id,
    p_qtd_compra: qtd,
    p_custo_unit_compra: custo,
    p_supplier_id: texto(form, "supplier_id") || null,
    p_obs: texto(form, "obs") || null,
  });
  if (error) return { erro: mensagemErro(error) };

  revalidatePath(`/produtos/${id}`);
  return { ok: "Entrada registrada." };
}

export async function ajustarInventario(id: string, _: Resultado, form: FormData): Promise<Resultado> {
  await exigirPerfil("gestor");
  const contagem = numero(form, "contagem");
  const motivo = texto(form, "motivo");
  if (!(contagem >= 0)) return { erro: "Informe a contagem física." };
  if (!motivo) return { erro: "Informe o motivo do ajuste." };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("ajustar_inventario", {
    p_product_id: id,
    p_contagem: contagem,
    p_motivo: motivo,
  });
  if (error) return { erro: mensagemErro(error) };

  revalidatePath(`/produtos/${id}`);
  return { ok: data === null ? "A contagem bate com o sistema; nada a ajustar." : "Inventário ajustado." };
}

export async function registrarPerda(id: string, _: Resultado, form: FormData): Promise<Resultado> {
  const usuario = await exigirPerfil("gestor");
  const qtd = numero(form, "quantidade");
  const motivo = texto(form, "motivo");
  if (!(qtd > 0)) return { erro: "Informe a quantidade perdida." };
  if (!motivo) return { erro: "Informe o motivo da perda." };

  const supabase = await createClient();
  const { error } = await supabase.from("stock_movements").insert({
    organization_id: usuario.organizationId,
    product_id: id,
    type: "perda",
    quantity: -qtd,
    reason: motivo,
  });
  if (error) return { erro: mensagemErro(error) };

  revalidatePath(`/produtos/${id}`);
  return { ok: `Perda de ${quantidade(qtd)} registrada.` };
}

export async function importarProdutos(_: Resultado, form: FormData): Promise<Resultado> {
  await exigirPerfil("gestor");
  let linhas: unknown;
  try {
    linhas = JSON.parse(String(form.get("linhas") ?? "[]"));
  } catch {
    return { erro: "Planilha inválida." };
  }
  if (!Array.isArray(linhas) || linhas.length === 0) return { erro: "Planilha vazia." };
  if (linhas.length > 5000) return { erro: "Divida a planilha em partes de até 5.000 produtos." };

  const supabase = await createClient();
  // Tudo numa transação: se uma linha falhar, nada entra (ver importar_produtos)
  const { data, error } = await supabase.rpc("importar_produtos", { p_linhas: linhas });
  if (error) return { erro: mensagemErro(error) };

  const r = data as { criados: number; ignorados: string[] };
  revalidatePath("/produtos");
  revalidatePath("/reposicao");
  const ignorados = r.ignorados?.length
    ? ` ${r.ignorados.length} SKU(s) já existiam e foram ignorados: ${r.ignorados.slice(0, 10).join(", ")}${r.ignorados.length > 10 ? "…" : ""}.`
    : "";
  return { ok: `${r.criados} produto(s) importado(s).${ignorados}` };
}
