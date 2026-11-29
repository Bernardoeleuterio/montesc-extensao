"use server";

import { revalidatePath } from "next/cache";
import { mensagemErro, texto, type Resultado } from "@/lib/acoes";
import { exigirPerfil } from "@/lib/auth";
import { createAdminClient, adminConfigurado } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const PERFIS = ["gestor", "atendente", "eletricista"];

// Confere, com o cliente do próprio gestor (RLS), que a pessoa é da empresa dele
// antes de usar a chave secreta nela.
async function pessoaDaEmpresa(id: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("id, full_name, active").eq("id", id).maybeSingle();
  return data;
}

export async function adicionarPessoa(_: Resultado, form: FormData): Promise<Resultado> {
  const gestor = await exigirPerfil("gestor");
  if (!adminConfigurado()) return { erro: "Falta a chave SUPABASE_SECRET_KEY no servidor (ver docs/IMPLANTACAO.md)." };

  const nome = texto(form, "nome");
  const email = texto(form, "email").toLowerCase();
  const perfil = texto(form, "perfil");
  const senha = String(form.get("senha") ?? "");
  if (!nome || !email) return { erro: "Nome e e-mail são obrigatórios." };
  if (!PERFIS.includes(perfil)) return { erro: "Escolha o perfil." };
  if (senha.length < 8) return { erro: "A senha provisória precisa ter pelo menos 8 caracteres." };

  const admin = createAdminClient();
  const { data: criado, error } = await admin.auth.admin.createUser({ email, password: senha, email_confirm: true });
  if (error || !criado.user) {
    return { erro: error?.message.includes("already been registered") ? "Esse e-mail já tem login." : mensagemErro(error) };
  }

  // O perfil é gravado com o cliente do gestor: o RLS garante a empresa certa
  const supabase = await createClient();
  const { error: erroPerfil } = await supabase.from("profiles").insert({
    id: criado.user.id,
    organization_id: gestor.organizationId,
    full_name: nome,
    role: perfil,
  });
  if (erroPerfil) {
    await admin.auth.admin.deleteUser(criado.user.id); // não deixa login sem perfil
    return { erro: mensagemErro(erroPerfil) };
  }

  revalidatePath("/equipe");
  return { ok: `${nome} pode entrar com ${email} e a senha provisória. Peça para trocar no primeiro acesso.` };
}

export async function alternarAtivo(id: string, _: Resultado, form: FormData): Promise<Resultado> {
  const gestor = await exigirPerfil("gestor");
  if (id === gestor.id) return { erro: "Você não pode desativar o próprio acesso." };
  const pessoa = await pessoaDaEmpresa(id);
  if (!pessoa) return { erro: "Pessoa não encontrada." };

  const ativar = form.get("ativar") === "1";
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ active: ativar }).eq("id", id);
  if (error) return { erro: mensagemErro(error) };

  // Bloqueia também o login (se a chave secreta estiver configurada)
  if (adminConfigurado()) {
    await createAdminClient().auth.admin.updateUserById(id, { ban_duration: ativar ? "none" : "876000h" });
  }

  revalidatePath("/equipe");
  return { ok: ativar ? `${pessoa.full_name} reativado(a).` : `${pessoa.full_name} não consegue mais entrar.` };
}

export async function redefinirSenha(id: string, _: Resultado, form: FormData): Promise<Resultado> {
  await exigirPerfil("gestor");
  if (!adminConfigurado()) return { erro: "Falta a chave SUPABASE_SECRET_KEY no servidor." };
  const pessoa = await pessoaDaEmpresa(id);
  if (!pessoa) return { erro: "Pessoa não encontrada." };

  const senha = String(form.get("senha") ?? "");
  if (senha.length < 8) return { erro: "A senha precisa ter pelo menos 8 caracteres." };

  const { error } = await createAdminClient().auth.admin.updateUserById(id, { password: senha });
  if (error) return { erro: mensagemErro(error) };
  return { ok: `Senha de ${pessoa.full_name} trocada.` };
}
