// Resultado padrão das Server Actions, mostrado pelo <FormAcao>.
export type Resultado = { ok?: string; erro?: string } | null;

// As mensagens das funções do banco já vêm em português e prontas para o
// usuário ("Estoque insuficiente de..."). Só traduz as técnicas.
export function mensagemErro(error: { message: string; code?: string } | null | undefined) {
  if (!error) return "Erro desconhecido.";
  const m = error.message ?? "";
  if (m.includes("row-level security")) return "Sem permissão para esta operação.";
  if (error.code === "23505" || m.includes("duplicate key")) return "Já existe um registro com esses dados (SKU ou código de barras repetido?).";
  if (m.includes("invalid input syntax")) return "Algum valor está em formato inválido.";
  if (m.includes("Failed to fetch") || m.includes("fetch failed")) return "Sem conexão com o servidor.";
  return m;
}

// Campos numéricos são <input type="number">, que o navegador já envia
// com ponto. O replace cobre quem digitar vírgula em campo de texto.
// Campo vazio vira NaN, para a validação acusar.
export function numero(form: FormData, campo: string): number {
  const bruto = String(form.get(campo) ?? "").trim().replace(",", ".");
  return bruto === "" ? NaN : Number(bruto);
}

export function texto(form: FormData, campo: string): string {
  return String(form.get(campo) ?? "").trim();
}
