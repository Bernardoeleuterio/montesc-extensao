import type { Metadata } from "next";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Titulo } from "@/components/ui";
import { getUsuario } from "@/lib/auth";
import { PERFIS } from "@/lib/format";
import { trocarSenha } from "./actions";

export const metadata: Metadata = { title: "Minha conta" };

export default async function Conta() {
  const usuario = await getUsuario();
  return (
    <>
      <Titulo sub={`${usuario.email} · ${PERFIS[usuario.perfil]}`}>{usuario.nome}</Titulo>
      <FormAcao acao={trocarSenha} className="cartao max-w-md space-y-3" limparAoConcluir>
        <h2 className="font-semibold">Trocar senha</h2>
        <div>
          <label className="rotulo" htmlFor="senha">Nova senha</label>
          <input id="senha" name="senha" type="password" minLength={8} required autoComplete="new-password" className="campo" />
        </div>
        <div>
          <label className="rotulo" htmlFor="confirmacao">Repita a nova senha</label>
          <input id="confirmacao" name="confirmacao" type="password" minLength={8} required autoComplete="new-password" className="campo" />
        </div>
        <BotaoEnviar>Salvar nova senha</BotaoEnviar>
      </FormAcao>
    </>
  );
}
