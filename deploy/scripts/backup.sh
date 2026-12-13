#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
[[ $# == 0 && -f .env.docker && $(stat -c %a .env.docker) == 600 ]] || exit 64
[[ $(grep -c '^DATABASE_URL=' .env.docker) == 1 ]] || exit 78
DATABASE_URL=$(sed -n 's/^DATABASE_URL=//p' .env.docker)
[[ $DATABASE_URL == postgres*://* && $DATABASE_URL != *'?'* ]] || exit 78
export DATABASE_URL PGSSLMODE=verify-full PGSSLROOTCERT=${PGSSLROOTCERT:-/etc/ssl/certs/ca-certificates.crt}
export BACKUP_DIR=${BACKUP_DIR:-"$HOME/aura-backups/$(basename "$PWD")"}
exec bash back-end/tools/db/backup.sh
