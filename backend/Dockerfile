# =====================================================
# Backend NestJS (TicketFlow) — multi-stage build
# =====================================================

# ---- Stage 1 : builder (compile TypeScript + Prisma) ----
FROM node:20-alpine AS builder

WORKDIR /app

# Installer les dependances (cache Docker optimal : on copie package*.json en premier)
COPY package*.json ./
COPY prisma ./prisma
RUN npm ci

# Generer le client Prisma (utilise schema.prisma deja copie)
RUN npx prisma generate

# Copier le reste du code et compiler
COPY . .
RUN npm run build

# ---- Stage 2 : runner (image legere, sans devDependencies) ----
FROM node:20-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production

# Outils systeme : netcat pour attendre Postgres au boot
RUN apk add --no-cache netcat-openbsd

# Recuperer uniquement les artefacts de build + dependances de production
COPY package*.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/prisma ./prisma

EXPOSE 3001

# Au boot : attendre Postgres -> appliquer les migrations -> demarrer Nest
CMD sh -c "echo 'Attente de Postgres...' && \
    until nc -z postgres 5432; do sleep 1; done && \
    echo 'Postgres pret. Application des migrations...' && \
    npx prisma migrate deploy && \
    echo 'Demarrage du backend NestJS...' && \
    node dist/main"
