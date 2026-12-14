# SelfPublish — Project Handoff and Implementation Brief

> **Purpose:** This document is the working handoff for an AI coding assistant. Read it before making changes. It records the known project state, repository locations, architecture, completed setup, constraints, and the recommended implementation sequence.
>
> **Hosting:** See [HOSTING.md](./HOSTING.md) for deployment options, configuration, and production-readiness notes.
>
> **Last known project update:** 2026-12-09  
> **Repository:** `~/Projects/SelfPublish`  
> **Git branch:** `main`  
> **Latest known commit:** `1fb5a67` — `some more chore: initialize development environment`

---

## 1. Project overview

**SelfPublish** is an ebook marketplace and self-publishing platform. Authors can upload and manage books, readers can browse and purchase books through a simulated checkout, and administrators can review and moderate the platform.

The application is intended to be a working full-stack demonstration, not merely a static mockup.

### Product scope and assignment constraints

- Reading is **online only**. Do not implement ebook downloads as the reader's primary workflow.
- Purchases are **simulated**. Do not integrate a real payment gateway.
- A simulated purchase should still create the appropriate database records so that a reader's library and order history work.
- Keep the existing technology stack. Do not migrate the project to another framework or hosted backend.
- The intended MVP book format is PDF. EPUB support can be considered later only if time permits.
- The assignment is time-constrained, so prioritize complete, demonstrable user journeys over optional polish.
- There are three application roles: `ADMIN`, `AUTHOR`, and `READER`.

## 2. Technology stack — retain this

| Layer | Current technology |
|---|---|
| Monorepo / package manager | pnpm workspaces |
| Frontend | React 19, TypeScript, Vite 8 |
| Frontend HTTP client | Axios |
| Backend | NestJS 12, TypeScript |
| ORM / database client | Prisma 7.10.1 |
| Prisma PostgreSQL adapter | `@prisma/adapter-pg` |
| Database driver | `pg` |
| Database | PostgreSQL 17 |
| Runtime / containers | Node.js 24, Docker-compatible Compose via Podman Compose |
| Development OS | NixOS |

Do not replace React/Vite with Next.js, NestJS with another backend, PostgreSQL with Supabase, or Prisma with another ORM.

## 3. Repository location and structure

The repository is at:

```text
~/Projects/SelfPublish
```

Known top-level structure:

```text
SelfPublish/
├── apps/
│   ├── backend/
│   │   ├── Dockerfile
│   │   ├── package.json
│   │   ├── prisma.config.ts
│   │   ├── prisma/
│   │   │   └── migrations/
│   │   │       ├── 20261209063723_selfpublish_init/
│   │   │       │   └── migration.sql
│   │   │       └── migration_lock.toml
│   │   └── src/
│   │       ├── admin/
│   │       │   ├── admin.controller.ts
│   │       │   └── admin.module.ts
│   │       ├── auth/
│   │       │   ├── auth.controller.ts
│   │       │   └── auth.module.ts
│   │       ├── books/
│   │       │   ├── books.controller.ts
│   │       │   ├── books.module.ts
│   │       │   └── books.service.ts
│   │       ├── prisma/
│   │       │   ├── schema.prisma
│   │       │   ├── seed.mjs
│   │       │   └── ... Prisma service/module files
│   │       ├── app.controller.ts
│   │       ├── app.module.ts
│   │       └── main.ts
│   └── frontend/
│       ├── Dockerfile
│       ├── package.json
│       └── src/
│           └── ... inspect current files before editing
├── packages/
├── scripts/
│   ├── backup.sh
│   └── restore.sh
├── docker-compose.yml
├── package.json
├── pnpm-lock.yaml
├── pnpm-workspace.yaml
├── README.md
└── SelfPublish.zip
```

This is a known structure, not a guarantee that every unlisted file is absent. Inspect the current tree before creating duplicate files.

Useful inspection commands:

```bash
cd ~/Projects/SelfPublish

find apps/backend/src -maxdepth 3 -type f | sort
find apps/frontend/src -maxdepth 4 -type f | sort
find packages -maxdepth 3 -type f | sort
```

## 4. Docker Compose services and local URLs

The project uses three Compose services:

| Service | Purpose | Host port |
|---|---|---:|
| `database` | PostgreSQL 17 | `5432` |
| `backend` | NestJS API | `3000` |
| `frontend` | Vite development server | `5173` |

Known local URLs:

- Frontend: `http://localhost:5173`
- Backend API base: `http://localhost:3000/api`
- Backend health endpoint: `http://localhost:3000/api/health`
- PostgreSQL host port: `localhost:5432`

