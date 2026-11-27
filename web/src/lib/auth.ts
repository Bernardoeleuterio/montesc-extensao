import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";
import type { Perfil, Usuario } from "./types";

// Usuário logado + perfil da tabela profiles. cache(): uma consulta por
// requisição, mesmo que layout e página chamem.
export const getUsuario = cache(async (): Promise<Usuario> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: perfil } = await supabase
    .from("profiles")
    .select("full_name, role, organization_id, active")
    .eq("id", user.id)
    .maybeSingle();

  if (!perfil || !perfil.active) redirect("/login?erro=sem-perfil");

  return {
    id: user.id,
    email: user.email ?? "",
    nome: perfil.full_name,
    perfil: perfil.role,
    organizationId: perfil.organization_id,
  };
});

// Barra a página para quem não tem o perfil. O banco barra de novo (RLS),
// isto aqui é só para não mostrar tela que não vai funcionar.
export async function exigirPerfil(...perfis: Perfil[]) {
  const usuario = await getUsuario();
  if (!perfis.includes(usuario.perfil)) redirect("/");
  return usuario;
}
