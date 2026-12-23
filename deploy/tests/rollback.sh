#!/usr/bin/env bash
# Registry và preflight được mô phỏng, container và HTTP dùng Docker thật.
set -euo pipefail
[[ $# == 0 ]] || exit 64
cd "$(dirname "$0")/../.."
umask 077
tmp=$(mktemp -d)
mkdir -p "$tmp"/{deploy/scripts,.deploy,bin}
cp compose.yaml "$tmp/"
cp deploy/scripts/{deploy,healthcheck}.sh "$tmp/deploy/scripts/"
cp deploy/tests/compose.yaml "$tmp/compose.prod.yaml"
cd "$tmp"
project="aura-drill-$(openssl rand -hex 6)"
export project WEB_PORT=${WEB_PORT:-18087}
SMOKE_PASSWORD=$(openssl rand -hex 24)
export SMOKE_PASSWORD
echo "staging museum.invalid $WEB_PORT" > .deploy/target
for key in JWT_ACCESS_SECRET MEDIA_URL_SIGNING_SECRET TOTP_ENCRYPTION_KEY; do
    echo "$key=$(openssl rand -hex 32)"
done > .env.docker
sed -i '/^  frontend:/a\    ports: ["127.0.0.1:${WEB_PORT}:8080"]' compose.prod.yaml
sed -i 's/image: aura-check-back-end:local/image: ${CANDIDATE:-aura-check-back-end:local}/' compose.prod.yaml
compose() { docker compose --env-file /dev/null -p "$project" -f compose.yaml -f compose.prod.yaml "$@"; }
cleanup() {
    compose down -v
    rm -rf "$tmp"
}
trap cleanup EXIT
compose up --wait postgres
compose run --rm -T --no-deps backend node node_modules/typeorm/cli.js migration:run -d dist/config/data-source.js >/dev/null
# Chỉ mô phỏng các điều kiện ngoại vi. Image thứ hai thực sự không có API.
cat > bin/docker <<'SHIM'
#!/usr/bin/env bash
set -eu
if [[ $1 == image && $2 == inspect ]]; then
    if [[ $BACKEND_DIGEST == "$bad" ]]; then printf '%040d\n' 2; else printf '%040d\n' 1; fi
    exit 0
fi
[[ $1 == compose && $5 == aura-staging ]] || exit 64
case " $* " in
    *" pull "*|*" preflight.cjs "*) exit 0 ;;
esac
if [[ $BACKEND_DIGEST == "$bad" ]]; then export CANDIDATE=aura-check-front-end:local; fi
args=("$@")
args[4]=$project
exec "$engine" "${args[@]}"
SHIM
chmod +x bin/docker
sed -i '2a [[ $1 != https://museum.invalid ]] || exit 0' deploy/scripts/healthcheck.sh
engine=$(command -v docker)
good=$(printf 'sha256:%064d' 1)
bad=$(printf 'sha256:%064d' 2)
export engine bad
release() { PATH="$tmp/bin:$PATH" bash deploy/scripts/deploy.sh staging "$(printf '%040d' "$1")" "$2" "$good"; }
release 1 "$good"
if release 2 "$bad"; then exit 1; fi
grep -q "$good $good" .deploy/current
[[ $(docker inspect -f '{{.Config.Image}}' "$(compose ps -q backend)") == aura-check-back-end:local ]]
bash deploy/scripts/healthcheck.sh "http://127.0.0.1:$WEB_PORT"
echo 'Application image rollback passed'