Port `5555` was previously mapped for Prisma Studio, but Prisma Studio was not needed and is **not part of the required development workflow**. Do not spend time trying to make Studio work unless explicitly requested.

### Compose configuration notes

The backend service:
- Builds from `apps/backend/Dockerfile`.
- Mounts `./apps/backend` at `/app/apps/backend`.
- Mounts `./packages` at `/app/packages`.
- Uses the named `backend_node_modules` volume.
- Mounts the `book_uploads` volume at `/app/uploads`.
- Receives `DATABASE_URL`, `UPLOAD_DIR=/app/uploads`, and `PORT=3000`.
- Depends on the database health check.

The frontend service:
- Builds from `apps/frontend/Dockerfile`.
- Publishes port `5173`.
- Mounts frontend source and `packages`.
- Uses the named `frontend_node_modules` volume.

Named volumes include:
- `postgres_data`
- `backend_node_modules`
- `frontend_node_modules`
- `book_uploads`

**Data safety rule:** Never run `docker compose down -v`, `docker volume prune`, `prisma migrate reset`, or otherwise delete/recreate database volumes as a routine troubleshooting step. The existing PostgreSQL volume may contain application data from previous development seeds.

The environment is NixOS, where `docker compose` invokes an external Podman Compose provider. Output may mention `/etc/profiles/per-user/unitrix/bin/docker-compose`; that is expected in this setup and does not by itself indicate an error.

### Common safe development commands

Run from the repository root:

```bash
docker compose ps
docker compose up -d
docker compose logs --tail=80 backend
docker compose logs --tail=80 frontend
docker compose logs --tail=80 database
docker compose restart backend
docker compose restart frontend
```

Rebuild a service only when its Dockerfile, dependencies, or build context require it:

```bash
docker compose up -d --build backend
docker compose up -d --build frontend
```

## 5. Package manager and dependency-install details

- The repository uses pnpm workspaces.
- Root `pnpm-workspace.yaml` includes `apps/*` and `packages/*`.
- The workspace has an `allowBuilds` list. The known working configuration includes:

```yaml
packages:
  - 'apps/*'
  - 'packages/*'

allowBuilds:
  esbuild: true
  '@prisma/engines': true
  prisma: true
```

This was needed because pnpm 12.26.0 blocks dependency build scripts unless allowed. Do not remove the `esbuild`, `@prisma/engines`, or `prisma` build permissions without a reason.

The frontend Dockerfile was corrected to use:

```dockerfile
CMD ["pnpm", "exec", "vite", "--host", "0.0.0.0"]
```

The previous `pnpm run dev -- --host ...` invocation passed an extra `--` and did not expose Vite correctly.

### Important named-volume behavior

A named volume mounted at `/app/node_modules` or another dependency directory can hide dependencies installed in the image layer. This happened with `frontend_node_modules`: the image built successfully, but the running container could not find Vite because the old volume masked the installed modules.

The resolution was to stop and remove only the frontend container, remove only `selfpublish_frontend_node_modules`, then recreate the frontend service. The new volume was created and Vite started successfully.

If a similar missing-module error occurs, first identify the exact volume and service. Do not remove `postgres_data` or use `down -v`.

### Lockfile synchronization

`tsx@^4.23.15` was added to `apps/backend/package.json` from inside the backend container. This initially left `pnpm-lock.yaml` stale and caused `ERR_PNPM_OUTDATED_LOCKFILE` during image builds. The lockfile was subsequently synchronized. Keep package manifests and the root lockfile in sync whenever dependencies change.

## 6. Backend: known modules, routes, and behavior

The backend is a NestJS application. Its logs showed successful compilation with zero errors and successful startup. The following routes were registered in the last observed backend startup:

| Method | Route | Purpose inferred from route |
|---|---|---|
| GET | `/api` | API welcome/status |
| GET | `/api/health` | Health check |
| GET | `/api/auth/demo-users` | List demo accounts |
| POST | `/api/auth/demo-login` | Demo login |
| GET | `/api/categories` | List categories |
| GET | `/api/books` | Browse/list books |
| GET | `/api/books/mine` | Author's own books |
| POST | `/api/books/upload` | Upload a book |
| PATCH | `/api/books/:id` | Update a book |
| DELETE | `/api/books/:id` | Delete a book |
| GET | `/api/books/:id` | Book details |
| POST | `/api/books/:id/purchase` | Simulated purchase |
| GET | `/api/library` | Reader's library |
| GET | `/api/library/:bookId/read` | Read/access a library book |
| GET | `/api/library/:bookId/progress` | Get reading progress |
| POST | `/api/library/:bookId/progress` | Save reading progress |
| GET | `/api/admin/stats` | Admin dashboard statistics |
| GET | `/api/admin/books` | Admin book moderation list |
| PATCH | `/api/admin/books/:id/approve` | Approve a book |
| PATCH | `/api/admin/books/:id/reject` | Reject a book |
| GET | `/api/admin/users` | Admin user list |
| GET | `/api/admin/orders` | Admin order list |

