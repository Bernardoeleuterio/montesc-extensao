import "server-only";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL } from "./config";

// Chave secreta (sb_secret_... ou a service_role antiga). Ignora o RLS,
// por isso: só no servidor, nunca com NEXT_PUBLIC_, e só para o que o
// app não consegue fazer de outro jeito — criar login e trocar senha.
const SECRET = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

export function adminConfigurado() {
  return SECRET !== "" && SUPABASE_URL !== "";
}

export function createAdminClient() {
  return createClient(SUPABASE_URL, SECRET, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
