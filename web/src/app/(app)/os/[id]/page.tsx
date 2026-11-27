import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Selo, Titulo, Vazio, Voltar } from "@/components/ui";
import { exigirPerfil } from "@/lib/auth";
import { dataHora, dinheiro, quantidade, STATUS } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { Movimento, OrdemServico } from "@/lib/types";
import { cancelarOS, fecharOS, movimentarMaterial } from "../actions";

export const metadata: Metadata = { title: "Ordem de serviço" };

type MaterialOS = {
  id: string;
  nome: string;
  sku: string;
  unidade: string;
  retirado: number;
  devolvido: number;
  preco: number;
};

export default async function DetalheOS({ params }: PageProps<"/os/[id]">) {
  const { id } = await params;
  const usuario = await exigirPerfil("gestor", "eletricista");
  const supabase = await createClient();

  const [{ data: ordem }, { data: movimentos }, { data: produtos }] = await Promise.all([
    supabase.from("service_orders").select("*, clients(name, phone), profiles(full_name)").eq("id", id).maybeSingle(),
    supabase
      .from("stock_movements")
      .select("*, products(name, sku, unit_of_sale)")
      .eq("service_order_id", id)
      .order("id"),
    supabase
      .from("products")
      .select("id, sku, name, unit_of_sale, current_stock")
      .eq("active", true)
      .gt("current_stock", 0)
      .order("name"),
  ]);
  if (!ordem) notFound(); // inclui OS de outro eletricista: o RLS não devolve
  const os = ordem as OrdemServico;
  const movs = (movimentos ?? []) as Movimento[];

  // Material por produto: o que saiu, o que voltou, o que ficou na obra
  const material = new Map<string, MaterialOS>();
  for (const m of movs) {
    const atual = material.get(m.product_id) ?? {
      id: m.product_id,
      nome: m.products?.name ?? "",
      sku: m.products?.sku ?? "",
      unidade: m.products?.unit_of_sale ?? "",
      retirado: 0,
      devolvido: 0,
      preco: Number(m.unit_price ?? 0),
    };
    if (m.type === "servico") atual.retirado += -Number(m.quantity);
    if (m.type === "devolucao_servico") atual.devolvido += Number(m.quantity);
    material.set(m.product_id, atual);
  }
  const itens = [...material.values()];
  const naObra = itens.filter((i) => i.retirado - i.devolvido > 0);
  const materialEstimado = itens.reduce((s, i) => s + (i.retirado - i.devolvido) * i.preco, 0);

  const aberta = os.status === "aberta";
  const podeMexer = aberta && (usuario.perfil === "gestor" || os.assigned_to === usuario.id);
  const gestor = usuario.perfil === "gestor";

  return (
    <>
      <Voltar href="/os">Ordens de serviço</Voltar>
      <Titulo sub={`Aberta em ${dataHora(os.opened_at)}${os.profiles?.full_name ? ` · ${os.profiles.full_name}` : ""}`}
        acoes={<Selo status={os.status}>{STATUS[os.status]}</Selo>}>
        {os.clients?.name ?? "Ordem de serviço"}
      </Titulo>

      <div className="cartao mb-4 space-y-1 text-sm">
        <p><span className="text-stone-500">Serviço:</span> {os.description}</p>
        <p><span className="text-stone-500">Endereço:</span> {os.address}</p>
        {os.clients?.phone && (
          <p>
            <span className="text-stone-500">Telefone:</span>{" "}
            <a className="text-marca hover:underline" href={`tel:${os.clients.phone}`}>{os.clients.phone}</a>
          </p>
        )}
      </div>

      {os.status === "fechada" && (
        <div className="mb-4 grid gap-3 sm:grid-cols-3">
          <div className="cartao">
            <p className="text-sm text-stone-600">Mão de obra</p>
            <p className="text-xl font-bold">{dinheiro(os.labor_value)}</p>
          </div>
          <div className="cartao">
            <p className="text-sm text-stone-600">Material cobrado</p>
            <p className="text-xl font-bold">{dinheiro(os.material_billed)}</p>
            {gestor && <p className="text-xs text-stone-500">custo {dinheiro(os.material_cost)}</p>}
          </div>
          <div className="cartao">
            <p className="text-sm text-stone-600">Total do serviço</p>
            <p className="text-xl font-bold">{dinheiro(Number(os.labor_value) + Number(os.material_billed))}</p>
            <p className="text-xs text-stone-500">fechada em {dataHora(os.closed_at)}</p>
          </div>
        </div>
      )}

      <section className="cartao mb-4 overflow-x-auto">
        <h2 className="mb-3 font-semibold">Material</h2>
        {itens.length === 0 ? (
          <Vazio>Nenhum material retirado para esta OS.</Vazio>
        ) : (
          <table className="tabela">
            <thead>
              <tr>
                <th>Produto</th>
                <th className="text-right">Saiu</th>
                <th className="text-right">Voltou</th>
                <th className="text-right">Na obra</th>
              </tr>
            </thead>
            <tbody>
              {itens.map((i) => (
                <tr key={i.id}>
                  <td>
                    {i.nome}
                    <div className="text-xs text-stone-500">{i.sku}</div>
                  </td>
                  <td className="text-right whitespace-nowrap">{quantidade(i.retirado, i.unidade)}</td>
                  <td className="text-right whitespace-nowrap">{quantidade(i.devolvido, i.unidade)}</td>
                  <td className="text-right whitespace-nowrap font-medium">{quantidade(i.retirado - i.devolvido, i.unidade)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {aberta && itens.length > 0 && (
          <p className="mt-2 text-xs text-stone-500">Material na obra, a preço de hoje: {dinheiro(materialEstimado)}. O valor final é calculado ao fechar.</p>
        )}
      </section>

      {podeMexer && (
        <div className="mb-4 grid gap-4 md:grid-cols-2">
          <FormAcao acao={movimentarMaterial.bind(null, os.id, false)} className="cartao space-y-3" limparAoConcluir>
            <h2 className="font-semibold">Retirar material</h2>
            <select name="product_id" required className="campo" defaultValue="">
              <option value="" disabled>Produto…</option>
              {(produtos ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {quantidade(p.current_stock, p.unit_of_sale)}
                </option>
              ))}
            </select>
            <input name="quantidade" type="number" step="0.001" min="0.001" required placeholder="Quantidade" className="campo" />
            <BotaoEnviar>Registrar retirada</BotaoEnviar>
          </FormAcao>

          <FormAcao acao={movimentarMaterial.bind(null, os.id, true)} className="cartao space-y-3" limparAoConcluir>
            <h2 className="font-semibold">Devolver sobra</h2>
            {naObra.length === 0 ? (
              <p className="text-sm text-stone-500">Nada para devolver.</p>
            ) : (
              <>
                <select name="product_id" required className="campo" defaultValue="">
                  <option value="" disabled>Produto…</option>
                  {naObra.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.nome} — até {quantidade(i.retirado - i.devolvido, i.unidade)}
                    </option>
                  ))}
                </select>
                <input name="quantidade" type="number" step="0.001" min="0.001" required placeholder="Quantidade" className="campo" />
                <BotaoEnviar variante="secundario">Registrar devolução</BotaoEnviar>
              </>
            )}
          </FormAcao>
        </div>
      )}

      {podeMexer && (
        <FormAcao acao={fecharOS.bind(null, os.id)} className="cartao mb-4 max-w-lg space-y-3">
          <h2 className="font-semibold">Fechar ordem de serviço</h2>
          <p className="text-sm text-stone-600">
            Devolva as sobras antes. Ao fechar, o material que ficou na obra vira custo do serviço e é gerado o valor a receber.
          </p>
          <div>
            <label className="rotulo" htmlFor="mao_de_obra">Mão de obra (R$)</label>
            <input id="mao_de_obra" name="mao_de_obra" type="number" step="0.01" min="0" required className="campo" />
          </div>
          <BotaoEnviar>Fechar OS</BotaoEnviar>
        </FormAcao>
      )}

      {gestor && aberta && (
        <FormAcao acao={cancelarOS.bind(null, os.id)} className="max-w-lg">
          <BotaoEnviar variante="perigo">Cancelar OS</BotaoEnviar>
          <p className="mt-1 text-xs text-stone-500">Só é possível depois que todo o material retirado voltar ao estoque.</p>
        </FormAcao>
      )}
    </>
  );
}
