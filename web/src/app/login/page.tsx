import type { Metadata } from "next";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { supabaseConfigurado } from "@/lib/supabase/config";
import { entrar, sair } from "./actions";

export const metadata: Metadata = { title: "Entrar" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { erro } = await searchParams;

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-marca text-xl font-black text-white">
            M
          </div>
          <h1 className="text-xl font-bold text-stone-900">Eletro Comercial Montesc</h1>
          <p className="text-sm text-stone-600">Estoque, vendas e ordens de serviço</p>
        </div>

        {!supabaseConfigurado() && (
          <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Supabase não configurado. Preencha o arquivo <code>.env.local</code> (veja <code>.env.example</code>).
          </p>
        )}
        {erro === "sem-perfil" && (
          <div className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Seu usuário ainda não tem perfil ativo. Peça ao gestor para liberar o acesso.
            <form action={sair} className="mt-2">
              <button type="submit" className="font-semibold underline">Sair e entrar com outro usuário</button>
            </form>
          </div>
        )}

        <FormAcao acao={entrar} className="cartao space-y-4">
          <div>
            <label htmlFor="email" className="rotulo">E-mail</label>
            <input id="email" name="email" type="email" autoComplete="username" required className="campo" />
          </div>
          <div>
            <label htmlFor="senha" className="rotulo">Senha</label>
            <input id="senha" name="senha" type="password" autoComplete="current-password" required className="campo" />
          </div>
          <BotaoEnviar className="w-full">Entrar</BotaoEnviar>
        </FormAcao>
      </div>
    </main>
  );
}
