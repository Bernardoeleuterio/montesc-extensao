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

export function data(iso: string | null | undefined) {
  if (!iso) return "—";
  // datas puras (AAAA-MM-DD) não passam por fuso, senão "voltam" um dia
  const [a, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
}

export function hojeSP() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: FUSO }).format(new Date());
}

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho",
  "agosto", "setembro", "outubro", "novembro", "dezembro"];

// "2026-11" → período do mês, rótulo e vizinhos
export function mes(param: unknown) {
  const atual = hojeSP().slice(0, 7);
  const valor = typeof param === "string" && /^\d{4}-\d{2}$/.test(param) ? param : atual;
  const [a, m] = valor.split("-").map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const pad = (n: number) => String(n).padStart(2, "0");
  const mover = (delta: number) => {
    const d = new Date(Date.UTC(a, m - 1 + delta, 1));
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
  };
  return {
    valor,
    inicio: `${a}-${pad(m)}-01`,
    fim: `${a}-${pad(m)}-${pad(ultimo)}`,
    rotulo: `${MESES[m - 1]} de ${a}`,
    anterior: mover(-1),
    proximo: mover(1),
    ehAtual: valor === atual,
  };
}

// Categorias sugeridas. "Compra de mercadoria" e "Impostos" têm tratamento
// especial no DRE (ver migração financeiro).
export const CATEGORIAS_DESPESA = [
  "Compra de mercadoria",
  "Aluguel",
  "Energia, água e internet",
  "Salários e pró-labore",
  "Impostos",
  "Combustível e veículo",
  "Ferramentas e manutenção",
  "Contador e taxas",
  "Outras despesas",
];

export const CATEGORIAS_RECEITA = ["Serviço avulso", "Venda a prazo", "Outras receitas"];
