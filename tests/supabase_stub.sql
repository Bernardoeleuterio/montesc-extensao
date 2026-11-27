-- =====================================================================
-- Só para testar fora do Supabase (PostgreSQL puro).
-- Imita o mínimo do Supabase que as migrações usam:
--   schema auth, auth.users, auth.uid() e os papéis anon/authenticated.
-- NÃO rodar no Supabase: lá isso já existe.
-- =====================================================================

create role anon          nologin;
create role authenticated nologin;

create schema auth;
create table auth.users (id uuid primary key, email text);

-- No Supabase, auth.uid() lê o "sub" do JWT do usuário logado.
-- Aqui ele lê uma configuração de sessão que os testes preenchem.
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

grant usage on schema auth, public to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;

-- O Supabase dá estes privilégios por padrão; quem filtra é o RLS.
alter default privileges in schema public grant select, insert, update, delete on tables to anon, authenticated;
alter default privileges in schema public grant usage, select on sequences to anon, authenticated;
