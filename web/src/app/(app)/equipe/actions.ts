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

  try {
    const admin = createAdminClient();
    let userId: string;
    let novo = true;

    const { data: criado, error } = await admin.auth.admin.createUser({ email, password: senha, email_confirm: true });
    if (error?.code === "email_exists" || error?.message.includes("already been registered")) {
      // O login já existe (ex.: criado direto no painel do Supabase). Se ainda
      // não tem perfil em nenhuma empresa, aproveita esse login em vez de travar.
      const existente = await buscarPorEmail(email);
      if (!existente) return { erro: "Esse e-mail já tem login." };
      const { data: perfil } = await admin.from("profiles").select("id").eq("id", existente).maybeSingle();
      if (perfil) return { erro: "Esse e-mail já tem login." };
      const { error: erroSenha } = await admin.auth.admin.updateUserById(existente, { password: senha, email_confirm: true });
      if (erroSenha) return { erro: mensagemErro(erroSenha) };
      userId = existente;
      novo = false;
    } else if (error || !criado.user) {
      return { erro: mensagemErro(error) };
    } else {
      userId = criado.user.id;
    }

    // O perfil é gravado com o cliente do gestor: o RLS garante a empresa certa
    const supabase = await createClient();
    const { error: erroPerfil } = await supabase.from("profiles").insert({
      id: userId,
      organization_id: gestor.organizationId,
      full_name: nome,
      role: perfil,
    });
    if (erroPerfil) {
      if (novo) await admin.auth.admin.deleteUser(userId); // não deixa login sem perfil
      return { erro: mensagemErro(erroPerfil) };
    }
  } catch (e) {
    return { erro: e instanceof Error ? mensagemErro(e) : "Não foi possível criar o acesso. Tente de novo." };
  }

  revalidatePath("/equipe");
  return { ok: `${nome} pode entrar com ${email} e a senha provisória. Peça para trocar no primeiro acesso.` };
}

async function buscarPorEmail(email: string): Promise<string | null> {
  const admin = createAdminClient();
  for (let page = 1; page <= 10; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error || !data) return null;
    const achou = data.users.find((u) => u.email?.toLowerCase() === email);
    if (achou) return achou.id;
    if (data.users.length < 200) return null;
  }
  return null;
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
