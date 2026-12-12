#!/usr/bin/env bash
set -euo pipefail

LABEL="${1:-run}"
STRATEGY="${2:?Usage: $0 <label> <pessimistic|optimistic|serializable>}"
export TRANSFER_LOCKING="$STRATEGY"
echo "== [$LABEL] Redémarrage de l'API en mode $STRATEGY"
TRANSFER_LOCKING="$STRATEGY" docker compose up -d --force-recreate api
DB_USER="${DB_USER:-backend_user}"
DB_NAME="${DB_NAME:-backend_depth}"
PSQL="docker compose exec -T postgres psql -U $DB_USER -d $DB_NAME"
QUERY="SELECT id, balance, SUM(balance) OVER () AS total FROM accounts WHERE id::text LIKE 'a0000000-%' ORDER BY id;"

echo "== [$LABEL] Attente de l'API"
for i in $(seq 1 30); do
    if docker compose exec -T api node -e \
       "fetch('http://localhost:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" 2>/dev/null; then
       break
    fi
    if [ "$i" -eq 30 ]; then
       echo "API indisponible après 60 s. Arrêt."
       exit 1
    fi 
    sleep 2
done

echo "== [$LABEL] Stratégie active"
ACTIVE=$(docker compose logs api | grep -i "verrouillage" | tail -1 || true)
echo "$ACTIVE"
if ! echo "$ACTIVE" | grep -qi "verrouillage : $STRATEGY"; then
    echo "Stratégie attendue : $STRATEGY. Arrêt."
    exit 1
fi
echo "== [$LABEL] Seed"
$PSQL < scripts/seed-transfers-load.sql
$PSQL -c "$QUERY"

echo "== [$LABEL] k6"
docker compose run --rm k6 run /scripts/transfers-load.js || true

echo "== [$LABEL] État final"
$PSQL -c "$QUERY"