# syntax=docker/dockerfile:1
# Arifa CMS screens (Next.js, `next start`) for the self-hosted version (Kairox backend infra/server/stacks/compose.web.yml).
#   docker build -t cms:dev .
# The browser talks only to this site; /v1 is forwarded to the backend (next.config.ts rewrites). Next.js fixes that
# forwarding address when it builds, so API_URL is a build argument: the backend's name on the server's kx-proxy
# network by default. Sample data stays off (NEXT_PUBLIC_SAMPLE_DATA is never set in an image).

ARG NODE_IMAGE=node:24.24.0-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f

FROM ${NODE_IMAGE} AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM ${NODE_IMAGE} AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
ARG API_URL=http://api:8000
ENV API_URL=${API_URL}
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# build, then keep only the packages `next start` needs and drop the build cache
RUN npm run build \
 && npm prune --omit=dev --no-audit --no-fund \
 && rm -rf .next/cache

FROM ${NODE_IMAGE} AS runtime
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000
ARG API_URL=http://api:8000
ENV API_URL=${API_URL}
# what `next start` reads: the packages, next.config.ts (and anything it imports from src/), public/ and the build
COPY --from=build /app/package.json /app/next.config.ts ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/src ./src
COPY --from=build /app/public ./public
# numeric user (hadolint DL3066); it owns only .next, where Next.js writes its cache
COPY --from=build --chown=10003:10003 /app/.next ./.next
USER 10003:10003
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/').then(r=>process.exit(r.status<500?0:1),()=>process.exit(1))"]
CMD ["node", "node_modules/next/dist/bin/next", "start", "--hostname", "0.0.0.0", "--port", "3000"]
