FROM oven/bun:1.4.4 AS bun

FROM node:24-bookworm-slim AS dependencies
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app
COPY package.json bun.lock bunfig.toml ./
COPY patches ./patches
RUN bun install --frozen-lockfile

FROM dependencies AS build
ARG VITE_PUBLIC_AUTH_BASE_URL
ENV VITE_PUBLIC_AUTH_BASE_URL=${VITE_PUBLIC_AUTH_BASE_URL}
COPY . .
RUN bun run build

FROM dependencies AS migration
COPY . .
USER node
CMD ["bun", "run", "db:migrate"]

FROM bun AS production
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
COPY --from=build --chown=bun:bun /app/.output ./.output
USER bun
EXPOSE 3000
CMD ["bun", "run", ".output/server/index.mjs"]
