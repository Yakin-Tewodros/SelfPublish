# SelfPublish hosting guide

This guide describes the current application, the hosting options that fit it,
and the configuration work required before exposing it publicly. It reflects
the repository as it exists today; the checked-in Compose setup is for
development, not a production deployment.

## What is being hosted

SelfPublish is a React single-page application and a NestJS API backed by
PostgreSQL and Prisma:

| Component | Current implementation | Default/local address |
|---|---|---|
| Frontend | React 19, TypeScript, Vite 8 | `http://localhost:5173` |
| Backend | NestJS 12, Node.js 24 | `http://localhost:3000` |
| API prefix | NestJS routes | `http://localhost:3000/api` |
| Health check | `GET /api/health` | `http://localhost:3000/api/health` |
| Database | PostgreSQL 17 | `localhost:5432` in Compose |
| Uploaded books and covers | Files on disk | `/app/uploads` in Compose |

The app supports public book browsing, accounts and role-aware screens for
readers, authors, and administrators, PDF uploads, online PDF reading,
reading progress, reviews, moderation, orders, and Chapa-hosted checkout.
Uploaded PDFs are streamed to the reader; they are not intended to be served
as public download links.

The backend's public welcome routes are `/` and `/api`; both return a short
status message. The health endpoint is `/api/health`.

## Hosting recommendation

For a public demonstration, use a small Linux VPS with a reverse proxy,
HTTPS, PostgreSQL, and persistent storage for uploads. Before making it
public, first complete the production-readiness items below. The repository
does not yet include production Dockerfiles, a production Compose file, or
an automated deployment pipeline.

For a hosted frontend with a managed backend and database, deploy the frontend
as static assets and run the NestJS API as a persistent Node.js/container
service. Keep the database and uploaded-file storage durable and reachable
from the API.

## Hosting options

### 1. Local development

Requirements:

- Docker or a compatible Compose implementation
- Node.js 24 and pnpm 12.26.0 for running workspace commands on the host
- A writable project directory

Start the development stack:

```bash
cp .env.example .env
# Edit .env and set unique local PostgreSQL credentials.
docker compose up -d --build
docker compose ps
```

The Compose backend waits for PostgreSQL, generates the Prisma client, and
runs NestJS in watch mode. The frontend runs the Vite development server.
Open `http://localhost:5173`.

For a new, empty database, apply migrations and run the bootstrap seed:

```bash
docker compose exec backend pnpm exec prisma migrate deploy
docker compose exec backend pnpm exec prisma db seed
```

The seed creates the initial `admin@selfpublish.test` administrator and the
standard book categories only. It does not create reader/author demo users,
sample books, or upload files. The admin account is intentionally
passwordless and can be selected by clicking **Sign in** without entering
credentials. This preserves first-admin access so that new administrator
applications can be reviewed.

The seed is idempotent for this bootstrap data, but it does not erase
existing records or files. For a clean deployment, point the app at a new,
empty database and a new, empty uploads volume; do not restore the existing
development database or uploads backup. Do not delete the existing Compose
volumes to get a clean deployment: create a separate deployment/volume set
or use a new host.

### 2. Temporary public demo with a tunnel

A tunnel such as ngrok can expose a local frontend or backend for a temporary
demo. A tunnel does not make the application production-ready.

- If exposing the backend directly, its API is under `/api`; `/` is only a
  status message, not the frontend.
- If exposing the frontend, set `VITE_API_URL` to a publicly reachable API
  URL before building/starting the frontend. The checked-in Compose frontend
  service does not currently pass `VITE_API_URL` through, so use a Compose
  override or configure the frontend service explicitly.
- The backend currently allows browser CORS only from
  `http://localhost:5173`. A frontend tunnel or custom domain will need the
  backend CORS origin changed to the exact frontend origin, or the frontend
  and API must be served from one origin through a reverse proxy.
- If using Chapa, its callback and return URLs must be publicly reachable
  HTTPS URLs. Configure those URLs to point to the tunneled backend API
  endpoints. Temporary tunnel URLs can change.

Do not use a public tunnel to expose PostgreSQL. Avoid sharing a demo
deployment containing real user data, secrets, or private uploads.

