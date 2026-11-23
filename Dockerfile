# syntax=docker/dockerfile:1.7
# Env (model keys, S3_*) comes from the host at runtime, never from the image.

FROM oven/bun:1.4.4 AS deps
WORKDIR /app
COPY package.json bun.lock ./
RUN --mount=type=cache,id=samata-bun,target=/root/.bun/install/cache \
    bun install --frozen-lockfile --production --ignore-scripts

FROM oven/bun:1.4.4-slim AS runner
# poppler renders pages and reads the PDF text layer.
RUN apt-get update && apt-get install -y --no-install-recommends poppler-utils \
    && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production PORT=3000 DATA_DIR=/app/data
WORKDIR /app
COPY --from=deps --chown=bun:bun /app/node_modules node_modules
COPY --chown=bun:bun package.json tsconfig.json ./
COPY --chown=bun:bun src src
COPY --chown=bun:bun fixtures fixtures
RUN mkdir -p /app/data && chown bun:bun /app/data
USER bun
VOLUME /app/data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["bun", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT ?? 3000) + '/').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]
CMD ["bun", "src/server.ts"]
