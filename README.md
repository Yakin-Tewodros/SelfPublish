# SelfPublish

SelfPublish is a full-stack ebook marketplace and self-publishing platform. Readers can browse books, read purchased titles online, and track reading progress. Authors can upload and manage books, while administrators moderate books and manage users and orders.

The project is a demonstration application. Review the [production-readiness notes](./HOSTING.md) before deploying it publicly or handling real user data.

## Features

- Public book browsing, search, categories, and book detail pages
- Reader library, online PDF reader, and reading progress
- Author book uploads and book management
- Admin moderation, user, and order views
- Chapa-hosted checkout
- Normal page URLs, page metadata, `sitemap.xml`, and `robots.txt`

## Technology

| Area | Stack |
|---|---|
| Frontend | React 19, TypeScript, Vite |
| Backend | NestJS 12, TypeScript |
| Database and ORM | PostgreSQL 17, Prisma 7 |
| Workspace | pnpm workspaces |
| Local development | Docker Compose |

## Run locally

### Requirements

- Docker with Compose support
- Node.js 24 and pnpm 12.26.0 for workspace commands run on the host

### Start the application

From the repository root:

```bash
cp .env.example .env
```

Edit `.env` and replace the example PostgreSQL credentials with unique local values. Then start the services:

```bash
docker compose up -d --build
docker compose ps
```

Apply database migrations and create the initial administrator and standard book categories:

```bash
docker compose exec backend pnpm exec prisma migrate deploy
docker compose exec backend pnpm exec prisma db seed
```

Open the frontend at [http://localhost:5173](http://localhost:5173). The backend API is at `http://localhost:3000/api`; its health endpoint is `http://localhost:3000/api/health`.

The bootstrap administrator is `admin@selfpublish.test`. For this private demo setup, select **Sign in** without entering credentials. This passwordless access is not suitable for a public production service. The seed does not add sample readers, authors, books, or upload files, and it does not delete existing data.

## Useful commands

Run these from the repository root:

```bash
# Start or rebuild the local stack
docker compose up -d --build

# View service status and logs
docker compose ps
docker compose logs --tail=100 backend
docker compose logs --tail=100 frontend
docker compose logs --tail=100 database

# Check the API
curl -fsS http://localhost:3000/api/health

# Stop services while preserving database and uploaded files
docker compose down
```

Workspace checks:

```bash
pnpm --filter frontend lint
pnpm --filter frontend build
pnpm --filter backend lint
pnpm --filter backend test
pnpm --filter backend build
```

Never use `docker compose down -v` as routine cleanup: it removes persistent volumes, including the database and uploaded books.

## Configuration

The root [`.env.example`](./.env.example) lists the environment variables used by the local Compose setup. Copy it to `.env` and keep `.env` private; do not commit secrets.

Important settings:

| Variable | Purpose |
|---|---|
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Local PostgreSQL credentials and database |
| `POSTGRES_PORT`, `BACKEND_PORT`, `FRONTEND_PORT` | Host ports for local services |
| `CHAPA_TEST_PRIVATE_KEY` | Backend credential required for Chapa checkout |
| `FRONTEND_URL`, `PUBLIC_BACKEND_URL` | Public app and API base URLs used by payment flows |
| `CHAPA_CALLBACK_URL`, `CHAPA_RETURN_URL` | Chapa callback and return endpoints; hosted deployments require publicly reachable HTTPS URLs |

The frontend API URL is configured at build time with `VITE_API_URL` (including `/api`). Do not put secrets in `VITE_*` variables: Vite embeds them in the public frontend bundle.

## Production frontend and search indexing

Build the static frontend with the public site and API URLs:

```bash
SITE_URL=https://books.example.com \
VITE_API_URL=https://api.example.com/api \
pnpm --filter frontend build
```

The build calls the public books API and writes the frontend to `apps/frontend/dist`, including `sitemap.xml` (homepage and approved book pages) and `robots.txt`. The API must be reachable during the build. Regenerate and redeploy after approved books change:

```bash
SITE_URL=https://books.example.com \
VITE_API_URL=https://api.example.com/api \
pnpm --filter frontend sitemap
```

Configure the static host or reverse proxy to serve `index.html` for frontend routes such as `/browse` and `/books/<book-id>`. See [HOSTING.md](./HOSTING.md) for deployment options, rewrite examples, storage and backup guidance, and production-readiness requirements.

## Data and production cautions

- With PostgreSQL file storage, PDFs and covers are stored as binary data in the database. Local filesystem and optional R2 storage are also supported. Back up the database and, when selected, the corresponding filesystem uploads or R2 objects; see [`scripts/backup.sh`](./scripts/backup.sh) and [`scripts/restore.sh`](./scripts/restore.sh).
- Use a new database and uploads volume for a clean deployment. The seed is not a data-reset command.
- The checked-in Compose setup is for development: it uses the Vite and NestJS development servers and exposes local service ports.
- Authentication and authorization are demo-grade, the bootstrap admin is passwordless, and backend CORS currently allows the local frontend origin. Do not expose the app publicly with these defaults.
- Apply Prisma migrations before switching a hosted deployment to PostgreSQL file storage. Existing files in local or R2 storage are not copied automatically.

## Repository layout

```text
apps/
  backend/    NestJS API, Prisma schema, migrations, and seed
  frontend/   React application and sitemap generation
packages/     Shared workspace packages
scripts/      Database and upload backup/restore scripts
docker-compose.yml
HOSTING.md    Hosting and deployment guide
```
