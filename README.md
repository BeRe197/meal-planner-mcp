# Meal Planner

A self-hosted weekly meal planning app with a recipe database, shopping-list generator, and Claude MCP integration. Designed to run on a Raspberry Pi 5.

## Architecture

```
                        ┌─────────────────────────────────────────┐
                        │          Raspberry Pi 5 (Docker)        │
                        │                                         │
Browser / Claude ──────▶│  nginx :80                              │
                        │    ├── /api/mcp  ──▶ backend:8000/mcp   │
                        │    ├── /api/*    ──▶ backend:8000       │
                        │    └── /*        ──▶ frontend:3000      │
                        │                                         │
                        │  backend (FastAPI + FastMCP)            │
                        │    └── PostgreSQL (db:5432)             │
                        │                                         │
                        │  frontend (Next.js 15)                  │
                        └─────────────────────────────────────────┘
```

## Prerequisites

- Docker and Docker Compose v2 (installed on the Pi)
- Git

## Quick Start

```bash
# 1. Clone the repo
git clone <repo-url> meal-planner
cd meal-planner

# 2. Create and fill in your .env file
cp .env.example .env
# Edit .env: set POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB, DATABASE_URL, SECRET_KEY

# 3. Build and start
make build
make up

# 4. Apply database migrations
make migrate

# 5. (Optional) Seed sample data — 7 recipes + this week's meal plan
make seed
```

## Accessing the App

| Service | URL |
|---------|-----|
| Frontend | http://\<pi-ip\>/ |
| API docs | http://\<pi-ip\>/api/docs |
| Health check | http://\<pi-ip\>/api/health |
| MCP endpoint | http://\<pi-ip\>/api/mcp |

## Claude Desktop MCP Configuration

Add the following to your Claude Desktop config (`~/Library/Application Support/Claude/claude_desktop_config.json` on macOS):

```json
{
  "mcpServers": {
    "meal-planner": {
      "url": "http://<pi-ip>/api/mcp"
    }
  }
}
```

Replace `<pi-ip>` with your Raspberry Pi's local IP address (e.g. `192.168.1.42`).

## Makefile Targets

| Target | Description |
|--------|-------------|
| `make up` | Start the production stack (detached) |
| `make down` | Stop and remove containers |
| `make logs` | Tail logs from all containers |
| `make build` | Build all Docker images |
| `make dev` | Start development stack with hot reload |
| `make migrate` | Run Alembic migrations |
| `make seed` | Seed the DB with sample recipes and meal plan |
| `make shell-backend` | Open a bash shell in the backend container |
| `make shell-db` | Open a psql shell in the database container |

## Development Setup

```bash
# Start with hot reload (backend reloads on save, frontend runs next dev)
make dev
```

In dev mode, ports are exposed directly:
- `localhost:8000` — FastAPI backend
- `localhost:3000` — Next.js frontend
- `localhost:80` — nginx (same as production)

### Backend

```bash
cd backend
uv sync                          # install dependencies
uv run ruff check .              # lint
uv run mypy .                    # type check
uv run pytest                    # run tests
uv run alembic upgrade head      # apply migrations
```

### Frontend

```bash
cd frontend
npm install
npm run dev    # dev server
npm run build  # production build
npm run lint   # lint
```
