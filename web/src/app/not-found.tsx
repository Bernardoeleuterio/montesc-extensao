import Link from "next/link";

export default function NaoEncontrado() {
  return (
    <main className="mx-auto max-w-md px-4 py-16 text-center">
      <h1 className="mb-2 text-xl font-bold">Não encontrado</h1>
      <p className="mb-6 text-sm text-stone-600">
        O registro não existe ou você não tem acesso a ele.
      </p>
      <Link href="/" className="botao-primario">Voltar ao início</Link>
    </main>
  );
}
