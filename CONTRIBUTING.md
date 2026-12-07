# Contributing

Thanks for your interest in improving Meal Planner! Bug reports, feature ideas
and pull requests are all welcome.

## Getting started

1. Fork the repository and create a branch from `main`.
2. Copy the environment template and start the dev stack:

   ```bash
   cp .env.example .env
   make dev
   ```

3. Apply migrations (and optionally seed sample data):

   ```bash
   make migrate
   make seed
   ```

See the [README](README.md) for the full setup, and [CLAUDE.md](CLAUDE.md) for
an overview of the architecture and conventions.

## Before opening a pull request

Backend (from `backend/`):

```bash
uv sync
uv run ruff check .
uv run mypy .
uv run pytest
```

The tests need a reachable PostgreSQL database configured via `DATABASE_URL`.

Frontend (from `frontend/`):

```bash
npm install
npm run lint
npm run build
```

If you change SQLAlchemy models, add an Alembic migration:

```bash
uv run alembic revision --autogenerate -m "describe the change"
```

## Guidelines

- Keep pull requests focused on one change and describe what and why.
- Add or update tests for backend behaviour changes.
- Follow the existing code style (ruff for Python, ESLint for TypeScript).
- The UI is currently German; keep user-facing strings consistent with that.

## Reporting bugs

Open a GitHub issue with steps to reproduce, what you expected, and what
happened. For security issues, follow [SECURITY.md](SECURITY.md) instead.

## License

By contributing, you agree that your contributions will be licensed under the
[MIT License](LICENSE).