### 3. VPS with Docker Compose

The checked-in [`docker-compose.yml`](./docker-compose.yml) is a convenient
development environment, but it should **not** be published unchanged:

- The backend starts `nest start --watch`.
- The frontend runs the Vite development server rather than a production
  static web server.
- Source directories are bind-mounted into containers.
- The database port is published on the host.
- Development dependency volumes are included.
- The backend's allowed CORS origin is hard-coded to localhost.

For production, create a separate production Compose configuration and
production images. A typical layout is:

```text
Internet
  └── HTTPS reverse proxy (ports 80/443)
       ├── frontend static assets
       └── /api/* -> NestJS backend (private container network)
                         ├── PostgreSQL (private network)
                         └── persistent uploads volume
```

Production Compose should:

1. Build the frontend with its production API URL and serve its `dist/`
   output through a static server or reverse proxy.
2. Build the backend, generate the Prisma client, and run
   `node dist/main.js` (or the package's production start script), not
   `nest start --watch`.
3. Keep PostgreSQL and the backend off public host ports. Only the reverse
   proxy should accept public traffic.
4. Persist PostgreSQL data and `/app/uploads` using named volumes or durable
   host storage.
5. Use secrets managed by the host or deployment platform instead of
   committing an `.env` file.
6. Configure a real frontend origin for CORS when frontend and API are on
   different origins.
7. Terminate TLS at the reverse proxy and forward the original host/protocol
   headers. Allow request bodies large enough for the 40 MB PDF upload limit.

Do not use `docker compose down -v` to update or troubleshoot a deployment.
It removes named volumes, including PostgreSQL data and uploaded books.

### 4. Managed app/container hosting

A container platform or application PaaS can host the frontend and backend
separately, with a managed PostgreSQL database:

- Backend: deploy a production Node.js 24 service or a production backend
  image. Set `PORT`, `DATABASE_URL`, `UPLOAD_DIR`, and any payment variables.
- Frontend: deploy the built `apps/frontend/dist` directory as static assets,
  with `VITE_API_URL` set at build time.
- Database: use PostgreSQL 17-compatible managed PostgreSQL and run Prisma
  migrations during release.
- Upload storage: use a persistent disk attached to the backend or change
  the application to use durable object storage. An ephemeral container
  filesystem will lose uploaded books when instances are replaced.

Check the provider's rules for persistent disks, request size, timeouts,
health checks, and outbound HTTPS. The backend streams PDFs, so it must run
somewhere that supports Node.js HTTP streaming and durable access to files.

### 5. Static frontend plus separately hosted API

The frontend is a static Vite application and can be served by a static
hosting provider or CDN:

```bash
pnpm install --frozen-lockfile
SITE_URL=https://books.example.com \
VITE_API_URL=https://api.example.com/api \
pnpm --filter frontend build
```

Publish `apps/frontend/dist`. Both variables are required when building:
`SITE_URL` is the public site origin without a path, and `VITE_API_URL` is
the public API base URL including `/api`. The build calls `GET
${VITE_API_URL}/books` and generates `dist/sitemap.xml` with the homepage
and approved public book pages. It also generates `dist/robots.txt` from
`apps/frontend/public/robots.txt` and adds the sitemap URL. The public API
must be reachable from the build environment.

`VITE_API_URL` is embedded into the frontend at build time; changing a runtime
environment variable on a static host does not change an already-built
bundle. If the frontend and API have different origins, update the backend
CORS allow-list to include the exact HTTPS frontend origin. The current
backend configuration only allows `http://localhost:5173`.

The app uses normal paths such as `https://books.example.com/browse` and
`https://books.example.com/books/<book-id>`. Configure the static host to
serve `index.html` as a fallback for frontend paths that do not match a
static file. For example, an Nginx frontend location can use
`try_files $uri $uri/ /index.html;`; if `/api` shares the origin, proxy that
prefix to NestJS before applying the frontend fallback. Vite's development
server already provides this fallback.

The sitemap reflects approved books at build time. Regenerate and redeploy
it after books are approved or removed:

```bash
SITE_URL=https://books.example.com \
VITE_API_URL=https://api.example.com/api \
pnpm --filter frontend sitemap
```

The app is client-rendered rather than server-rendered. Google can render
JavaScript, but discovery and indexing may take time; verify the deployed
`/robots.txt` and `/sitemap.xml` and submit the sitemap in Google Search
Console. The sitemap and crawlable book-title links help discovery but do
not guarantee rankings or indexing.

### 6. Native Node.js VPS deployment

The monorepo can run without Docker if the host provides Node.js 24, pnpm
12.26.0, PostgreSQL 17, and Poppler utilities (`pdftoppm` is used to
generate a cover from the first PDF page).

At a high level:

1. Install workspace dependencies with `pnpm install --frozen-lockfile`.
2. Provide a production `DATABASE_URL` and a writable, persistent
   `UPLOAD_DIR`.
3. Generate the Prisma client and apply committed migrations:

   ```bash
   pnpm --filter backend exec prisma generate
   pnpm --filter backend exec prisma migrate deploy
   ```

4. Build and run the backend:

   ```bash
   pnpm --filter backend build
   pnpm --filter backend start:prod
   ```

5. Build the frontend with `VITE_API_URL` set and serve the resulting
   `apps/frontend/dist` directory using a web server.

The API must be supervised by a process manager or service manager, such as
systemd, and restarted automatically after host reboots. Do not use
`start:dev` in production.

### 7. Kubernetes or other orchestration

Kubernetes and similar orchestrators are possible, but no manifests or
Helm chart are included. Provide separate frontend and backend workloads, a
private database endpoint, persistent upload storage, ingress/TLS, health
probes, secrets, and a one-shot release job for Prisma migrations. Configure
upload persistence across backend pod replacements or use object storage.

### Unsupported without additional services or code

- **Basic shared hosting:** usually cannot run the NestJS Node service,
  PostgreSQL, or persistent upload storage. It can host only the static
  frontend if the API is hosted elsewhere.
- **Pure serverless/ephemeral functions:** not suitable as-is because the
  backend expects writable persistent local storage for uploaded PDFs and
  streams those files. It would need durable object storage and compatible
  request/streaming limits.
- **Frontend-only hosting:** provides no API, database, authentication,
  uploads, or checkout; deploy a backend and database as well.

## Configuration reference

Copy `.env.example` for local Compose use. Never commit `.env` or paste
production secret values into source control.

| Variable | Used by | Purpose |
|---|---|---|
| `POSTGRES_USER` | Compose | PostgreSQL username |
| `POSTGRES_PASSWORD` | Compose | PostgreSQL password |
| `POSTGRES_DB` | Compose | Database name |
| `POSTGRES_PORT` | Compose | Host-published database port; do not publish publicly |
| `BACKEND_PORT` | Compose | Host-published backend port |
| `FRONTEND_PORT` | Compose | Host-published frontend port |
| `DATABASE_URL` | Backend/Prisma | PostgreSQL connection string; Compose constructs it using the `database` service name |
| `PORT` | Backend | HTTP listen port; defaults to `3000` |
| `UPLOAD_DIR` | Backend/seed | Directory for PDFs and cover images; it must be writable and durable |
| `VITE_API_URL` | Frontend build | Full API base URL, including `/api`; frontend runtime default is `http://localhost:3000/api`, but sitemap generation requires it explicitly |
| `SITE_URL` | Frontend build | Public site origin without a path; required to generate canonical sitemap and robots URLs |
| `FRONTEND_URL` | Payment return | Public frontend URL used after Chapa returns |
| `PUBLIC_BACKEND_URL` | Payment callbacks | Public backend base URL used to construct default callback and return URLs |
| `CHAPA_CALLBACK_URL` | Payment service | Public HTTPS callback URL |
| `CHAPA_RETURN_URL` | Payment service | Public HTTPS return URL |
| `CHAPA_TEST_PRIVATE_KEY` | Payment service | Chapa test private key; required to initialize and verify checkout |

The example environment file also contains `CHAPA_MODE` and
`CHAPA_TEST_PUBLIC_KEY`; the current backend does not read those variables.
The backend currently uses the private test key and Chapa's hosted-payment
API. Checkout requires a configured private key and callback/return URLs
starting with `https://`; those URLs must reach the running backend. A
successful payment creates the order and library records after verification.

Do not put secrets in `VITE_*` variables: Vite embeds them in the public
frontend bundle. The Chapa private key belongs only in the backend's secret
configuration.

## Database, uploads, and releases

The database and uploaded files are separate persistent data stores. Back
up both together:

- PostgreSQL contains users, books, file names, orders, library items,
  reading progress, sessions, and payment attempts.
- `UPLOAD_DIR` contains the uploaded PDF and image bytes referenced by those
  database records.

If a database is restored without its matching uploads, book records may
refer to missing files. If uploads are restored without the database, files
will be orphaned.

The repository includes:

```bash
./scripts/backup.sh
./scripts/restore.sh backups/TIMESTAMP
```

These scripts require the Docker Compose environment and `.env`. A backup
contains a copy of `.env`, the database dump, and the uploads archive; keep
the backup directory private and store an additional copy off-host. Restore
is destructive: it replaces the configured database and clears the uploads
volume before restoring. Read the script prompts and verify the target
environment before confirming.

For production releases, apply migrations with `prisma migrate deploy` as
part of a controlled release. Do not use `prisma migrate reset` or `prisma
db pull` on a live deployment. Commit migration files and deploy them
alongside the application version that requires them.

## Domains, reverse proxy, and health checks

A common domain arrangement is:

| Public URL | Destination |
|---|---|
| `https://books.example.com/` | Frontend static site |
| `https://api.example.com/api/*` | NestJS API |
| `https://api.example.com/api/health` | API health check |

Alternatively, a reverse proxy can serve the frontend and proxy `/api/*` to
the backend under one origin. Configure the frontend's `VITE_API_URL` to
match the chosen arrangement. Keep the database private.

Use `/api/health` for an HTTP health check. It returns JSON with `status:
"ok"` when the NestJS process is running. It is not a full database-readiness
check; ensure PostgreSQL is available separately through orchestration
health checks and deployment monitoring.

The backend CORS policy in `apps/backend/src/main.ts` currently allows only
`http://localhost:5173`. For cross-origin production hosting, make this
configurable and allow only the production frontend origin(s); do not use a
wildcard with credentials. Same-origin reverse-proxy deployments generally
avoid browser CORS because the browser sees one origin.

## Production-readiness checklist

The current app is a working demonstration, not yet a hardened public
marketplace. Before accepting real users or data:

- Replace the development Compose setup with production images/configuration
  and a production web server for the frontend.
- Configure and verify HTTPS for all public traffic.
- Do not expose PostgreSQL, Prisma Studio, or internal backend ports to the
  public internet.
- Change the hard-coded CORS origin for the deployment.
- Review authentication and authorization before public use. The current
  middleware accepts `x-user-id` for seeded `@selfpublish.test` accounts;
  demo identities and this development authorization behavior must not be
  relied on for a public production service.
- The bootstrap administrator signs in without a password. Keep this
  passwordless admin flow limited to a private demonstration until an
  authenticated production administrator setup is implemented.
- Replace all example credentials with unique strong values and store
  secrets outside the repository.
- Decide whether Chapa test-mode checkout is appropriate. Do not use test
  keys for live payments; configure and verify the provider's production
  credentials and callback requirements before enabling live checkout.
- Confirm durable storage, backup retention, and a tested restore procedure
  for both PostgreSQL and uploads.
- Set request size limits consistently with the 40 MB PDF upload and 5 MB
  cover upload limits.
- Monitor `/api/health`, backend logs, database health, disk usage, and
  upload failures.
- Review privacy, terms, moderation, and data-retention requirements for the
  locations where the service and its users will operate.

## Useful commands

```bash
# Start/rebuild the local stack
docker compose up -d --build

# Inspect services and logs
docker compose ps
docker compose logs --tail=100 backend
docker compose logs --tail=100 frontend
docker compose logs --tail=100 database

# Verify API
curl -fsS http://localhost:3000/api/health

# Apply pending migrations in the Compose backend
docker compose exec backend pnpm exec prisma migrate deploy

# Stop services without deleting persistent volumes
docker compose down
```

Never use `docker compose down -v` as routine cleanup: it deletes database
and upload volumes.
