#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
[[ $# == 4 || ($# == 2 && $2 == --rollback) ]] || exit 64
target=$1
[[ $target == production || $target == staging ]] || exit 64
exec 9>.deploy/lock
flock -n 9 || exit 75
read -r expected domain WEB_PORT < .deploy/target
[[ $target == "$expected" && $domain =~ ^[a-z0-9.-]+$ && $WEB_PORT =~ ^[1-9][0-9]{3,4}$ && $WEB_PORT -lt 65536 ]] || exit 64
[[ -f .env.docker && $(stat -c %a .env.docker) == 600 ]] || exit 78
export WEB_PORT API_ENV_FILE="$PWD/.env.docker"
origin="https://$domain"
compose() {
    docker compose --env-file /dev/null -p "aura-$target" -f compose.yaml -f compose.prod.yaml "$@"
}
select_images() {
    [[ $1 =~ ^[a-f0-9]{40}$ && $2 =~ ^sha256:[a-f0-9]{64}$ && $3 =~ ^sha256:[a-f0-9]{64}$ ]] || exit 64
    revision=$1
    export BACKEND_DIGEST=$2 FRONTEND_DIGEST=$3
}
load_images() {
    local sha api web
    read -r sha api web < "$1"
    select_images "$sha" "$api" "$web"
}
activate() {
    compose up -d --no-build --pull never --wait --wait-timeout 120 &&
        bash deploy/scripts/healthcheck.sh "http://127.0.0.1:$WEB_PORT" &&
        bash deploy/scripts/healthcheck.sh "$origin"
}
rollback=false
if [[ $2 == --rollback ]]; then
    rollback=true
    load_images .deploy/previous
else
    select_images "$2" "$3" "$4"
fi
compose config -q
if [[ -f .deploy/current ]]; then
    cp .deploy/current .deploy/before
elif [[ -n $(compose ps -aq backend frontend) ]]; then
    echo 'Unmanaged deployment, reconcile image state first' >&2
    exit 78
fi
compose pull
for ref in "backend@$BACKEND_DIGEST" "frontend@$FRONTEND_DIGEST"; do
    label=$(docker image inspect -f '{{index .Config.Labels "org.opencontainers.image.revision"}}' "ghcr.io/ailabs26/aura-$ref")
    [[ $label == "$revision" ]] || { echo 'Image revision mismatch' >&2; exit 78; }
done
probe() {
    compose run --rm --no-deps -T -v "$PWD/deploy/scripts/preflight.cjs:/app/preflight.cjs:ro" backend node preflight.cjs "$origin"
}
status=0
probe || status=$?
# Preflight only sees migrations. This marker survives until the translation seed succeeds,
# so a retry cannot activate a release whose seed failed or was interrupted.
if [[ $rollback == false && ($status == 42 || ($status == 0 && -f .deploy/seed-pending)) ]]; then
    # Approval is specific to this commit and is consumed once.
    [[ -f .deploy/approve-"$revision" ]] || { echo 'Pending migrations or translation seed require DB owner approval' >&2; exit 78; }
    bash deploy/scripts/backup.sh
    mv ".deploy/approve-$revision" ".deploy/consumed-$revision"
    echo "$revision" > .deploy/seed-pending
    if ! compose run --rm --no-deps -T backend node node_modules/typeorm/cli.js migration:run -d dist/config/data-source.js >/dev/null 2>&1 ||
       ! compose run --rm --no-deps -T backend node dist/database/seeds/seed-translations.js >/dev/null 2>&1; then
        echo 'Database step failed. Inspect DB before retrying. No automatic restore.' >&2
        exit 1
    fi
    rm .deploy/seed-pending
    probe
elif [[ $status != 0 ]]; then
    exit "$status"
fi
printf '%s %s %s\n' "$revision" "$BACKEND_DIGEST" "$FRONTEND_DIGEST" > .deploy/candidate
if [[ -f .deploy/current ]] && cmp -s .deploy/current .deploy/candidate; then
    activate
    exit 0
fi
recover() {
    trap - INT TERM HUP
    if [[ -f .deploy/current ]]; then
        load_images .deploy/before
        echo "Restoring application $revision" >&2
        activate || { echo 'Rollback failed, manual intervention required' >&2; exit 2; }
    else
        compose stop
    fi
    exit 1
}
trap recover INT TERM HUP
activate || recover
if [[ -f .deploy/current ]]; then
    mv .deploy/before .deploy/previous
fi
mv .deploy/candidate .deploy/current
trap - INT TERM HUP
echo "Healthy $target $revision"
