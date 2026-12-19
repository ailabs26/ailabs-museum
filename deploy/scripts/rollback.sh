#!/usr/bin/env bash
set -euo pipefail
[[ $# == 1 ]] || exit 64
exec bash "$(dirname "$0")/deploy.sh" "$1" --rollback
