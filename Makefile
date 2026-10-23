VERSION := $(shell jq -r '.version' package.json)

.PHONY: start-dev stop-dev start-postgres stop-postgres release

start-dev:
	docker compose -f docker-compose.dev.yml up -d postgres
	bun db:migrate
	bun db:seed
stop-dev:
	docker compose -f docker-compose.dev.yml down -v
start-postgres:
	docker compose -f docker-compose.dev.yml up -d postgres
	@echo "Waiting for Postgres to be ready..."
	@until docker compose -f docker-compose.dev.yml exec postgres pg_isready >/dev/null 2>&1; do \
		sleep 1; \
	done
	bun db:migrate
	bun db:seed
stop-postgres:
	docker compose -f docker-compose.dev.yml down -v postgres
release:
	git tag -f ${VERSION} && git push origin refs/tags/${VERSION} --force
