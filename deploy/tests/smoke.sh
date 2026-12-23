#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
[[ $# == 0 ]] || exit 64
umask 077
tmp=$(mktemp -d)
export API_ENV_FILE="$tmp/api" WEB_PORT=${WEB_PORT:-18086} SEED_ADMIN_EMAIL=smoke@example.test
SMOKE_PASSWORD=$(openssl rand -hex 24)
SEED_ADMIN_PASSWORD=$(openssl rand -hex 24)
export SMOKE_PASSWORD SEED_ADMIN_PASSWORD
project="aura-smoke-$(openssl rand -hex 5)"
compose() {
    docker compose --env-file /dev/null -p "$project" -f compose.yaml -f compose.dev.yaml -f deploy/tests/compose.yaml "$@"
}
cleanup() {
    compose unpause postgres >/dev/null 2>&1 || true
    compose down -v --timeout 10
    rm -f "$tmp/logs" "$tmp/api" "$tmp/uploads"
    rmdir "$tmp"
}
for key in JWT_ACCESS_SECRET MEDIA_URL_SIGNING_SECRET TOTP_ENCRYPTION_KEY; do
    echo "$key=$(openssl rand -hex 32)"
done > "$API_ENV_FILE"
for key in FRONTEND_ORIGIN MEDIA_PUBLIC_BASE_URL; do
    echo "$key=http://127.0.0.1:$WEB_PORT" >> "$API_ENV_FILE"
done
trap cleanup EXIT
compose config -q
compose up -d --wait postgres
compose run --no-deps --rm -T backend node node_modules/typeorm/cli.js migration:run -d dist/config/data-source.js >/dev/null
compose run --no-deps --rm -T -e SEED_ADMIN_EMAIL -e SEED_ADMIN_PASSWORD backend node dist/database/seeds/seed.js >/dev/null
start=$SECONDS
compose up --no-build --wait --wait-timeout 120 backend frontend
echo "Ready after $((SECONDS-start)) s"
base=http://127.0.0.1:$WEB_PORT
bash deploy/scripts/healthcheck.sh "$base"
# Qua Caddy (header Via) vẫn nén JS/CSS và JSON công khai; đăng nhập/quản trị thì không nén.
encoding() { curl -s -o /dev/null -D - -H 'Accept-Encoding: gzip' -H 'Via: 1.1 Caddy' "$base$1" | tr -d '\r' | awk 'tolower($1)=="content-encoding:" {print $2}'; }
script=$(curl -fsS "$base/" | grep -oE '/assets/[^"]+\.js' | head -1)
[[ -n $script && $(encoding "$script") == gzip ]]
[[ $(encoding "/api/public/translations?locale=en") == gzip ]]
[[ -z $(encoding /api/admin/media) ]]
compose exec -T backend node -e "const fs=require('node:fs'); if (!process.getuid() || ['.env','src','node_modules/ts-node'].some(p=>fs.existsSync(p))) process.exit(1)"
[[ $(compose exec -T frontend id -u) != 0 ]]
compose exec -T frontend sh -ec 'test ! -f .env && test ! -d src'
node deploy/tests/smoke.mjs "$tmp/uploads"
compose exec -T -e SEED_ADMIN_EMAIL backend node dist/database/seeds/seed-demo-content.js
docker stats --no-stream --format '{{.Name}} {{.CPUPerc}} {{.MemUsage}}' "$(compose ps -q backend)" "$(compose ps -q frontend)"
for path in /api/rooms /textures/gallery/contact-shadow.png; do
    curl -fsS -w "$path %{time_total}s\n" -o /dev/null "$base$path"
done
start_ms=$(date +%s%3N)
seq 40 | xargs -P 5 -I{} curl -fsS -o /dev/null "$base/api/rooms"
echo "40 requests at concurrency 5 in $(( $(date +%s%3N) - start_ms )) ms"
compose logs --no-color backend frontend > "$tmp/logs"
if grep -Eq 'sig=|Bearer |postgres(ql)?://' "$tmp/logs" || grep -Fq -f <(head -3 "$API_ENV_FILE" | cut -d= -f2) "$tmp/logs"; then
    echo 'Sensitive log content detected' >&2
    exit 1
fi
compose restart backend
compose up --no-build --wait --wait-timeout 120 backend frontend
bash deploy/scripts/healthcheck.sh "$base"
compose up --no-build --force-recreate --wait --wait-timeout 120 backend frontend
node deploy/tests/smoke.mjs "$tmp/uploads" verify
if [[ ${BROWSER_SMOKE:-0} == 1 ]]; then node deploy/tests/browser.mjs; fi
compose pause postgres
curl -fsS "$base/api/health" >/dev/null
[[ $(curl -s -o /dev/null -w '%{http_code}' "$base/api/health/ready") == 503 ]]
compose unpause postgres
curl -fsS --retry 5 --retry-all-errors "$base/api/health/ready" >/dev/null
compose up --no-build --wait --wait-timeout 120 backend frontend
bash deploy/scripts/healthcheck.sh "$base"
