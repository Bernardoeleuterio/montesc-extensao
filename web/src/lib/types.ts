// Formato das linhas que as telas usam (espelha supabase/migrations).

export type Perfil = "gestor" | "atendente" | "eletricista";
export type FormaPagamento = "pix" | "dinheiro" | "debito" | "credito";
export type TipoMovimento =
  | "entrada"
  | "venda"
  | "estorno_venda"
  | "servico"
  | "devolucao_servico"
  | "perda"
  | "devolucao_fornecedor"
  | "ajuste";

export interface Usuario {
  id: string;
  email: string;
  nome: string;
  perfil: Perfil;
  organizationId: string;
}

export interface Categoria {
  id: string;
  name: string;
}

export interface Fornecedor {
  id: string;
  name: string;
}

export interface Produto {
  id: string;
  sku: string;
  name: string;
  category_id: string | null;
  unit_of_sale: string;
  unit_of_purchase: string;
  conversion_factor: number;
  average_cost: number;
  sale_price: number;
  current_stock: number;
  min_stock: number;
  active: boolean;
  categories?: { name: string } | null;
}

export interface Movimento {
  id: number;
  type: TipoMovimento;
  quantity: number;
  unit_cost: number | null;
  unit_price: number | null;
  reason: string | null;
  created_at: string;
  sale_id: string | null;
  service_order_id: string | null;
  product_id: string;
  products?: { name: string; sku: string; unit_of_sale: string } | null;
  suppliers?: { name: string } | null;
}

export interface Venda {
  id: string;
  status: "aberta" | "fechada" | "cancelada";
  payment_method: FormaPagamento | null;
  total: number;
  cancel_reason: string | null;
  created_at: string;
  closed_at: string | null;
  canceled_at: string | null;
}

export interface ItemVenda {
  id: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
  products: { name: string; sku: string; unit_of_sale: string } | null;
}

export interface OrdemServico {
  id: string;
  status: "aberta" | "fechada" | "cancelada";
  address: string;
  description: string;
  labor_value: number;
  material_cost: number;
  material_billed: number;
  opened_at: string;
  closed_at: string | null;
  assigned_to: string | null;
  clients: { name: string; phone: string | null } | null;
  profiles: { full_name: string } | null;
}

export interface ItemReposicao {
  id: string;
  sku: string;
  name: string;
  categoria: string | null;
  unit_of_sale: string;
  current_stock: number;
  min_stock: number;
  falta: number;
}
