# Meal Planner

A self-hosted weekly meal planning app with a recipe database, shopping-list generator, and Claude MCP integration. Designed to run on a Raspberry Pi 5.

## Architecture

```
                        ┌─────────────────────────────────────────┐
                        │          Raspberry Pi 5 (Docker)        │
                        │                                         │
Browser / Claude ──────▶│  nginx :443 (HTTPS, self-signed cert)   │
                        │    ├── /api/mcp  ──▶ backend:8000/mcp   │
                        │    ├── /api/*    ──▶ backend:8000       │
                        │    └── /*        ──▶ frontend:3000      │
                        │  (port 80 redirects to 443)             │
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
# Also set PI_IP to your Raspberry Pi's local IP (e.g. 192.168.1.100)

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
| Frontend | https://\<pi-ip\>/ |
| API docs | https://\<pi-ip\>/api/docs |
| Health check | https://\<pi-ip\>/api/health |
| MCP endpoint | https://\<pi-ip\>/api/mcp |

Port 80 redirects to HTTPS automatically.

## Trusting the Self-Signed Certificate

The stack generates a self-signed TLS certificate on first startup (valid 10 years, bound to `PI_IP`). Each client needs to trust it once.

### Extract the certificate

```bash
make get-cert
# saves selfsigned.crt to the current directory
```

### Browser

Navigate to `https://<pi-ip>/` → click **Advanced** → **Proceed** (Chrome) or **Accept the Risk** (Firefox). You only need to do this once per browser.

### macOS (for Claude Desktop)

1. Run `make get-cert` on the Pi, then copy `selfsigned.crt` to your Mac
2. Double-click `selfsigned.crt` → Keychain Access opens
3. Find the cert → double-click → expand **Trust** → set **"When using this certificate"** to **Always Trust**
4. Restart Claude Desktop

### Windows (for Claude Desktop)

1. Run `make get-cert` on the Pi, copy `selfsigned.crt` to your Windows machine
2. Double-click `selfsigned.crt` → **Install Certificate**
3. Store location: **Local Machine** → **Place all certificates in the following store** → **Trusted Root Certification Authorities**
4. Restart Claude Desktop

### Linux (for Claude Desktop)

```bash
sudo cp selfsigned.crt /usr/local/share/ca-certificates/meal-planner.crt
sudo update-ca-certificates
```

## Claude Desktop MCP Configuration

After trusting the certificate, add the following to your Claude Desktop config (`~/Library/Application Support/Claude/claude_desktop_config.json` on macOS):

```json
{
  "mcpServers": {
    "meal-planner": {
      "transport": "sse",
      "url": "https://<pi-ip>/api/mcp"
    }
  }
}
```

Replace `<pi-ip>` with your Raspberry Pi's local IP address (e.g. `192.168.1.100`).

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
| `make get-cert` | Extract self-signed cert to `./selfsigned.crt` for client trust |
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
- `localhost:80` / `localhost:443` — nginx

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
