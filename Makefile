# CreaNova Hub — one-command workflow
#
#   make dev     → build and start EVERYTHING in Docker (nginx + web + API + PostgreSQL + Redis)
#                  and open https://localhost — same secure setup as production (TLS 1.3, TDE, CSRF…)
#   make local   → fast hot-reload mode for coding (Homebrew Postgres/Redis, ports 3000/4000)
#   make help    → list all commands

SHELL := /bin/bash
.DEFAULT_GOAL := dev

WEB_URL    := http://localhost:3000
API_URL    := http://localhost:4000
PG_BIN     := $(shell brew --prefix postgresql@16 2>/dev/null)/bin
HAS_BREW   := $(shell command -v brew >/dev/null 2>&1 && echo yes)
HAS_DOCKER := $(shell command -v docker >/dev/null 2>&1 && echo yes)

# Docker stack (secrets are generated into the git-ignored .env.docker on first run)
DC          := docker compose -f docker-compose.prod.yml --env-file .env.docker
HTTPS_PORT   = $(shell grep -E '^HTTPS_PORT=' .env.docker 2>/dev/null | cut -d= -f2)
HTTP_PORT    = $(shell grep -E '^HTTP_PORT=' .env.docker 2>/dev/null | cut -d= -f2)
HUB_URL      = https://localhost$(if $(filter-out 443,$(HTTPS_PORT)),:$(HTTPS_PORT))
PLAIN_URL    = http://localhost$(if $(filter-out 80,$(HTTP_PORT)),:$(HTTP_PORT))

.PHONY: dev docker-seed down logs ps smoke test docker-psql local help install services migrate seed setup build start stop restart status open backup reset-db

help: ## Show this help
	@echo ""
	@echo "  CreaNova Hub — make commands"
	@echo ""
	@grep -E '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36mmake %-10s\033[0m %s\n", $$1, $$2}'
	@echo ""

dev: ## Start EVERYTHING in Docker with one command and open the browser (default)
	@command -v docker >/dev/null || { echo "  ⚠️  Install Docker Desktop first: https://www.docker.com/products/docker-desktop"; exit 1; }
	@docker info >/dev/null 2>&1 || { echo "  ⚠️  Docker is not running — start Docker Desktop and try again."; exit 1; }
	@./scripts/docker-env.sh
	@[ -s infra/nginx/certs/fullchain.pem ] || ./infra/nginx/gen-selfsigned.sh localhost >/dev/null
	@echo "  🐳  Building and starting nginx, web, API, PostgreSQL (TDE) and Redis… (first time takes a few minutes)"
	@$(DC) up -d --build --wait --wait-timeout 300
	@$(MAKE) --no-print-directory docker-seed
	@echo ""
	@echo "  ✅  CreaNova Hub is running → $(HUB_URL)"
	@echo "      First sign-in: SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD in .env.docker"
	@echo "      The local certificate is self-signed: accept the browser warning once."
	@echo "      make logs · make ps · make smoke · make down"
	@{ if command -v open >/dev/null; then open "$(HUB_URL)"; elif command -v xdg-open >/dev/null; then xdg-open "$(HUB_URL)"; fi; } >/dev/null 2>&1 || true

docker-seed: ## Create the first admin in the Docker database (only while it has no users)
	@n=$$($(DC) exec -T postgres psql -U creanova -d creanova_hub -tAc 'SELECT count(*) FROM "User"' 2>/dev/null | tr -d '[:space:]'); \
	if [ "$$n" = "0" ]; then \
		echo "  🌱  Empty database — creating the first admin and demo member…"; \
		set -a; . ./.env.docker; set +a; \
		$(DC) run --rm -T -e SEED_ADMIN_EMAIL -e SEED_ADMIN_PASSWORD -e SEED_MEMBER_EMAIL -e SEED_MEMBER_PASSWORD migrate npx ts-node prisma/seed.ts >/dev/null && echo "  ✅  Seeded"; \
	fi

down: ## Stop the Docker stack (data stays in the Docker volumes)
	@$(DC) down

logs: ## Follow the Docker stack logs
	@$(DC) logs -f --tail 100

ps: ## Show the Docker containers and their health
	@$(DC) ps -a

smoke: ## Security smoke test of the running Docker stack (TLS 1.3, headers, CSRF, cookies)
	@./infra/scripts/smoke-test.sh "$(HUB_URL)" "$(PLAIN_URL)"

test: ## Run all unit and security tests (API + web)
	@npm run test -w apps/api && npm run test -w apps/web

docker-psql: ## Open a SQL shell on the Docker database
	@$(DC) exec postgres psql -U creanova -d creanova_hub

