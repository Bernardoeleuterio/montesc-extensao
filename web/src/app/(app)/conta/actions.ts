"use server";

import { mensagemErro, type Resultado } from "@/lib/acoes";
import { getUsuario } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export async function trocarSenha(_: Resultado, form: FormData): Promise<Resultado> {
  await getUsuario();
  const senha = String(form.get("senha") ?? "");
  if (senha.length < 8) return { erro: "A senha precisa ter pelo menos 8 caracteres." };
  if (senha !== String(form.get("confirmacao") ?? "")) return { erro: "As duas senhas não são iguais." };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: senha });
  if (error) {
    return {
      erro: error.message.includes("different from the old")
        ? "A nova senha precisa ser diferente da atual."
        : mensagemErro(error),
    };
  }
  return { ok: "Senha trocada." };
}
