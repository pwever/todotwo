# syntax=docker/dockerfile:1
# Multi-arch: linux/amd64 (Fly, Intel Macs, PCs) and linux/arm64 (Apple Silicon Macs,
# Raspberry Pi 3/4/5 on a 64-bit OS).

# 1. Build on the build machine's own architecture. Everything here is plain JS,
#    and better-sqlite3 ships prebuilt binaries for linux x64 and arm64 inside
#    its package, so the same node_modules works on those targets. No compiler.
FROM --platform=$BUILDPLATFORM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build && npm prune --omit=dev --ignore-scripts && npm cache clean --force

# 2. Runtime image for the target architecture.
FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production PORT=8080 DB_PATH=/data/todotwo.db TZ_HOUSEHOLD=America/Los_Angeles
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
COPY --chmod=755 docker/entrypoint.sh /usr/local/bin/todotwo-entrypoint
# Fail the build early if SQLite has no binary for this architecture.
RUN node -e "new (require('better-sqlite3'))(':memory:').prepare('select 1').get()" \
  && mkdir -p /data && chown node:node /data
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Starts as root to fix /data ownership, then runs the app as `node`.
ENTRYPOINT ["todotwo-entrypoint"]
CMD ["node", "dist/server/index.js"]