**Important:** The route table is based on NestJS startup logs. Before integrating the frontend, inspect the actual controllers and services to establish exact request bodies, query parameters, response shapes, validation rules, and authentication requirements. Do not invent API payloads based only on route names.

Backend source locations:

```text
apps/backend/src/main.ts
apps/backend/src/app.module.ts
apps/backend/src/auth/
apps/backend/src/books/
apps/backend/src/admin/
apps/backend/src/prisma/
```

## 7. Prisma and database state

### Prisma configuration

Known Prisma config location:

```text
apps/backend/prisma.config.ts
```

It points to this schema:

```text
apps/backend/src/prisma/schema.prisma
```

It configures migrations under:

```text
apps/backend/prisma/migrations/
```

The seed command is:

```text
pnpm exec tsx src/prisma/seed.mjs
```

The Prisma generator had been configured to output to:

```text
apps/backend/src/generated/prisma
```

The seed file imports the generated Prisma client from the corresponding `src/generated/prisma` location. Verify actual imports before changing the generator output or moving generated files. Do not assume stale generated artifacts elsewhere in the backend are authoritative.

### Known data models

The original application schema contained eight models and two enums:

- `User`
- `Category`
- `Book`
- `Order`
- `OrderItem`
- `LibraryItem`
- `ReadingProgress`
- `Review`

Enums:
- `Role`: `ADMIN`, `AUTHOR`, `READER`
- `BookStatus`: `DRAFT`, `PENDING`, `APPROVED`, `REJECTED`

The exact fields and relations must be read from the **current** `apps/backend/src/prisma/schema.prisma`. Do not recreate or guess the schema from this summary.

### Database initialization completed

These commands were successfully run earlier:

```bash
docker compose exec backend pnpm exec prisma generate
docker compose exec backend pnpm exec prisma migrate dev --name selfpublish_init
docker compose exec backend pnpm exec prisma db seed
```

The initial migration was created at:

```text
apps/backend/prisma/migrations/20261209063723_selfpublish_init/migration.sql
```

The current seed script is a minimal bootstrap: on a fresh database it creates
the passwordless `admin@selfpublish.test` administrator and standard book
categories only. It no longer creates demo reader/author accounts, sample
books, or uploaded PDFs. It does not remove existing users, books, or files
from an already initialized database or uploads volume. For clean hosting
instructions, see [HOSTING.md](./HOSTING.md).

### Prisma introspection note — inspect before changing schema

A later diagnostic command succeeded:

```bash
docker compose exec backend pnpm exec prisma db pull
```

It reported:

```text
Datasource "db": PostgreSQL database "selfpublish", schema "public" at "database:5432"
Introspected 8 models and wrote them into src/prisma/schema.prisma
```

This means the current schema file may have been rewritten by introspection. Before editing models or making migrations, inspect:

```bash
git diff -- apps/backend/src/prisma/schema.prisma
git status --short
```

The successful introspection confirms PostgreSQL connectivity and that Prisma can read the database schema. It does not prove that every desired application-level Prisma model definition or generator setting remains exactly as it was before introspection.

**Never run `prisma db pull` casually**, because it writes to the schema file. Do not run `migrate reset`. Preserve the current migration history and seeded data.

## 8. Bootstrap administrator and roles

On a fresh database, the seed creates this initial administrator:

| Role | Email |
|---|---|
| Administrator | `admin@selfpublish.test` (passwordless demo sign-in) |

The login screen defaults to this account when no email or password is
entered. This bootstrap access remains so the initial administrator can
approve additional administrator applications. Keep it private/demo-only
until production authentication is in place.

The existing development database may still contain reader/author demo users
and sample books created by an earlier version of the seed; the current seed
does not delete them. Do not copy that database or its uploads into a clean
hosting deployment.

Authentication details are implemented in:
- `apps/backend/src/auth/auth.controller.ts`
- `apps/backend/src/auth/auth.module.ts`
- the seed file `apps/backend/src/prisma/seed.mjs`

There is a `GET /api/auth/demo-users` endpoint and a `POST /api/auth/demo-login` endpoint. Inspect their exact contract before implementing the login UI.

