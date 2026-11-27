"use client";

export default function Erro({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="cartao mx-auto max-w-md text-center">
      <h1 className="mb-2 text-lg font-bold">Algo deu errado</h1>
      <p className="mb-4 text-sm text-stone-600">
        {error.digest ? `Código do erro: ${error.digest}` : "Tente de novo em instantes."}
      </p>
      <button onClick={reset} className="botao-primario">Tentar de novo</button>
    </div>
  );
}
