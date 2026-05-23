VERSION := $(shell jq -r '.version' package.json)

.PHONY: start stop start-dev stop-dev start-postgres stop-postgres logs exec release

start:
	docker compose up --build -d
	docker compose exec app bun db:migrate
	docker compose exec app bun db:seed
	docker compose logs app --follow
stop:
	docker compose down -v
start-dev:
	docker compose -f docker-compose.dev.yml up --build -d
	docker compose -f docker-compose.dev.yml exec app bun db:migrate
	docker compose -f docker-compose.dev.yml exec app bun db:seed
	docker compose -f docker-compose.dev.yml logs app --follow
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
logs:
	docker compose logs app --follow
exec:
	docker compose exec -it app sh
release:
	git tag -f ${VERSION} && git push origin refs/tags/${VERSION} --force