Use role-aware navigation and protect role-specific pages. Do not treat frontend-only route hiding as security: backend authorization must enforce access to admin and author operations.

## 9. Frontend: current state and next inspection

The frontend is currently a React/Vite starter integration/status page, not the completed marketplace. It has shown a page similar to:

```text
SelfPublish
React + NestJS Integration
Backend status: ok
SelfPublish API is running!
Last checked: ...
```

The frontend container now starts successfully. Last observed Vite output:

```text
VITE v8.4.1 ready
Local:   http://localhost:5173/
Network: http://10.89.0.250:5173/
```

Frontend paths to inspect before editing:

```text
apps/frontend/package.json
apps/frontend/src/App.tsx
apps/frontend/src/main.tsx
apps/frontend/src/
```

The exact frontend source tree and current contents of `App.tsx` have **not yet been provided**. Inspect them rather than assuming a particular starter template or overwriting files blindly.

Frontend dependency notes:
- React 19.3.1
- ReactDOM
- Axios 1.22.0
- Vite 8
- TypeScript 6

No UI component library was known to be installed. Avoid adding large dependencies unless they provide clear value under the time constraint.

## 10. Product features to implement

Prioritize complete user journeys, with reusable components and a consistent visual system.

### A. Public marketplace

- Responsive navigation/header.
- Marketplace homepage with hero/intro section.
- Featured and recently added books.
- Browse all approved books.
- Search books by title/author (use backend capabilities if available; otherwise add the smallest necessary backend support).
- Browse/filter by category.
- Book detail page with cover, title, author, description, category, price, and purchase action.
- Loading, empty, and error states.

Only approved/published books should appear in the public marketplace. Verify the backend's current status filtering.

### B. Authentication and role-aware navigation

- Login screen using the existing demo-login endpoint.
- Registration only if the backend already supports it or it can be added safely and quickly. Do not present a nonfunctional registration form as complete.
- Persist the session/token using the existing backend authentication contract.
- Logout.
- Role-aware navigation:
  - Reader: marketplace, library, account.
  - Author: author dashboard, my books, upload book.
  - Admin: admin dashboard and moderation.
- Handle expired/invalid sessions and unauthorized API responses.

### C. Reader experience

- Reader dashboard/library showing purchased books.
- Simulated purchase/checkout flow.
- Purchased book appears in library after successful purchase.
- Online PDF reader. Do not make download the main reading action.
- Load book content through a backend-protected endpoint or route.
- Save and restore reading progress.
- Handle books already purchased and unavailable/rejected books.

Check how the current backend serves files and whether `GET /api/library/:bookId/read` returns a URL, stream, or another response. Do not expose arbitrary filesystem paths.

### D. Author experience

- Author dashboard.
- List own books and their statuses.
- Upload a PDF and cover image if supported by current backend validation.
- Edit title, description, category, and price.
- Save draft and submit for review.
- Show pending/approved/rejected states and rejection feedback if supported.
- Basic sales/order summary if data is available.

Inspect upload limits, accepted MIME types, field names, storage naming, and ownership checks in `books.controller.ts` and `books.service.ts`.

### E. Admin experience

- Dashboard statistics.
- Pending book moderation queue.
- Book detail/preview where feasible.
- Approve/reject books.
- User list.
- Order list.
- Clear status labels and confirmations for moderation actions.

Admin pages must be protected by backend authorization, not just hidden links.

## 11. Suggested implementation order

Because the project is time-constrained, implement in vertical slices:

1. **Inspect existing code and contracts.**
   - Read frontend files.
   - Read backend controllers/services.
   - Read current Prisma schema.
   - Check the current git status.
2. **Build the marketplace shell.**
   - App layout, header, routes, responsive styling.
   - Fetch categories and approved books.
   - Book cards and book details.
3. **Wire demo authentication.**
   - Login, session state, role-aware navigation.
4. **Complete the reader path.**
   - Purchase simulation → library → online reading → progress.
5. **Complete the author path.**
   - Upload → draft/submit → manage books.
6. **Complete the admin path.**
   - Moderate → manage users/orders → stats.
7. **Test the three demo roles end-to-end.**
8. **Fix errors and polish.**
   - Loading/error/empty states.
   - Responsive layout.
   - Accessibility basics.
   - README and final demonstration instructions.

Do not spend the remaining assignment time on Prisma Studio, EPUB support, real payments, elaborate analytics, or unnecessary infrastructure refactors.

## 12. API integration and coding requirements

