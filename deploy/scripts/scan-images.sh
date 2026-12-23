#!/usr/bin/env bash
set -euo pipefail
[[ $# == 0 ]] || exit 64
# Ngoại lệ đã review (mỗi mục có hạn exp:) nằm ở deploy/security/trivyignore.
policy=$(cd "$(dirname "$0")/../security" && pwd)
tmp=$(mktemp -d)
trap 'rm -f "$tmp/image.tar"; rmdir "$tmp"' EXIT
result=0
for app in back-end front-end; do
    docker save -o "$tmp/image.tar" "aura-check-$app:local"
    docker run --rm -v "$tmp:/scan:ro" -v "$policy:/policy:ro" -v aura-trivy-cache:/root/.cache/trivy \
        aquasec/trivy@sha256:bcc376de8d77cfe086a917230e818dc9f8528e3c852f7b1aff648949b6258d1c \
        image --input /scan/image.tar --scanners vuln --severity HIGH,CRITICAL --ignorefile /policy/trivyignore \
        --exit-code 1 --no-progress || result=1
done
exit "$result"
