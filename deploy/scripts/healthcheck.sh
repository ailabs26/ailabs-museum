#!/usr/bin/env bash
set -euo pipefail
[[ $# == 1 && $1 =~ ^(http://127\.0\.0\.1:[0-9]{1,5}|https://[a-zA-Z0-9.-]+)$ ]] || exit 64
get() { curl --fail --silent --show-error --max-time 10 --retry 2 --retry-delay 2 --retry-connrefused "$1$2"; }
for route in / /admin/login /collection /tour; do
    get "$1" "$route" | grep 'id="root"' >/dev/null
done
for route in /api/health /api/health/ready /api/rooms; do
    get "$1" "$route" | python3 -c 'import json,sys
data=json.load(sys.stdin)
if data.get("success") is not True or data.get("data") is None: sys.exit(1)'
done
echo 'SPA, API and database ready'
