# AuraFit web (Next.js): production image. Build from the repository root:
#   docker build -f apps/web/Dockerfile --build-arg API_URL=http://api:4000 -t aurafit-web .
# API_URL and NEXT_PUBLIC_SITE_URL are not secrets, but Next.js fixes them at build time
# (the /api rewrite and public metadata), so they are build arguments. Nothing secret
# is needed to build this image.

ARG NODE_IMAGE=node:22-alpine

# ── 1. Dependencies
FROM ${NODE_IMAGE} AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
# The build steps below are explicit, so no install script runs. npm 10 still runs a
# workspace's "prepare" despite --ignore-scripts, so shared's (a dev convenience) is removed.
RUN npm pkg delete scripts.prepare -w @aurafit/shared \
  && npm ci --ignore-scripts --include-workspace-root -w @aurafit/shared -w @aurafit/web

# ── 2. Build shared + web as a standalone server
FROM deps AS build
ARG API_URL=http://api:4000
ARG NEXT_PUBLIC_SITE_URL=http://localhost:3000
ENV API_URL=${API_URL} \
    NEXT_PUBLIC_SITE_URL=${NEXT_PUBLIC_SITE_URL} \
    NEXT_OUTPUT=standalone \
    NEXT_TELEMETRY_DISABLED=1
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/web apps/web
RUN npm run build -w @aurafit/shared && npm run build -w @aurafit/web

# ── 3. Runtime: the standalone server and static files only (no node_modules install)
FROM ${NODE_IMAGE} AS runtime
ARG API_URL=http://api:4000
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    API_URL=${API_URL}
WORKDIR /app
COPY --from=build --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /app/apps/web/.next/static apps/web/.next/static

USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=5s --start-period=15s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:3000/').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
CMD ["node", "apps/web/server.js"]
