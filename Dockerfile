# Stages: dev (local work, compose.yaml), tools (migrations, scripts, backup worker), web (production).
FROM node:24-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
RUN chown node:node /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS dev
USER root
# mariadb-dump (works with MySQL 8.4) and age, for backups and the restore drill.
RUN apt-get update && apt-get install -y --no-install-recommends mariadb-client age && rm -rf /var/lib/apt/lists/*
RUN mkdir -p .next src/generated && chown -R node:node /app
USER node
COPY --chown=node:node package.json package-lock.json ./
RUN --mount=type=cache,target=/home/node/.npm,uid=1000,gid=1000 npm ci --prefer-offline --fetch-retries=5
COPY --chown=node:node . .
RUN npx prisma generate

FROM dev AS tools

FROM dev AS build
RUN npm run build

FROM base AS web
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
RUN mkdir -p .next/cache && chown node:node .next/cache
USER node
CMD ["node", "server.js"]
