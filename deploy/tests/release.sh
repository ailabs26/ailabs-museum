#!/usr/bin/env bash
# Thử nhánh lỗi mà không cần quyền registry, SSH hoặc DB.
set -euo pipefail
[[ $# == 0 ]] || exit 64
cd "$(dirname "$0")/../.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp"/{deploy/scripts,.deploy,bin}
cp deploy/scripts/{deploy,rollback}.sh "$tmp/deploy/scripts/"
cd "$tmp"
export PATH="$tmp/bin:$PATH"
touch .env.docker
chmod 600 .env.docker
echo 'staging museum.example.com 8080' > .deploy/target
cat > bin/docker <<'MOCK'
#!/usr/bin/env bash
set -eu
case " $* " in
    *" image inspect "*)
        if [[ ${FAIL:-} == mismatch ]]; then echo invalid
        elif [[ $BACKEND_DIGEST == "$bad" ]]; then printf '%040d\n' 2
        else printf '%040d\n' 1; fi ;;
    *" config "*) [[ ${FAIL:-} != config ]] ;;
    *" pull "*) [[ ${FAIL:-} != pull ]] ;;
    *" preflight.cjs "*) [[ ${FAIL:-} != migration && (${FAIL:-} != seed || -f migrated) ]] || exit 42 ;;
    *" migration:run "*) echo migration >> steps; [[ ${FAIL:-} != migration ]] || exit 1; touch migrated ;;
    *" dist/database/seeds/seed-translations.js "*) echo seed >> steps; [[ ${FAIL:-} != seed ]] ;;
    *" up "*) echo "$BACKEND_DIGEST" >> attempts; [[ ${FAIL:-} != unhealthy || $BACKEND_DIGEST != "$bad" ]] ;;
    *" ps "*) exit 0 ;;
    *) exit 90 ;;
esac
MOCK
chmod +x bin/docker
echo 'echo backup >> steps' > deploy/scripts/backup.sh
echo '[[ ${FAIL:-} != smoke || $BACKEND_DIGEST != "$bad" ]]' > deploy/scripts/healthcheck.sh
one=$(printf '%040d' 1)
two=$(printf '%040d' 2)
good=$(printf 'sha256:%064d' 1)
bad=$(printf 'sha256:%064d' 2)
export bad
deploy() { bash deploy/scripts/deploy.sh staging "$@"; }
deploy "$one" "$good" "$good"
for mode in config pull mismatch unhealthy smoke migration seed; do
    if [[ $mode == migration || $mode == seed ]]; then touch ".deploy/approve-$two"; fi
    if FAIL=$mode deploy "$two" "$bad" "$bad"; then exit 1; fi
    grep -qx "$one $good $good" .deploy/current
    [[ $(tail -1 attempts) == "$good" ]]
    echo "Rejected $mode"
done
[[ $(cat steps) == $'backup\nmigration\nbackup\nmigration\nseed' ]]
# Migration đã xong nhưng seed lỗi: chạy lại phải có duyệt mới và seed thành công mới được kích hoạt.
if deploy "$two" "$bad" "$bad"; then exit 1; fi
[[ $(wc -l < steps) == 5 ]]
touch ".deploy/approve-$two"
if FAIL=seed deploy "$two" "$bad" "$bad"; then exit 1; fi
grep -qx "$two" .deploy/seed-pending
grep -qx "$one $good $good" .deploy/current
[[ $(tail -1 attempts) == "$good" ]]
# Seed dở dang không được chặn lùi khẩn cấp.
cp .deploy/current .deploy/previous
bash deploy/scripts/rollback.sh staging
[[ -f .deploy/seed-pending ]]
touch ".deploy/approve-$two"
deploy "$two" "$bad" "$bad"
[[ ! -e .deploy/seed-pending && $(tail -1 steps) == seed ]]
grep -qx "$two $bad $bad" .deploy/current
bash deploy/scripts/rollback.sh staging
grep -qx "$one $good $good" .deploy/current
echo 'Seed retry passed'
if deploy "$two" latest "$bad"; then exit 1; fi
if bash deploy/scripts/deploy.sh production "$two" "$bad" "$bad"; then exit 1; fi
deploy "$two" "$bad" "$bad"
deploy "$two" "$bad" "$bad"
bash deploy/scripts/rollback.sh staging
grep -qx "$one $good $good" .deploy/current
grep -qx "$two $bad $bad" .deploy/previous
echo 'Release simulation passed'
