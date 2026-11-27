import Link from "next/link";

const ABAS = [
  { href: "/financeiro", rotulo: "Contas" },
  { href: "/financeiro/fluxo", rotulo: "Fluxo de caixa" },
  { href: "/financeiro/dre", rotulo: "DRE" },
];

export function AbasFinanceiro({ atual }: { atual: string }) {
  return (
    <div className="mb-5 flex gap-1 border-b border-stone-200">
      {ABAS.map((a) => (
        <Link
          key={a.href}
          href={a.href}
          className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${
            atual === a.href ? "border-marca text-marca" : "border-transparent text-stone-600 hover:text-stone-900"
          }`}
        >
          {a.rotulo}
        </Link>
      ))}
    </div>
  );
}

// Navegação de mês: ← outubro de 2026 →
export function SeletorMes({
  base,
  rotulo,
  anterior,
  proximo,
}: {
  base: string;
  rotulo: string;
  anterior: string;
  proximo: string;
}) {
  return (
    <div className="mb-5 flex items-center gap-3">
      <Link href={`${base}?mes=${anterior}`} className="botao-secundario px-3" aria-label="Mês anterior">←</Link>
      <span className="min-w-40 text-center font-semibold capitalize">{rotulo}</span>
      <Link href={`${base}?mes=${proximo}`} className="botao-secundario px-3" aria-label="Próximo mês">→</Link>
    </div>
  );
}
