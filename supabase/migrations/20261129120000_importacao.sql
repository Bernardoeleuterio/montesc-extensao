-- =====================================================================
-- Etapa 5 · Migração 8 — Importação do catálogo
--
-- Na implantação, o catálogo real da Montesc entra de uma vez a partir
-- de uma planilha. Tudo numa transação: se uma linha estiver errada,
-- nada é gravado e o erro diz qual linha corrigir.
--
-- Cada linha: {sku, nome, categoria, unidade_venda, unidade_compra, fator,
--              preco, estoque_minimo, estoque_inicial, custo_unitario,
--              codigo_barras}
-- estoque_inicial e custo_unitario vêm em UNIDADE DE VENDA (metros, peças).
-- SKU que já existe é ignorado (não sobrescreve preço nem saldo).
-- =====================================================================

create function importar_produtos(p_linhas jsonb)
returns jsonb
language plpgsql set search_path = public as $$
declare
  v_org     uuid := current_org_id();
  l         jsonb;
  n         integer := 0;
  criados   integer := 0;
  ignorados text[] := '{}';
  v_cat     uuid;
  v_prod    uuid;
  v_fator   numeric;
  v_inicial numeric;
begin
  if current_user_role() is distinct from 'gestor' then
    raise exception 'Só o gestor importa produtos.' using errcode = '42501';
  end if;
  if p_linhas is null or jsonb_typeof(p_linhas) <> 'array' or jsonb_array_length(p_linhas) = 0 then
    raise exception 'Planilha vazia.';
  end if;

  for l in select * from jsonb_array_elements(p_linhas) loop
    n := n + 1;
    begin
      if nullif(trim(l ->> 'sku'), '') is null or nullif(trim(l ->> 'nome'), '') is null then
        raise exception 'SKU e nome são obrigatórios';
      end if;

      if exists (select 1 from products where organization_id = v_org and sku = upper(trim(l ->> 'sku'))) then
        ignorados := ignorados || upper(trim(l ->> 'sku'));
        continue;
      end if;

      v_cat := null;
      if nullif(trim(l ->> 'categoria'), '') is not null then
        insert into categories (organization_id, name)
        values (v_org, trim(l ->> 'categoria'))
        on conflict (organization_id, name) do nothing;
        select id into v_cat from categories
         where organization_id = v_org and name = trim(l ->> 'categoria');
      end if;

      v_fator := coalesce(nullif(l ->> 'fator', '')::numeric, 1);

      insert into products
        (organization_id, category_id, sku, name, unit_of_sale, unit_of_purchase,
         conversion_factor, sale_price, min_stock, barcode)
      values
        (v_org, v_cat, upper(trim(l ->> 'sku')), trim(l ->> 'nome'),
         coalesce(nullif(l ->> 'unidade_venda', ''), 'un'),
         coalesce(nullif(l ->> 'unidade_compra', ''), coalesce(nullif(l ->> 'unidade_venda', ''), 'un')),
         v_fator,
         coalesce(nullif(l ->> 'preco', '')::numeric, 0),
         coalesce(nullif(l ->> 'estoque_minimo', '')::numeric, 0),
         nullif(trim(l ->> 'codigo_barras'), ''))
      returning id into v_prod;

      -- estoque inicial como entrada (já calcula o custo médio)
      v_inicial := coalesce(nullif(l ->> 'estoque_inicial', '')::numeric, 0);
      if v_inicial > 0 then
        perform registrar_entrada(
          v_prod,
          v_inicial / v_fator,
          coalesce(nullif(l ->> 'custo_unitario', '')::numeric, 0) * v_fator,
          null,
          'Estoque inicial (importação)');
      end if;

      criados := criados + 1;
    exception when others then
      raise exception 'Linha % (SKU %): %', n + 1, coalesce(l ->> 'sku', '?'), sqlerrm;
    end;
  end loop;

  return jsonb_build_object('criados', criados, 'ignorados', to_jsonb(ignorados));
end $$;

revoke execute on function importar_produtos(jsonb) from public, anon;
grant execute on function importar_produtos(jsonb) to authenticated;
