# AuraFit API: production image. Build from the repository root:
#   docker build -f apps/api/Dockerfile -t aurafit-api .
# No secrets are baked in: every setting comes from environment variables at run time
# (see apps/api/.env.example). The same image runs the release step:
#   npm run db:release   (prisma migrate deploy, then the library seed)

ARG NODE_IMAGE=node:22-alpine

# ── 1. Dependencies (dev included: TypeScript and the Prisma generator are needed to build)
FROM ${NODE_IMAGE} AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
# The build steps below are explicit, so no install script runs. npm 10 still runs a
# workspace's "prepare" despite --ignore-scripts, so shared's (a dev convenience) is removed.
RUN npm pkg delete scripts.prepare -w @aurafit/shared \
  && npm ci --ignore-scripts --include-workspace-root -w @aurafit/shared -w @aurafit/api

# ── 2. Build shared + API (Prisma client is generated, then compiled into dist)
FROM deps AS build
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN npm run build -w @aurafit/shared \
  && npm run db:generate -w @aurafit/api \
  && npm run build -w @aurafit/api

# ── 3. Runtime: production dependencies + compiled output only
FROM ${NODE_IMAGE} AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
# apps/web is left out on purpose, so none of its packages are installed here.
# --omit=peer: the lockfile also resolves optional peers for the web app (better-auth -> next);
# the API needs none of them. @prisma/engines' own install script then downloads the
# migration engine for this platform (prisma migrate deploy needs it; the app does not).
RUN npm pkg delete scripts.prepare -w @aurafit/shared \
  && npm ci --omit=dev --omit=peer --ignore-scripts \
  && npm rebuild @prisma/engines \
  && npm cache clean --force
COPY --from=build /app/packages/shared/dist packages/shared/dist
COPY --from=build /app/apps/api/dist apps/api/dist
# Needed by `prisma migrate deploy` in the release step.
COPY apps/api/prisma.config.ts apps/api/
COPY apps/api/prisma/schema.prisma apps/api/prisma/
COPY apps/api/prisma/migrations apps/api/prisma/migrations

WORKDIR /app/apps/api
# The official image's unprivileged user; the app files stay owned by root (read-only for it).
USER node
EXPOSE 4000
HEALTHCHECK --interval=10s --timeout=5s --start-period=15s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 4000) + '/api/v1/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
CMD ["node", "dist/src/server.js"]
