import type { Metadata } from "next";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Titulo, Voltar } from "@/components/ui";
import { exigirPerfil } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { criarOS } from "../actions";

export const metadata: Metadata = { title: "Nova OS" };

export default async function NovaOS() {
  await exigirPerfil("gestor");
  const supabase = await createClient();
  const [{ data: clientes }, { data: eletricistas }] = await Promise.all([
    supabase.from("clients").select("id, name, phone").is("anonymized_at", null).order("name"),
    supabase.from("profiles").select("id, full_name").eq("role", "eletricista").eq("active", true).order("full_name"),
  ]);

  return (
    <>
      <Voltar href="/os">Ordens de serviço</Voltar>
      <Titulo sub="O eletricista escolhido vê a OS no celular e registra o material por lá.">Nova ordem de serviço</Titulo>

      <FormAcao acao={criarOS} className="cartao max-w-3xl space-y-5">
        <fieldset className="space-y-3">
          <legend className="mb-2 font-semibold">Cliente</legend>
          <div>
            <label className="rotulo" htmlFor="client_id">Cliente já cadastrado</label>
            <select id="client_id" name="client_id" className="campo" defaultValue="">
              <option value="">— cadastrar novo abaixo —</option>
              {(clientes ?? []).map((c) => (
                <option key={c.id} value={c.id}>{c.name}{c.phone ? ` · ${c.phone}` : ""}</option>
              ))}
            </select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="rotulo" htmlFor="cliente_nome">Novo cliente: nome</label>
              <input id="cliente_nome" name="cliente_nome" className="campo" />
            </div>
            <div>
              <label className="rotulo" htmlFor="cliente_telefone">Telefone</label>
              <input id="cliente_telefone" name="cliente_telefone" type="tel" className="campo" />
            </div>
          </div>
          <p className="text-xs text-stone-500">LGPD: só o necessário para o atendimento. CPF/CNPJ não é pedido aqui.</p>
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="mb-2 font-semibold">Serviço</legend>
          <div>
            <label className="rotulo" htmlFor="address">Endereço da obra</label>
            <input id="address" name="address" required className="campo" />
          </div>
          <div>
            <label className="rotulo" htmlFor="description">O que será feito</label>
            <textarea id="description" name="description" required rows={3} className="campo" placeholder="Troca do quadro de distribuição e 3 tomadas 20 A na cozinha" />
          </div>
          <div>
            <label className="rotulo" htmlFor="assigned_to">Eletricista responsável</label>
            <select id="assigned_to" name="assigned_to" required className="campo" defaultValue="">
              <option value="" disabled>Escolha…</option>
              {(eletricistas ?? []).map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
            </select>
            {(eletricistas ?? []).length === 0 && (
              <p className="mt-1 text-xs text-amber-700">Nenhum eletricista cadastrado. Crie o usuário e o perfil antes.</p>
            )}
          </div>
        </fieldset>

        <BotaoEnviar>Abrir ordem de serviço</BotaoEnviar>
      </FormAcao>
    </>
  );
}
