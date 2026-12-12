# syntax=docker/dockerfile:1

# Angular application, built once and served as static files by nginx.
# The build context is the repository root because the workspace lockfile and
# the frontend manifest both live there.

FROM node:24.15.0-bookworm-slim AS build
WORKDIR /app
ENV NPM_CONFIG_UPDATE_NOTIFIER=false \
    NPM_CONFIG_FUND=false

COPY package.json package-lock.json ./
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json
# Install only the frontend workspace. The backend's native `argon2` module is
# irrelevant here and should not be built into the web image.
RUN npm ci --workspace @worknest/frontend

COPY frontend frontend
RUN npm run build -w frontend

FROM nginx:1.29-alpine AS runtime
# The file replaces the default server block, so there is no leftover
# "Welcome to nginx" route and no second configuration to reason about.
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY deploy/security-headers.conf /etc/nginx/security-headers.conf
COPY --from=build /app/frontend/dist/frontend/browser /usr/share/nginx/html
EXPOSE 80
