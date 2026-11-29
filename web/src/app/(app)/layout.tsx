import Link from "next/link";
import { Nav } from "@/components/nav";
import { getUsuario } from "@/lib/auth";
import { PERFIS } from "@/lib/format";
import { sair } from "../login/actions";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const usuario = await getUsuario();

  return (
    <div className="min-h-screen">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-3">
          <div className="mb-2 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-marca font-black text-white">M</span>
              <span className="font-bold text-stone-900">Montesc</span>
            </div>
            <div className="flex items-center gap-3 text-sm">
              <Link href="/conta" className="hidden text-stone-600 hover:text-marca sm:inline">
                {usuario.nome} · <span className="text-stone-500">{PERFIS[usuario.perfil]}</span>
              </Link>
              <Link href="/conta" className="text-stone-600 hover:text-marca sm:hidden">Minha conta</Link>
              <form action={sair}>
                <button type="submit" className="text-stone-600 underline-offset-2 hover:text-marca hover:underline">
                  Sair
                </button>
              </form>
            </div>
          </div>
          <Nav perfil={usuario.perfil} />
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
