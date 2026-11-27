-- =====================================================================
-- Migração 7 — Ajustes apontados pelo Security/Performance Advisor
--
-- 1. clients_basic deixa de ser SECURITY DEFINER (view que ignora RLS é
--    erro no advisor). A busca de cliente pelo balcão, que era o motivo
--    da view, vira a função buscar_clientes(): devolve só id e nome.
-- 2. Funções de trigger ganham search_path fixo.
-- 3. Índices nas chaves estrangeiras que faltavam.
--
-- Fica de propósito (avisos do advisor que são o desenho do sistema):
--   • funções SECURITY DEFINER executáveis por authenticated: são a API
--     de negócio; cada uma confere usuário, empresa e perfil por dentro.
--   • mais de uma política permissiva na mesma tabela: são perfis
--     diferentes (gestor × eletricista) — tabelas pequenas, custo baixo.
-- =====================================================================

-- 1. view volta a respeitar o RLS de quem consulta
alter view clients_basic set (security_invoker = true);

-- LGPD: atendente encontra o cliente sem ver telefone, endereço ou documento
create function buscar_clientes(p_termo text default '')
returns table (id uuid, nome text)
language sql stable security definer set search_path = public as $$
  select c.id, c.name
    from clients c
   where c.organization_id = current_org_id()
     and current_user_role() in ('gestor', 'atendente')
     and c.anonymized_at is null
     and c.name ilike '%' || coalesce(p_termo, '') || '%'
   order by c.name
   limit 50;
$$;

revoke execute on function buscar_clientes(text) from public, anon;
grant execute on function buscar_clientes(text) to authenticated;

-- 2. search_path fixo nas funções de trigger
alter function trg_os_transicao()          set search_path = public;
alter function trg_movimento_imutavel()    set search_path = public;
alter function trg_fin_origem_protegida()  set search_path = public;
alter function trg_venda_transicao()       set search_path = public;
alter function trg_produto_protege_saldo() set search_path = public;

-- 3. chaves estrangeiras sem índice
create index on sale_items   (organization_id);
create index on stock_alerts (organization_id);
create index on suppliers    (organization_id);
