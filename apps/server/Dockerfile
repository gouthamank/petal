# Build context is the repository root: docker build -f apps/server/Dockerfile .
# mediasoup prebuilt workers need a newer glibc than bookworm ships.
FROM node:24-trixie-slim AS build
RUN npm install -g pnpm@12.23.0
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile --filter @petal/server...
RUN pnpm --filter @petal/server build
RUN pnpm --filter @petal/server deploy --prod /out

FROM node:24-trixie-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /out/node_modules ./node_modules
COPY --from=build /out/package.json ./package.json
COPY --from=build /repo/apps/server/dist ./dist
COPY --from=build /repo/apps/server/drizzle ./drizzle
RUN mkdir -p /app/storage && chown node:node /app/storage
USER node
EXPOSE 3000
CMD ["node", "dist/index.js"]
