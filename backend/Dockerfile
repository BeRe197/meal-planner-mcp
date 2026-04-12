###############################################################################
# Stage 1: builder — install all Python dependencies with uv
###############################################################################
FROM ghcr.io/astral-sh/uv:python3.12-bookworm-slim AS builder

WORKDIR /app

ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy

# System deps for Pillow (image processing)
RUN apt-get update && apt-get install -y --no-install-recommends \
    libjpeg-dev zlib1g-dev libwebp-dev \
 && rm -rf /var/lib/apt/lists/*

# Install dependencies first (cached layer — only re-runs when pyproject.toml changes)
COPY pyproject.toml uv.lock* ./
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --no-dev --no-install-project

# Copy application source
COPY app/      ./app/
COPY alembic/  ./alembic/
COPY alembic.ini ./
COPY scripts/  ./scripts/

###############################################################################
# Stage 2: production — minimal runtime image, non-root user
###############################################################################
FROM python:3.12-slim AS production

RUN groupadd --system --gid 1001 appuser \
 && useradd  --system --uid 1001 --gid appuser appuser

WORKDIR /app

# System deps for Pillow at runtime
RUN apt-get update && apt-get install -y --no-install-recommends \
    libjpeg62-turbo libwebp7 \
 && rm -rf /var/lib/apt/lists/*

# Copy the entire built app (venv + source) from the builder
COPY --from=builder --chown=appuser:appuser /app /app

# Create uploads directory writable by appuser
RUN mkdir -p /app/uploads/recipes && chown -R appuser:appuser /app/uploads

ENV PATH="/app/.venv/bin:$PATH" \
    PYTHONPATH="/app" \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1

USER appuser

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]

###############################################################################
# Stage 3: development — uv + Python available, source is volume-mounted
###############################################################################
FROM ghcr.io/astral-sh/uv:python3.12-bookworm-slim AS development

WORKDIR /app

ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    PATH="/app/.venv/bin:$PATH" \
    PYTHONPATH="/app" \
    PYTHONUNBUFFERED=1

# Install dependencies into image layer so they survive volume mounts
COPY pyproject.toml uv.lock* ./
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --no-install-project

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--reload"]
