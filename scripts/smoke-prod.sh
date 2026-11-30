#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

COMPOSE=(docker compose -p bakery-smoke -f docker-compose.rosti.yml -f infra/rosti/docker-compose.smoke.yml --env-file infra/rosti/smoke.env)
COOKIES="$(mktemp)"

cleanup() {
  "${COMPOSE[@]}" down -v
  rm -f "$COOKIES"
}
trap cleanup EXIT

"${COMPOSE[@]}" up -d

deadline=$((SECONDS + 1500))
until curl -sf http://localhost:8088/api/t/kosile/meta >/dev/null; do
  if [ "$SECONDS" -ge "$deadline" ]; then
    echo "API se nespustilo včas." >&2
    "${COMPOSE[@]}" logs --tail=100 >&2
    exit 1
  fi
  sleep 10
done

curl -sf http://localhost:8088/api/health >/dev/null
curl -sf -c "$COOKIES" -H 'Content-Type: application/json' \
  -d '{"email":"majitel@kosile.example","password":"Kosile2026!"}' \
  http://localhost:8088/api/t/kosile/auth/login >/dev/null
curl -sf -b "$COOKIES" http://localhost:8088/api/t/kosile/dashboard >/dev/null

count=$(curl -sf http://localhost:8088/api/t/kosile/public/catalog | node -e "let s='';process.stdin.on('data',(d)=>s+=d).on('end',()=>console.log(JSON.parse(s).length))")
if [ "$count" != "28" ]; then
  echo "Veřejný katalog obsahuje $count položek, očekáváno 28." >&2
  exit 1
fi

echo "Produkční smoke test prošel."
