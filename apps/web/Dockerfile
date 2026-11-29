# Build context is the repository root: docker build -f apps/web/Dockerfile .
FROM node:24-trixie-slim AS build
RUN npm install -g pnpm@12.23.0
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile --filter @petal/web...
RUN pnpm --filter @petal/web build

FROM caddy:2-alpine
COPY infra/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /repo/apps/web/dist /srv
