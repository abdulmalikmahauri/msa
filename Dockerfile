# syntax=docker/dockerfile:1

# Многоступенчатая сборка: в финальный образ не попадают ни исходники,
# ни dev-зависимости, ни кеш пакетного менеджера.

FROM node:22-alpine AS base
RUN corepack enable
WORKDIR /app

# ─────────────────────────────── Зависимости ───────────────────────────────
FROM base AS deps
COPY package.json pnpm-lock.yaml ./
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm config set store-dir /pnpm/store && pnpm install --frozen-lockfile

# ──────────────────────────────── Сборка ────────────────────────────────
FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .

ENV NEXT_TELEMETRY_DISABLED=1
# Включает output: 'standalone' — см. комментарий в next.config.mjs
ENV DOCKER_BUILD=1

# Клиент Prisma генерируется до сборки: Next.js импортирует его при пререндере
RUN pnpm exec prisma generate
RUN pnpm exec next build

# Сид собирается в один самодостаточный файл. Запускать его через tsx в
# продакшене нельзя — это dev-зависимость, которой в финальном образе нет.
RUN pnpm exec esbuild prisma/seed.ts \
      --bundle --platform=node --format=esm --target=node22 \
      --external:@prisma/client --external:.prisma \
      --outfile=prisma/seed.mjs

# ─────────────────────────────── Продакшен ───────────────────────────────
FROM base AS runner

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

# База и загруженные файлы живут на смонтированном томе, а не в образе:
# иначе при каждом деплое студенты теряли бы свои работы
ENV DATABASE_URL=file:/data/msa.db
ENV STORAGE_DIR=/data/storage

# Prisma CLI нужен в рантайме для применения схемы при старте. Версия
# зафиксирована и должна совпадать с той, что в package.json.
RUN npm install -g prisma@6.19.3 && npm cache clean --force

RUN addgroup -g 1001 -S nodejs && adduser -S nextjs -u 1001

COPY --from=build --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=build --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=build --chown=nextjs:nodejs /app/prisma/schema.prisma ./prisma/schema.prisma
COPY --from=build --chown=nextjs:nodejs /app/prisma/seed.mjs ./prisma/seed.mjs
COPY --chown=nextjs:nodejs docker-entrypoint.sh ./

RUN mkdir -p /data/storage \
    && chown -R nextjs:nodejs /data \
    && chmod +x docker-entrypoint.sh

USER nextjs
EXPOSE 3000
VOLUME ["/data"]

ENTRYPOINT ["./docker-entrypoint.sh"]
CMD ["node", "server.js"]
