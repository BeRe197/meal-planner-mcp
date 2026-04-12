-include .env
export

.PHONY: up down logs seed migrate shell-backend shell-db build dev get-cert backup restore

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
	docker compose exec backend alembic upgrade head

# Seed the database with sample data
seed:
	docker compose exec backend python -m app.seed

# Open a shell inside the backend container
shell-backend:
	docker compose exec backend bash

# Open a psql shell inside the database container
shell-db:
	docker compose exec db psql -U $${POSTGRES_USER} -d $${POSTGRES_DB}

# Dump the entire database to a timestamped gzip-compressed SQL file
backup:
	@TIMESTAMP=$$(date +%Y-%m-%d_%H%M%S) && \
	PGPASSWORD=$${POSTGRES_PASSWORD} \
	docker compose exec -T db \
	  pg_dump -U $${POSTGRES_USER} -d $${POSTGRES_DB} | gzip > backup_$${TIMESTAMP}.sql.gz && \
	echo "Backup saved to backup_$${TIMESTAMP}.sql.gz"

# Restore the database from a backup file: make restore BACKUP_FILE=backup_....sql.gz
restore:
	@test -n "$(BACKUP_FILE)" || (echo "Usage: make restore BACKUP_FILE=<path>"; exit 1)
	@echo "Restoring from $(BACKUP_FILE)..."
	@gunzip -c $(BACKUP_FILE) | \
	PGPASSWORD=$${POSTGRES_PASSWORD} \
	docker compose exec -T db \
	  psql -U $${POSTGRES_USER} -d $${POSTGRES_DB}
	@echo "Restore complete."

# Extract the self-signed TLS certificate for installing in client trust stores
get-cert:
	docker compose cp nginx:/etc/nginx/certs/selfsigned.crt ./selfsigned.crt
	@echo "Certificate saved to ./selfsigned.crt — install it in your system trust store."
