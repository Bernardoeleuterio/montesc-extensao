// Lê o CSV que o Excel salva (separador ; no Brasil, ou ,), aceita vírgula
// decimal e nomes de coluna/unidade do jeito que a pessoa escreve.

export type LinhaImportacao = {
  sku: string;
  nome: string;
  categoria: string;
  unidade_venda: string;
  unidade_compra: string;
  fator: string;
  preco: string;
  estoque_minimo: string;
  estoque_inicial: string;
  custo_unitario: string;
  codigo_barras: string;
};

const COLUNAS: Record<string, keyof LinhaImportacao> = {
  sku: "sku", codigo: "sku", cod: "sku", referencia: "sku",
  nome: "nome", produto: "nome", descricao: "nome",
  categoria: "categoria", grupo: "categoria",
  unidade: "unidade_venda", unidade_venda: "unidade_venda", und: "unidade_venda", un: "unidade_venda",
  unidade_compra: "unidade_compra",
  fator: "fator", fator_conversao: "fator", conversao: "fator",
  preco: "preco", preco_venda: "preco", valor: "preco",
  estoque_minimo: "estoque_minimo", minimo: "estoque_minimo",
  estoque: "estoque_inicial", estoque_inicial: "estoque_inicial", saldo: "estoque_inicial", quantidade: "estoque_inicial",
  custo: "custo_unitario", custo_unitario: "custo_unitario",
  codigo_barras: "codigo_barras", ean: "codigo_barras", barras: "codigo_barras",
};

const UNIDADES: Record<string, string> = {
  un: "un", und: "un", unid: "un", unidade: "un", pc: "pc", peca: "pc", pca: "pc",
  m: "m", mt: "m", mts: "m", metro: "m", metros: "m",
  rolo: "rolo", rl: "rolo", cx: "cx", caixa: "cx", kg: "kg", quilo: "kg",
};

const limpar = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim().replace(/[\s.-]+/g, "_");

// Divide uma linha respeitando aspas ("Cabo 2,5 mm²";...)
function dividir(linha: string, sep: string) {
  const campos: string[] = [];
  let atual = "", aspas = false;
  for (let i = 0; i < linha.length; i++) {
    const c = linha[i];
    if (c === '"') {
      if (aspas && linha[i + 1] === '"') { atual += '"'; i++; } else aspas = !aspas;
    } else if (c === sep && !aspas) { campos.push(atual); atual = ""; }
    else atual += c;
  }
  campos.push(atual);
  return campos.map((c) => c.trim());
}

// "1.234,56" → "1234.56"; "6,9" → "6.9"; "6.90" fica
function numero(s: string) {
  const t = s.replace(/[R$\s]/g, "");
  if (!t) return "";
  if (t.includes(",")) return t.replace(/\./g, "").replace(",", ".");
  return t;
}

export function lerPlanilha(texto: string): { linhas: LinhaImportacao[]; erros: string[] } {
  const brutas = texto.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim() !== "");
  if (brutas.length < 2) return { linhas: [], erros: ["A planilha precisa de um cabeçalho e pelo menos uma linha."] };

  const sep = (brutas[0].match(/;/g)?.length ?? 0) >= (brutas[0].match(/,/g)?.length ?? 0) ? ";" : ",";
  const cabecalho = dividir(brutas[0], sep).map((c) => COLUNAS[limpar(c)]);
  const erros: string[] = [];
  if (!cabecalho.includes("sku") || !cabecalho.includes("nome") || !cabecalho.includes("preco")) {
    erros.push("O cabeçalho precisa ter pelo menos as colunas sku, nome e preco (veja o modelo).");
    return { linhas: [], erros };
  }

  const linhas = brutas.slice(1).map((bruta, i) => {
    const valores = dividir(bruta, sep);
    const l: LinhaImportacao = {
      sku: "", nome: "", categoria: "", unidade_venda: "", unidade_compra: "", fator: "",
      preco: "", estoque_minimo: "", estoque_inicial: "", custo_unitario: "", codigo_barras: "",
    };
    cabecalho.forEach((col, j) => { if (col) l[col] = valores[j] ?? ""; });

    for (const k of ["fator", "preco", "estoque_minimo", "estoque_inicial", "custo_unitario"] as const) l[k] = numero(l[k]);
    for (const k of ["unidade_venda", "unidade_compra"] as const) {
      if (!l[k]) continue;
      const u = UNIDADES[limpar(l[k])];
      if (u) l[k] = u;
      else erros.push(`Linha ${i + 2}: unidade "${l[k]}" não reconhecida (use un, m, rolo, cx, pc ou kg).`);
    }
    if (!l.sku || !l.nome) erros.push(`Linha ${i + 2}: falta SKU ou nome.`);
    if (l.preco && isNaN(Number(l.preco))) erros.push(`Linha ${i + 2}: preço "${l.preco}" não é número.`);
    return l;
  });

  return { linhas, erros };
}
