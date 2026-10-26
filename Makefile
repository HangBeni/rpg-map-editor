VERSION = $(shell jq -r '.version' package.json)
DEV_COMPOSE = docker compose --env-file .env.local -f docker-compose.dev.yml
PROD_COMPOSE = docker compose --env-file .env -f docker-compose.prod.yml

.PHONY: start-dev stop-dev start-postgres stop-postgres deploy release

start-dev:
	$(DEV_COMPOSE) up -d --wait --wait-timeout 120 postgres rustfs
	bun --env-file=.env.local run db:migrate
	bun --env-file=.env.local run db:seed

stop-dev:
	$(DEV_COMPOSE) stop

start-postgres: start-dev

stop-postgres:
	$(DEV_COMPOSE) stop postgres

# Build before downtime; a failed migration must leave the app stopped.
deploy:
	$(PROD_COMPOSE) config --quiet
	$(PROD_COMPOSE) build app migrate
	$(PROD_COMPOSE) stop app
	$(PROD_COMPOSE) up -d --wait --wait-timeout 120 postgres rustfs
	$(PROD_COMPOSE) run --rm migrate
	$(PROD_COMPOSE) up -d --no-deps --wait --wait-timeout 120 app
	$(PROD_COMPOSE) up -d --no-deps --force-recreate caddy

release:
	git tag -f ${VERSION} && git push origin refs/tags/${VERSION} --force
