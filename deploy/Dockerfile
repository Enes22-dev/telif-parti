ARG NODE_IMAGE=node:24.22.1-bookworm-slim
FROM ${NODE_IMAGE} AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*

FROM base AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/package.json
COPY apps/admin/package.json apps/admin/package.json
COPY packages/core/package.json packages/core/package.json
COPY packages/db/package.json packages/db/package.json
COPY packages/auth/package.json packages/auth/package.json
RUN npm ci --ignore-scripts
COPY . .
RUN npm run db:generate && npm run build

FROM base AS web
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=node:node /app/apps/web/public ./apps/web/public
COPY --from=build --chown=node:node /app/deploy/health.mjs ./health.mjs
COPY --from=build --chown=node:node /app/deploy/check-public.mjs ./check-public.mjs
COPY --from=build --chown=node:node /app/deploy/forms-web.mjs ./forms-web.mjs
COPY --from=build --chown=node:node /app/deploy/province-domains.json ./province-domains.json
USER node
CMD ["node", "apps/web/server.js"]

FROM base AS admin
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3001
COPY --from=build --chown=node:node /app/apps/admin/.next/standalone ./
COPY --from=build --chown=node:node /app/apps/admin/.next/static ./apps/admin/.next/static
COPY --from=build --chown=node:node /app/apps/admin/public ./apps/admin/public
COPY --from=build --chown=node:node /app/deploy/container.mjs ./container.mjs
COPY --from=build --chown=node:node /app/deploy/health.mjs ./health.mjs
RUN mkdir /app/media /app/documents && chown node:node /app/media /app/documents && chmod 700 /app/media /app/documents
USER node
CMD ["node", "container.mjs", "admin"]

FROM build AS migrate
USER node
CMD ["node", "deploy/container.mjs", "migrate"]
