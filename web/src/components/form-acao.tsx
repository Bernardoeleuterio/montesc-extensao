"use client";

import { createContext, startTransition, use, useActionState, useEffect, useRef } from "react";
import type { Resultado } from "@/lib/acoes";

type Acao = (anterior: Resultado, form: FormData) => Promise<Resultado>;

const Pendente = createContext(false);

// Formulário ligado a uma Server Action, com mensagem de sucesso/erro.
// Envia por onSubmit (e não por action=) para o React NÃO limpar os campos
// quando dá erro — o usuário corrige em vez de digitar tudo de novo.
export function FormAcao({
  acao,
  children,
  className,
  limparAoConcluir = false,
  aoConcluir,
}: {
  acao: Acao;
  children: React.ReactNode;
  className?: string;
  limparAoConcluir?: boolean;
  aoConcluir?: () => void;
}) {
  const [estado, despachar, pendente] = useActionState(acao, null);
  const ref = useRef<HTMLFormElement>(null);
  const tratado = useRef<Resultado>(null);

  // Cada envio devolve um objeto novo: reage uma vez por envio.
  useEffect(() => {
    if (!estado || estado === tratado.current) return;
    tratado.current = estado;
    if (estado.ok) {
      if (limparAoConcluir) ref.current?.reset();
      aoConcluir?.();
    }
  }, [estado, limparAoConcluir, aoConcluir]);

  return (
    <form
      ref={ref}
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        const dados = new FormData(e.currentTarget);
        startTransition(() => despachar(dados));
      }}
    >
      <Pendente value={pendente}>{children}</Pendente>
      <Mensagem estado={estado} />
    </form>
  );
}

export function Mensagem({ estado }: { estado: Resultado }) {
  if (!estado?.ok && !estado?.erro) return null;
  return (
    <p
      role={estado.erro ? "alert" : "status"}
      className={`mt-3 rounded-lg px-3 py-2 text-sm ${
        estado.erro ? "bg-red-50 text-red-800" : "bg-emerald-50 text-emerald-800"
      }`}
    >
      {estado.erro ?? estado.ok}
    </p>
  );
}

export function BotaoEnviar({
  children,
  variante = "primario",
  className = "",
}: {
  children: React.ReactNode;
  variante?: "primario" | "secundario" | "perigo";
  className?: string;
}) {
  const pendente = use(Pendente);
  const estilo =
    variante === "primario" ? "botao-primario" : variante === "perigo" ? "botao-perigo" : "botao-secundario";
  return (
    <button type="submit" disabled={pendente} className={`${estilo} ${className}`}>
      {pendente ? "Salvando…" : children}
    </button>
  );
}
