DEV = docker compose --env-file /dev/null -p aura-local -f compose.yaml -f compose.dev.yaml
.PHONY: dev build up down logs status health test validate deploy rollback backup
dev:
	bash start.sh
build:
	$(DEV) build
up:
	$(DEV) up -d --build --wait --wait-timeout 120
down:
	$(DEV) down
logs:
	$(DEV) logs -f --tail 100
status:
	$(DEV) ps
health:
	bash deploy/scripts/healthcheck.sh "http://127.0.0.1:$${WEB_PORT:-8080}"
test: validate
	bash deploy/tests/release.sh
	docker build -t aura-check-back-end:local back-end
	docker build -t aura-check-front-end:local front-end
	bash deploy/tests/smoke.sh
validate:
	API_ENV_FILE=.env.example $(DEV) config -q
	API_ENV_FILE=.env.example BACKEND_DIGEST=sha256:$$(printf '%064d' 1) FRONTEND_DIGEST=sha256:$$(printf '%064d' 2) docker compose --env-file /dev/null -p aura-check -f compose.yaml -f compose.prod.yaml config -q
	for file in start.sh deploy/*/*.sh back-end/tools/db/backup*.sh; do bash -n "$$file" || exit 1; done
	node --check deploy/scripts/preflight.cjs
	node --check deploy/scripts/audit-gate.mjs
	node --check deploy/tests/smoke.mjs
	node --check deploy/tests/browser.mjs
deploy:
	bash deploy/scripts/deploy.sh "$$TARGET" "$$REVISION" "$$BACKEND_DIGEST" "$$FRONTEND_DIGEST"
rollback:
	bash deploy/scripts/rollback.sh "$$TARGET"
backup:
	bash deploy/scripts/backup.sh
