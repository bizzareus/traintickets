# syntax=docker/dockerfile:1

# Stage 1: Build
FROM node:22-alpine AS builder
WORKDIR /app
ENV NODE_OPTIONS="--max-old-space-size=1536"
ENV PUPPETEER_SKIP_DOWNLOAD=1
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1

# Install build dependencies
RUN apk add --no-cache openssl libc6-compat

# Keep npm ci independent of Prisma schema edits so chart/API deploys reuse deps.
COPY package.json package-lock.json ./
COPY patches ./patches/
RUN --mount=type=cache,target=/root/.npm \
    npm ci --ignore-scripts --no-audit --no-fund \
    && npx patch-package --error-on-fail

COPY prisma ./prisma/
COPY prisma.config.ts ./
RUN npx prisma generate

COPY . .
RUN npm run build && npm prune --omit=dev && npx prisma generate

# Stage 2: Production runtime
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PUPPETEER_SKIP_DOWNLOAD=1
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1

# Chromium is used by Puppeteer chart fetches and Playwright scripts.
RUN apk add --no-cache \
    openssl \
    libc6-compat \
    chromium \
    nss \
    freetype \
    harfbuzz \
    ca-certificates \
    ttf-freefont \
    && chromium_bin="$(command -v chromium-browser || command -v chromium)" \
    && test -n "$chromium_bin" \
    && ln -sf "$chromium_bin" /usr/bin/chromium-docker

ENV PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium-docker
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium-docker

COPY --from=builder /app/package.json /app/package-lock.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/prisma.config.ts ./
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/data ./data

ENV NODE_OPTIONS="--max-old-space-size=450"
EXPOSE 3009
CMD ["node", "dist/main.js"]
