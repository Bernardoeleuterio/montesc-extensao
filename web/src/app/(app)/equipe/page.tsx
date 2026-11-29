import type { Metadata } from "next";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Titulo } from "@/components/ui";
import { exigirPerfil } from "@/lib/auth";
import { PERFIS } from "@/lib/format";
import { adminConfigurado, createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { Perfil } from "@/lib/types";
import { adicionarPessoa, alternarAtivo, redefinirSenha } from "./actions";

export const metadata: Metadata = { title: "Equipe" };

type Pessoa = { id: string; full_name: string; role: Perfil; active: boolean };

export default async function Equipe() {
  const gestor = await exigirPerfil("gestor");
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("id, full_name, role, active").order("full_name");
  const pessoas = (data ?? []) as Pessoa[];

  // e-mails ficam no Supabase Auth; só dá para ler com a chave secreta
  const emails = new Map<string, string>();
  if (adminConfigurado()) {
    const { data: lista } = await createAdminClient().auth.admin.listUsers({ perPage: 1000 });
    lista?.users.forEach((u) => emails.set(u.id, u.email ?? ""));
  }

  return (
    <>
      <Titulo sub="Quem usa o sistema e com qual perfil. Ninguém consegue criar conta sozinho: o acesso nasce aqui.">Equipe</Titulo>

      {!adminConfigurado() && (
        <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Para cadastrar pessoas por aqui, configure a variável <code>SUPABASE_SECRET_KEY</code> no servidor
          (passo a passo em <code>docs/IMPLANTACAO.md</code>). A lista abaixo funciona sem ela.
        </p>
      )}

      <div className="cartao mb-6 overflow-x-auto p-0 sm:p-0">
        <table className="tabela">
          <thead>
            <tr>
              <th>Pessoa</th>
              <th>Perfil</th>
              <th>Situação</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {pessoas.map((p) => (
              <tr key={p.id} className={p.active ? "" : "opacity-60"}>
                <td>
                  {p.full_name}
                  {p.id === gestor.id && <span className="text-xs text-stone-500"> (você)</span>}
                  {emails.get(p.id) && <div className="text-xs text-stone-500">{emails.get(p.id)}</div>}
                </td>
                <td>{PERFIS[p.role]}</td>
                <td>{p.active ? "Ativo" : "Desativado"}</td>
                <td>
                  {p.id !== gestor.id && (
                    <div className="flex flex-wrap items-start gap-2">
                      <FormAcao acao={alternarAtivo.bind(null, p.id)}>
                        <input type="hidden" name="ativar" value={p.active ? "0" : "1"} />
                        <BotaoEnviar variante={p.active ? "perigo" : "secundario"} className="py-1">
                          {p.active ? "Desativar" : "Reativar"}
                        </BotaoEnviar>
                      </FormAcao>
                      {adminConfigurado() && p.active && (
                        <FormAcao acao={redefinirSenha.bind(null, p.id)} className="flex gap-1" limparAoConcluir>
                          <input name="senha" type="text" minLength={8} required placeholder="Nova senha" aria-label={`Nova senha de ${p.full_name}`} className="campo w-36 py-1 text-sm" />
                          <BotaoEnviar variante="secundario" className="py-1">Trocar senha</BotaoEnviar>
                        </FormAcao>
                      )}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {adminConfigurado() && (
        <FormAcao acao={adicionarPessoa} className="cartao grid max-w-3xl gap-3 sm:grid-cols-2" limparAoConcluir>
          <h2 className="font-semibold sm:col-span-2">Adicionar pessoa</h2>
          <div>
            <label className="rotulo" htmlFor="nome">Nome</label>
            <input id="nome" name="nome" required className="campo" />
          </div>
          <div>
            <label className="rotulo" htmlFor="email">E-mail (é o login)</label>
            <input id="email" name="email" type="email" required className="campo" />
          </div>
          <div>
            <label className="rotulo" htmlFor="perfil">Perfil</label>
            <select id="perfil" name="perfil" defaultValue="atendente" className="campo">
              <option value="atendente">Atendente — balcão</option>
              <option value="eletricista">Eletricista — ordens de serviço</option>
              <option value="gestor">Gestor — acesso total</option>
            </select>
          </div>
          <div>
            <label className="rotulo" htmlFor="senha">Senha provisória</label>
            <input id="senha" name="senha" type="text" minLength={8} required className="campo" />
          </div>
          <div className="sm:col-span-2">
            <BotaoEnviar>Criar acesso</BotaoEnviar>
          </div>
        </FormAcao>
      )}
    </>
  );
}
