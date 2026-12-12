
FROM node:24.23.0-bookworm-slim

RUN apt-get update && apt-get install -y \
    openssl \
    poppler-utils \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

RUN corepack enable

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/backend/package.json ./apps/backend/package.json
COPY apps/frontend/package.json ./apps/frontend/package.json

RUN pnpm install --frozen-lockfile

COPY apps/backend ./apps/backend
COPY packages ./packages

WORKDIR /app/apps/backend

EXPOSE 3000

# Generate Prisma Client at startup because the development
# bind mount hides files generated during the image build.
CMD ["sh", "-c", "pnpm exec prisma generate && pnpm run start:dev"]

