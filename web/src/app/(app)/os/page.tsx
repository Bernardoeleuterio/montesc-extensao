import type { Metadata } from "next";
import Link from "next/link";
import { ErroCarga, Selo, Titulo, Vazio } from "@/components/ui";
import { exigirPerfil } from "@/lib/auth";
import { dataHora, STATUS } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { OrdemServico } from "@/lib/types";

export const metadata: Metadata = { title: "Ordens de serviço" };

export default async function ListaOS({ searchParams }: PageProps<"/os">) {
  const usuario = await exigirPerfil("gestor", "eletricista");
  const { status } = await searchParams;
  const filtro = typeof status === "string" && status in STATUS ? status : status === "todas" ? "" : "aberta";

  const supabase = await createClient();
  // O RLS já limita o eletricista às OS atribuídas a ele
  let consulta = supabase
    .from("service_orders")
    .select("*, clients(name, phone), profiles(full_name)")
    .order("opened_at", { ascending: false })
    .limit(100);
  if (filtro) consulta = consulta.eq("status", filtro);
  const { data, error } = await consulta;
  const ordens = (data ?? []) as OrdemServico[];

  return (
    <>
      <Titulo
        sub={usuario.perfil === "eletricista" ? "Ordens atribuídas a você." : "Instalações e o material de cada uma."}
        acoes={usuario.perfil === "gestor" && <Link href="/os/nova" className="botao-primario">Nova OS</Link>}
      >
        {usuario.perfil === "eletricista" ? "Minhas ordens de serviço" : "Ordens de serviço"}
      </Titulo>

      <div className="mb-4 flex flex-wrap gap-2 text-sm">
        {[["aberta", "Abertas"], ["fechada", "Fechadas"], ["cancelada", "Canceladas"], ["todas", "Todas"]].map(([v, r]) => (
          <Link
            key={v}
            href={`/os?status=${v}`}
            className={`rounded-full px-3 py-1 ${(filtro || "todas") === v ? "bg-stone-800 text-white" : "bg-white text-stone-700 ring-1 ring-stone-200"}`}
          >
            {r}
          </Link>
        ))}
      </div>

      {error && <ErroCarga mensagem={error.message} />}
      {!error && ordens.length === 0 && <Vazio>Nenhuma ordem de serviço aqui.</Vazio>}

      <ul className="grid gap-3 sm:grid-cols-2">
        {ordens.map((os) => (
          <li key={os.id}>
            <Link href={`/os/${os.id}`} className="cartao block transition-colors hover:border-marca">
              <div className="mb-1 flex items-start justify-between gap-2">
                <p className="font-semibold">{os.clients?.name ?? "Cliente"}</p>
                <Selo status={os.status}>{STATUS[os.status]}</Selo>
              </div>
              <p className="text-sm text-stone-700">{os.description}</p>
              <p className="mt-1 text-sm text-stone-500">{os.address}</p>
              <p className="mt-2 text-xs text-stone-500">
                Aberta em {dataHora(os.opened_at)}
                {usuario.perfil === "gestor" && os.profiles?.full_name && ` · ${os.profiles.full_name}`}
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
