# syntax=docker/dockerfile:1

# WorkNest API images.
#
# Three targets share one dependency install so the build is done once:
#
#   runtime  - production dependencies, compiled JavaScript, non-root user
#   migrator - the build stage, kept only to run `prisma migrate deploy`
#   build    - not published; used by both targets above
#
# The Prisma CLI stays in `build`/`migrator`. `runtime` copies node_modules from
# a pruned stage, which is what removes `prisma`, `@prisma/config` and `effect`
# from the image the API process runs in.

FROM node:24.15.0-bookworm-slim AS base
WORKDIR /app
ENV NPM_CONFIG_UPDATE_NOTIFIER=false \
    NPM_CONFIG_FUND=false
# ca-certificates for outbound TLS; openssl is required by Prisma tooling.
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates openssl \
    && rm -rf /var/lib/apt/lists/*

FROM base AS build
# The workspace root and both package manifests are required for `npm ci` to
# validate the lockfile, even though this image only builds the backend.
COPY package.json package-lock.json ./
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json
RUN npm ci

COPY backend backend

# `prisma generate` validates the schema and writes the typed client. It does
# not connect, but Prisma 7 reads DATABASE_URL from the config, so provide a
# syntactically valid build-time placeholder. It is not a secret and never runs.
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build \
    npm run db:generate -w backend \
    && npm run build -w backend

FROM build AS prod-deps
# `--omit=peer` matters here: Prisma declares `prisma` as an optional peer, so a
# plain `--omit=dev` would keep the CLI and the vulnerable `effect` chain.
# `--omit=optional` is required as well: npm buckets that optional peer as
# `devOptional`, and `--omit=dev` alone leaves it installed. The runtime audit
# in docs/reviews/security-M11.md is the proof, not this comment.
RUN npm prune --omit=dev --omit=peer --omit=optional

FROM base AS runtime
ENV NODE_ENV=production
# Copy only what the server needs. There is no Prisma CLI, no schema, no .env
# and no source TypeScript in this image.
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/backend/dist ./backend/dist
COPY --from=build /app/backend/package.json ./backend/package.json

USER node
EXPOSE 3000
CMD ["node", "backend/dist/server.js"]

FROM build AS migrator
# One-shot job: the Compose file runs this with `prisma migrate deploy` and then
# exits. It is the only image that contains the Prisma CLI.
CMD ["npm", "run", "db:deploy", "-w", "backend"]
