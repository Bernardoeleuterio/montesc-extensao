#!/usr/bin/env bash
# Recria um banco de teste do zero e roda tudo:
#   stub do Supabase → migrações → seed → testes
#
# Uso:  ./tests/rodar_testes.sh
# Conexão pelas variáveis padrão do psql (PGHOST, PGPORT, PGUSER...).
# Precisa de um usuário com permissão para criar banco e papéis.
set -euo pipefail

cd "$(dirname "$0")/.."
DB="${DB_TESTE:-montesc_teste}"
PSQL=(psql -v ON_ERROR_STOP=1 -q)

"${PSQL[@]}" -d postgres -c "drop database if exists $DB" -c "create database $DB"
# os papéis anon/authenticated são do cluster; recria se já existirem
"${PSQL[@]}" -d postgres -c "drop role if exists anon" -c "drop role if exists authenticated" 2>/dev/null || true

"${PSQL[@]}" -d "$DB" -f tests/supabase_stub.sql
for f in supabase/migrations/*.sql; do
  echo "migração: $f"
  "${PSQL[@]}" -d "$DB" -f "$f"
done
"${PSQL[@]}" -d "$DB" -f supabase/seed.sql
"${PSQL[@]}" -d "$DB" -f tests/test_regras.sql 2>&1 | sed 's/^psql:[^ ]* NOTICE:  /  /'
