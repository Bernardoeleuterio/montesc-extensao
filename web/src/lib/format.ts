import type { FormaPagamento, Perfil, TipoMovimento } from "./types";

const FUSO = "America/Sao_Paulo";

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export function dinheiro(valor: number | string | null | undefined) {
  return brl.format(Number(valor ?? 0));
}

const num = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 });
export function quantidade(valor: number | string | null | undefined, unidade?: string) {
  const n = num.format(Number(valor ?? 0));
  return unidade ? `${n} ${unidade}` : n;
}

export function dataHora(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: FUSO,
  }).format(new Date(iso));
}

// Início do dia de hoje em São Paulo, em ISO (para filtrar "vendas de hoje")
export function inicioDeHoje() {
  const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: FUSO }).format(new Date());
  return new Date(`${hoje}T00:00:00-03:00`).toISOString();
}

export const UNIDADES: Record<string, string> = {
  un: "unidade",
  m: "metro",
  rolo: "rolo",
  cx: "caixa",
  pc: "peça",
  kg: "quilo",
};

export const PERFIS: Record<Perfil, string> = {
  gestor: "Gestor",
  atendente: "Atendente",
  eletricista: "Eletricista",
};

export const PAGAMENTOS: Record<FormaPagamento, string> = {
  pix: "Pix",
  dinheiro: "Dinheiro",
  debito: "Débito",
  credito: "Crédito",
};

export const MOVIMENTOS: Record<TipoMovimento, string> = {
  entrada: "Entrada",
  venda: "Venda",
  estorno_venda: "Estorno de venda",
  servico: "Saída para OS",
  devolucao_servico: "Devolução de OS",
  perda: "Perda",
  devolucao_fornecedor: "Devolução ao fornecedor",
  ajuste: "Ajuste de inventário",
};

export const STATUS: Record<string, string> = {
  aberta: "Aberta",
  fechada: "Fechada",
  cancelada: "Cancelada",
};
