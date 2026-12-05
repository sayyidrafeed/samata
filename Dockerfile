# syntax=docker/dockerfile:1.7
# Env (model keys, S3_*) comes from the host at runtime, never from the image.

FROM oven/bun:1.4.5 AS manifests
WORKDIR /app
COPY package.json bun.lock ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/

FROM manifests AS deps
RUN --mount=type=cache,id=samata-bun,target=/root/.bun/install/cache \
    bun install --frozen-lockfile --production --ignore-scripts --filter @samata/api

FROM manifests AS web
RUN --mount=type=cache,id=samata-bun,target=/root/.bun/install/cache \
    bun install --frozen-lockfile --ignore-scripts
COPY apps/api apps/api
COPY apps/web apps/web
RUN bun run --filter @samata/web build

FROM oven/bun:1.4.5-slim AS runner
# poppler renders pages and reads the PDF text layer.
RUN apt-get update && apt-get install -y --no-install-recommends poppler-utils \
    && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production PORT=3000 DATA_DIR=/app/data
WORKDIR /app
COPY --from=deps --chown=bun:bun /app/node_modules node_modules
COPY --from=deps --chown=bun:bun /app/apps/api/node_modules apps/api/node_modules
COPY --chown=bun:bun package.json ./
COPY --chown=bun:bun apps/api/package.json apps/api/tsconfig.json apps/api/
COPY --chown=bun:bun apps/api/src apps/api/src
COPY --chown=bun:bun apps/api/fixtures apps/api/fixtures
COPY --from=web --chown=bun:bun /app/apps/web/dist apps/web/dist
RUN mkdir -p /app/data && chown bun:bun /app/data
USER bun
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["bun", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT ?? 3000) + '/healthz').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]
CMD ["bun", "apps/api/src/server.ts"]
