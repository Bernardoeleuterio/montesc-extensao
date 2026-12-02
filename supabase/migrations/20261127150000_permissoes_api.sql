-- =====================================================================
-- Migração 6 — Quem pode chamar o quê pela API
--
-- No Supabase, toda função nova em public nasce executável por anon
-- e authenticated (privilégio padrão do projeto). Aqui fecha tudo e
-- libera só o necessário:
--   • authenticated: as funções de negócio que o app chama via rpc()
--     e os atalhos usados dentro das políticas de RLS
--   • anon (visitante sem login): nada
-- Funções de trigger não precisam de EXECUTE para disparar.
-- =====================================================================

revoke execute on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

grant execute on function
  -- usadas nas políticas de RLS (rodam com o papel de quem consulta)
  current_org_id(),
  current_user_role(),
  is_gestor(),
  -- estoque
  registrar_entrada(uuid, numeric, numeric, uuid, text),
  registrar_entradas(jsonb, uuid, text),
  receber_nota(jsonb, uuid, text, date),
  ajustar_inventario(uuid, numeric, text),
  -- vendas
  registrar_venda(jsonb, payment_method, uuid),
  fechar_venda(uuid, payment_method),
  cancelar_venda(uuid, text),
  -- ordens de serviço
  movimentar_material_os(uuid, uuid, numeric, boolean),
  fechar_os(uuid, numeric),
  cancelar_os(uuid),
  -- LGPD
  anonimizar_cliente(uuid),
  -- relatórios
  fluxo_caixa(date, date),
  dre(date, date),
  curva_abc(date, date)
to authenticated;

-- Visitante sem login não lê nem as views (o RLS das tabelas já barraria,
-- mas clients_basic roda com o dono da view).
revoke all on clients_basic, v_reposicao, v_resultado_por_frente from anon;
