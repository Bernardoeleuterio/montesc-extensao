"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { VENDAS_ATIVAS } from "@/lib/modulos";
import type { Perfil } from "@/lib/types";

const TODOS: { href: string; rotulo: string; perfis: Perfil[] }[] = [
  { href: "/", rotulo: "Início", perfis: ["gestor", "atendente"] },
  { href: "/vendas/nova", rotulo: "Nova venda", perfis: ["gestor", "atendente"] },
  { href: "/vendas", rotulo: "Vendas", perfis: ["gestor", "atendente"] },
  { href: "/os", rotulo: "Ordens de serviço", perfis: ["gestor", "eletricista"] },
  { href: "/produtos", rotulo: "Produtos", perfis: ["gestor", "atendente", "eletricista"] },
  { href: "/recebimento", rotulo: "Recebimento", perfis: ["gestor"] },
  { href: "/reposicao", rotulo: "Reposição", perfis: ["gestor", "atendente"] },
  { href: "/financeiro", rotulo: "Financeiro", perfis: ["gestor"] },
  { href: "/relatorios", rotulo: "Relatórios", perfis: ["gestor"] },
  { href: "/equipe", rotulo: "Equipe", perfis: ["gestor"] },
];

const LINKS = TODOS.filter((l) => VENDAS_ATIVAS || !l.href.startsWith("/vendas"));

function ativo(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  if (href === "/vendas") return pathname === "/vendas" || /^\/vendas\/(?!nova)/.test(pathname);
  return pathname === href || pathname.startsWith(href + "/");
}

export function Nav({ perfil }: { perfil: Perfil }) {
  const pathname = usePathname();
  return (
    <nav className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <ul className="flex gap-1 whitespace-nowrap">
        {LINKS.filter((l) => l.perfis.includes(perfil)).map((l) => (
          <li key={l.href}>
            <Link
              href={l.href}
              className={`block rounded-lg px-3 py-2 text-sm font-medium ${
                ativo(pathname, l.href)
                  ? "bg-marca text-white"
                  : "text-stone-700 hover:bg-stone-200/60"
              }`}
            >
              {l.rotulo}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
