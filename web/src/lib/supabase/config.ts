// Lidas no build (NEXT_PUBLIC_*) — valem no servidor e no navegador.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
  "";

export function supabaseConfigurado() {
  return SUPABASE_URL !== "" && SUPABASE_KEY !== "";
}
