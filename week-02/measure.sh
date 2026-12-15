#!/usr/bin/env bash
set -euo pipefail

PHASE="${1:?Usage: $0 <before|after>}"
DB_USER="${DB_USER:-backend_user}"
DB_NAME="${DB_NAME:-backend_depth}"
PSQL="docker compose exec -T postgres psql -U $DB_USER -d $DB_NAME -X -q -v ON_ERROR_STOP=1"
DIR="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$DIR/plans/$PHASE"

$PSQL < "$DIR/bench.sql"

printf '| Query | p50 (ms) | p95 (ms) | max (ms) |\n|---|---|---|---|\n'
for f in "$DIR"/queries/q*.sql; do
    name="$(basename "$f" .sql)"
    query="$(sed 's/;[[:space:]]*$//' "$f")"

    { echo "EXPLAIN (ANALYZE, BUFFERS)"; echo "$query;";} \
      | $PSQL > "$DIR/plans/$PHASE/$name.txt"
    
    result=$(echo "SELECT p50_ms || ' | ' || p95_ms || ' | ' || max_ms FROM bench(\$q\$ $query \$q\$, 20);" \
      | $PSQL -t -A)
    echo "| $name | $result |"
done