local: install services migrate ## Hot-reload mode without Docker (ports 3000/4000)
	@if curl -s -o /dev/null -m 2 $(WEB_URL)/login && curl -s -o /dev/null -m 2 $(API_URL)/health; then \
		echo "  ✅  Already running → $(WEB_URL)"; $(MAKE) --no-print-directory open; exit 0; \
	fi; \
	if lsof -nP -iTCP:3000 -sTCP:LISTEN >/dev/null 2>&1 || lsof -nP -iTCP:4000 -sTCP:LISTEN >/dev/null 2>&1; then \
		echo "  ⚠️  Port 3000 or 4000 is busy but the hub isn't answering — run 'make stop' first."; exit 1; \
	fi; \
	echo "  🚀  Starting API (:4000) and web (:3000)… press Ctrl+C to stop everything."; \
	npx concurrently --kill-others-on-fail -n api,web,open -c cyan,yellow,green \
		"npm run dev -w apps/api" \
		"npm run dev -w apps/web" \
		"./scripts/open-when-ready.sh $(WEB_URL)"

install: ## Install npm dependencies (only when needed) and create env files
	@if [ ! -d node_modules ] || [ package-lock.json -nt node_modules/.package-lock.json ]; then \
		echo "  📦  Installing dependencies…"; npm install --no-audit --no-fund; \
	fi
	@[ -f apps/api/.env ] || { cp apps/api/.env.example apps/api/.env; echo "  📝  Created apps/api/.env from the example — review it."; }
	@[ -f apps/web/.env.local ] || { cp apps/web/.env.example apps/web/.env.local; echo "  📝  Created apps/web/.env.local"; }

services: ## Make sure PostgreSQL and Redis are running
ifeq ($(HAS_BREW),yes)
	@brew services list | grep -q '^postgresql@16 .*started' || { echo "  🐘  Starting PostgreSQL…"; brew services start postgresql@16 >/dev/null; }
	@brew services list | grep -q '^redis .*started' || { echo "  🟥  Starting Redis…"; brew services start redis >/dev/null; }
	@for i in $$(seq 1 20); do $(PG_BIN)/pg_isready -q -h localhost && break; sleep 1; done
	@redis-cli ping >/dev/null 2>&1 || { echo "  ⚠️  Redis is not answering"; exit 1; }
else ifeq ($(HAS_DOCKER),yes)
	@echo "  🐳  Starting PostgreSQL + Redis with Docker…"; docker compose up -d
	@sleep 3
else
	@echo "  ⚠️  Install PostgreSQL 16 + Redis (Homebrew) or Docker first."; exit 1
endif

migrate: ## Apply database migrations
	@cd apps/api && npx prisma migrate deploy >/dev/null && npx prisma generate >/dev/null && echo "  🗄️   Database is up to date"

seed: ## Create the default admin + demo member (first run only)
	@npm run seed -w apps/api

setup: install services migrate seed ## First-time setup on a new machine

build: install ## Production build of API and web
	@npm run build

start: services migrate ## Run the production build (after 'make build') and open the browser
	@npx concurrently --kill-others-on-fail -n api,web,open -c cyan,yellow,green "npm run start -w apps/api" "npm run start -w apps/web" "./scripts/open-when-ready.sh $(WEB_URL)"

stop: ## Stop whatever runs on ports 3000 and 4000
	@for p in 3000 4000; do pids=$$(lsof -ti tcp:$$p -sTCP:LISTEN 2>/dev/null); if [ -n "$$pids" ]; then kill $$pids && echo "  🛑  Stopped port $$p"; fi; done; true

restart: stop local ## Stop and restart the hot-reload mode

status: ## Show what is running
	@printf "  PostgreSQL  "; ($(PG_BIN)/pg_isready -q -h localhost 2>/dev/null && echo "✅ up") || echo "❌ down"
	@printf "  Redis       "; (redis-cli ping >/dev/null 2>&1 && echo "✅ up") || echo "❌ down"
	@printf "  API :4000   "; (curl -s -m 2 $(API_URL)/health | grep -q '"status":"ok"' && echo "✅ up") || echo "❌ down"
	@printf "  Web :3000   "; (curl -s -o /dev/null -m 3 $(WEB_URL)/login && echo "✅ up") || echo "❌ down"

open: ## Open the hub in the browser
	@if command -v open >/dev/null; then open $(WEB_URL); elif command -v xdg-open >/dev/null; then xdg-open $(WEB_URL); else echo "$(WEB_URL)"; fi

backup: ## Back up the database to ./backups
	@./scripts/backup-db.sh

reset-db: ## ⚠️  Wipe the local database and start fresh (asks first)
	@read -p "  This deletes ALL local data (users, projects, chat). Type 'yes' to continue: " a; [ "$$a" = "yes" ] || { echo "  Cancelled."; exit 1; }
	@cd apps/api && npx prisma migrate reset --force
