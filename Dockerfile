# All-in-One MoonTechLab/LunaTV (Apple TV+ Frosted UI) + akiralereal/iptv Fusion Image
ARG IPTV_TAG=5.5.0

# ---- Stage 1: Install LunaTV dependencies ----
FROM node:20-alpine AS lunatv-deps
RUN corepack enable && corepack prepare pnpm@latest --activate
WORKDIR /app

COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

# ---- Stage 2: Build LunaTV standalone ----
FROM node:20-alpine AS lunatv-builder
RUN corepack enable && corepack prepare pnpm@latest --activate
WORKDIR /app

COPY --from=lunatv-deps /app/node_modules ./node_modules
COPY . .

ENV DOCKER_ENV=true
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm run build

# ---- Stage 3: Combine with official akiralereal/iptv runtime ----
FROM akiralereal/iptv:${IPTV_TAG} AS runner

RUN apk add --no-cache nginx redis \
    && mkdir -p /app/lunatv /app/fusion /run/nginx /var/lib/nginx/tmp

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV DOCKER_ENV=true
ENV PORT=8080
ENV mdataDir=/iptv/data

COPY --from=lunatv-builder /app/.next/standalone /app/lunatv/
COPY --from=lunatv-builder /app/scripts /app/lunatv/scripts
COPY --from=lunatv-builder /app/start.js /app/lunatv/start.js
COPY --from=lunatv-builder /app/public /app/lunatv/public
COPY --from=lunatv-builder /app/.next/static /app/lunatv/.next/static

COPY fusion/default-sources.json /app/fusion/default-sources.json
COPY fusion/nginx.conf /etc/nginx/nginx.conf
COPY fusion/entrypoint.sh /app/fusion/entrypoint.sh
RUN chmod +x /app/fusion/entrypoint.sh

EXPOSE 8080
VOLUME ["/iptv/data"]

ENTRYPOINT ["/sbin/tini", "--", "/app/fusion/entrypoint.sh"]
