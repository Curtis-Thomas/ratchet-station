# syntax=docker/dockerfile:1

# Build the station from the workspace root:
#   docker build -f packages/station/Dockerfile -t ratchet-station .
FROM node:26-bookworm-slim AS build
WORKDIR /app
# Node 25+ no longer ships corepack, so install the pinned pnpm with npm.
RUN npm install -g pnpm@12.26.0
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json tsconfig.base.json ./
COPY packages/station/package.json packages/station/
RUN pnpm install --filter @ratchet-station/station... --frozen-lockfile
COPY packages/station/tsconfig.json packages/station/tsconfig.build.json packages/station/
COPY packages/station/src packages/station/src
RUN pnpm --filter @ratchet-station/station build \
  && pnpm --filter @ratchet-station/station --prod deploy /out

FROM node:26-bookworm-slim AS runtime
# dumb-init reaps zombies and forwards signals so a scheduled reset exits cleanly.
RUN apt-get update && apt-get install -y --no-install-recommends dumb-init \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /out/node_modules ./node_modules
COPY --from=build /out/dist ./dist
COPY --from=build /out/package.json ./package.json
ENV NODE_ENV=production PORT=8080 HOST=0.0.0.0 RESET_MINUTES=180
EXPOSE 8080
# node:* images ship a non-root "node" user (uid 1000).
USER node
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/index.js"]
