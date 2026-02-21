# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Running the stack

**First-time setup:**
```bash
cp .env.example .env
# Edit .env and fill in POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB, DATABASE_URL, SECRET_KEY
```

**Production:**
```bash
docker compose up --build
```

**Development (hot reload):**
```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
```
In dev mode the backend reloads on source changes and the frontend runs `next dev`. Ports 8000 (backend) and 3000 (frontend) are exposed directly to the host, in addition to nginx on port 80.

## Backend commands

All backend commands run inside `backend/` (or inside the container). Dependencies are managed with `uv`.

```bash
# Install deps (creates .venv)
cd backend && uv sync

# Run linter
uv run ruff check .

# Run type checker
uv run mypy .

# Run all tests
uv run pytest

# Run a single test file
uv run pytest tests/test_foo.py

# Run a single test by name
uv run pytest tests/test_foo.py::test_bar

# Create a new migration (after editing models)
uv run alembic revision --autogenerate -m "description"

# Apply migrations
uv run alembic upgrade head
```

## Frontend commands

```bash
cd frontend

# Install deps
npm install

# Run dev server
npm run dev

# Build
npm run build

# Lint
npm run lint

# Add a shadcn/ui component
npx shadcn@latest add <component-name>
```

## Architecture

### Request routing

nginx (`:80`) is the single entry point:
- `/api/*` → `backend:8000` — the `/api` prefix is **preserved**, so FastAPI routes are prefixed with `/api`
- `/*` → `frontend:3000`

### Backend (`backend/`)

FastAPI app using async SQLAlchemy with asyncpg (PostgreSQL). Key conventions:

- **`app/config.py`** — `Settings` (Pydantic BaseSettings). All config comes from env vars / `.env`. Import via `from app.config import settings`.
- **`app/database.py`** — `engine`, `AsyncSessionLocal`, `Base` (DeclarativeBase), and `get_db()` dependency. New models must subclass `Base`.
- **`app/models/__init__.py`** — import all model classes here so Alembic can discover them for `--autogenerate`.
- **`app/api/v1/__init__.py`** — root v1 `APIRouter`. Register new sub-routers here with `router.include_router(...)`.
- **`app/mcp/__init__.py`** — placeholder for FastMCP tools.

API is versioned: all application routes live under `/api/v1/...`. The health check is at `GET /api/health`. Interactive docs are at `/api/docs`.

Tests use `pytest-asyncio` (`asyncio_mode = "auto"`). The `client` fixture in `tests/conftest.py` provides an in-process `httpx.AsyncClient` — no running server needed.

### Frontend (`frontend/`)

Next.js 15 App Router, TypeScript, Tailwind CSS v3, shadcn/ui.

- **Path alias** `@/` maps to the repo root of `frontend/` (e.g. `@/lib/utils`, `@/components/ui`).
- **`lib/utils.ts`** exports `cn()` — use it for all conditional class merging.
- **`app/globals.css`** defines the shadcn/ui CSS custom properties for both light and dark themes. Do not add Tailwind color classes for brand colours; extend the CSS variables instead.
- Production image uses `output: "standalone"` (configured in `next.config.ts`) and runs `node server.js`.

### Docker build stages

| Service | Dev target | Prod target |
|---------|-----------|-------------|
| backend | `development` (uv image, `--reload`) | `production` (slim, non-root uid 1001) |
| frontend | `deps` (node_modules only, `npm run dev`) | `runner` (standalone output, non-root uid 1001) |

In dev, only `./backend/app`, `./backend/alembic`, and `./backend/alembic.ini` are bind-mounted to preserve the `.venv` built into the image. Do not mount the full `./backend` directory.
