import Link from "next/link";

export function Titulo({
  children,
  sub,
  acoes,
}: {
  children: React.ReactNode;
  sub?: React.ReactNode;
  acoes?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-stone-900">{children}</h1>
        {sub && <p className="mt-1 text-sm text-stone-600">{sub}</p>}
      </div>
      {acoes && <div className="flex flex-wrap gap-2">{acoes}</div>}
    </div>
  );
}

export function Voltar({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="mb-3 inline-block text-sm text-stone-600 hover:text-marca">
      ← {children}
    </Link>
  );
}

export function Vazio({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg border border-dashed border-stone-300 p-6 text-center text-sm text-stone-500">{children}</p>;
}

const CORES_STATUS: Record<string, string> = {
  aberta: "bg-sky-100 text-sky-800",
  fechada: "bg-emerald-100 text-emerald-800",
  cancelada: "bg-stone-200 text-stone-600",
  pendente: "bg-amber-100 text-amber-800",
  pago: "bg-emerald-100 text-emerald-800",
};

export function Selo({ status, children }: { status: string; children: React.ReactNode }) {
  return <span className={`selo ${CORES_STATUS[status] ?? "bg-stone-100 text-stone-700"}`}>{children}</span>;
}

export function SeloEstoque({ saldo, minimo }: { saldo: number; minimo: number }) {
  if (Number(saldo) <= 0) return <span className="selo bg-red-100 text-red-800">Sem estoque</span>;
  if (Number(minimo) > 0 && Number(saldo) <= Number(minimo))
    return <span className="selo bg-amber-100 text-amber-800">Repor</span>;
  return null;
}

export function ErroCarga({ mensagem }: { mensagem: string }) {
  return (
    <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
      Não foi possível carregar os dados: {mensagem}
    </p>
  );
}
