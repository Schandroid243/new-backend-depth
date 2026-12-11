#!/usr/bin/env bash
set -euo pipefail

LABEL="${1:-run}"
DB_USER="${DB_USER:-backend_user}"
DB_NAME="${DB_NAME:-backend_depth}"
PSQL="docker compose exec -T postgres psql -U $DB_USER -d $DB_NAME"
QUERY="SELECT id, balance, SUM(balance) OVER () AS total FROM accounts WHERE id::text LIKE 'a0000000-%' ORDER BY id;"

echo "== [$LABEL] Seed"
$PSQL < scripts/seed-transfers-load.sql
$PSQL -c "$QUERY"

echo "== [$LABEL] k6"
docker compose run --rm k6 run /scripts/transfers-load.js || true

echo "== [$LABEL] État final"
$PSQL -c "$QUERY"