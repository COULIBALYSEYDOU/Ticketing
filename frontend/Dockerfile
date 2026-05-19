# =====================================================
# Frontend Next.js (TicketFlow) — multi-stage build
# =====================================================

# ---- Stage 1 : builder ----
FROM node:20-alpine AS builder

WORKDIR /app

# Installer les dependances (cache Docker)
COPY package*.json ./
RUN npm ci

# Copier le reste et builder Next.js
COPY . .
RUN npm run build

# ---- Stage 2 : runner ----
FROM node:20-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production

# Artefacts de build + dependances de production
COPY package*.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/next.config.ts ./
COPY --from=builder /app/tsconfig.json ./

EXPOSE 3000

CMD ["npm", "start"]
