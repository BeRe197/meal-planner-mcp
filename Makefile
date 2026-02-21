.PHONY: up down logs seed migrate shell-backend shell-db build dev

# Production stack
up:
	docker compose up -d

down:
	docker compose down

logs:
	docker compose logs -f

build:
	docker compose build

# Development stack (hot reload, ports 8000 + 3000 exposed)
dev:
	docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build

# Run Alembic migrations inside the running backend container
migrate:
	docker compose exec backend uv run alembic upgrade head

# Seed the database with sample data
seed:
	docker compose exec backend uv run python -m app.seed

# Open a shell inside the backend container
shell-backend:
	docker compose exec backend bash

# Open a psql shell inside the database container
shell-db:
	docker compose exec db psql -U $${POSTGRES_USER} -d $${POSTGRES_DB}
