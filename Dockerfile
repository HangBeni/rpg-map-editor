FROM imbios/bun-node:1.3.6-24.13.0-alpine

ARG NODE_ENV
ARG VITE_PUBLIC_AUTH_BASE_URL

ENV NODE_ENV=${NODE_ENV}
ENV VITE_PUBLIC_AUTH_BASE_URL=${VITE_PUBLIC_AUTH_BASE_URL}

WORKDIR /app

COPY package.json bun.lock bunfig.toml ./

RUN bun install --frozen-lockfile

COPY . .

RUN bun run build

CMD ["bun", "start"]