- Use the existing backend API. Do not duplicate business logic in the frontend.
- Centralize Axios configuration and API base URL.
- Use TypeScript types for API request and response data.
- Avoid `any` unless there is a specific reason.
- Keep components reasonably small and reusable.
- Keep role/session state in one coherent place.
- Handle network errors and loading states.
- Do not hardcode book records in the UI when the backend already returns data.
- Do not claim a workflow works until it is connected to the backend and tested.
- Preserve the existing NestJS/Prisma structure unless a small, justified change is needed.
- If changing the Prisma schema, create a migration; do not modify the database manually as a substitute.
- Keep migration files committed.
- Update `pnpm-lock.yaml` whenever dependencies change.
- Avoid adding dependencies that duplicate existing capabilities.
- Do not edit generated Prisma client files manually.

## 13. Git state and files to be mindful of

The latest known commit:

```text
1fb5a67 some more chore: initialize development environment
```

It included 23 changed files and added the initial migration. It also included:

```text
SelfPublish.zip
```

Before making changes, inspect:

```bash
git status --short
git log -1 --oneline
```

Do not assume the working tree is clean just because the last shown prompt displayed `main` without a status marker.

The commit output also showed several files changing to executable mode (`100755`). Do not mass-change file permissions unless necessary.

Review `.gitignore` to ensure the following are not accidentally committed:
- `.env` and other secrets
- `node_modules`
- generated build output
- temporary uploads or user-uploaded books
- local database files
- runtime logs

The existing `SelfPublish.zip` was committed. Check whether it is an intentional deliverable or an accidental archive before replacing/removing it. Do not delete it without checking.

## 14. Environment and secrets

- The project uses a root `.env` file for Compose variables.
- The actual `.env` values have not been recorded in this handoff and should not be requested or pasted into chat.
- Do not print secrets in logs or diagnostic output.
- The user said secrets are not a major concern for this assignment, but avoid unnecessarily exposing credentials.
- The backend's `DATABASE_URL` is assembled from Compose environment variables and connects to host `database` on port `5432` from inside the Compose network.
- From the host, PostgreSQL is published on `localhost:5432` if a host-side tool needs it.

## 15. Current known operational status

At the last confirmed check:

- PostgreSQL container: running and healthy.
- NestJS backend: running; TypeScript watch compilation reported zero errors; application started successfully.
- Frontend container: running; Vite 8.4.1 started and published port `5173`.
- Prisma database introspection: succeeded and detected eight models.
- Prisma Studio: intentionally not required; no need to start it.
- Current seed: creates only the initial admin account and categories on a fresh database; older local databases can retain previous sample records.
- Database volume: must be preserved.

The backend startup log registered all listed API routes. The frontend page was still the integration/status page, so the actual marketplace UI remained to be built.

## 16. First actions for the next AI coding session

Start by running the following from `~/Projects/SelfPublish`:

```bash
git status --short
git log -1 --oneline
find apps/frontend/src -maxdepth 4 -type f | sort
find apps/backend/src -maxdepth 3 -type f | sort
```

Then inspect these files (some paths may vary; verify first):

```bash
cat apps/frontend/package.json
cat apps/frontend/src/App.tsx
cat apps/frontend/src/main.tsx
cat apps/backend/src/auth/auth.controller.ts
cat apps/backend/src/books/books.controller.ts
cat apps/backend/src/books/books.service.ts
cat apps/backend/src/admin/admin.controller.ts
cat apps/backend/src/prisma/schema.prisma
cat apps/backend/prisma.config.ts
```

If the file is large, read it in sections. Do not blindly overwrite the app or schema.

### Immediate deliverable

Build a real, responsive SelfPublish marketplace homepage and book-browsing flow using the existing React/Vite frontend and current NestJS API. Start with the actual available API response shapes and database records. Keep the existing Docker setup running.

After the marketplace is working, proceed to authentication and the reader, author, and admin flows.

---

## 17. Instructions to the AI assistant working from this handoff

1. Treat this document as a snapshot of the last known state, not proof that files have not changed since it was written.
2. Verify current repository contents and `git status` before editing.
3. Use the existing stack and repository paths.
4. Do not repeat already completed infrastructure setup.
5. Do not reset, wipe, or recreate the PostgreSQL database or named data volumes.
6. Do not waste time on Prisma Studio; it is optional and intentionally out of scope.
7. Inspect backend contracts before writing frontend API calls.
8. Implement complete, testable vertical slices rather than disconnected mock screens.
9. Be explicit about which commands are safe and which modify schema/data.
10. Keep changes focused, explain which files were changed, and give exact commands to run and verify each implementation step.
