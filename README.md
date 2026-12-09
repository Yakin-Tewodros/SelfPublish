# SelfPublish MVP — backend batch 1

This is an overlay for the existing NestJS + Prisma 7 monorepo. It does not change Docker Compose, the Prisma adapter, the React app, or existing database volumes.

## Included

- Prisma schema: users, roles, categories, books, orders, library items, reading progress, and reviews.
- Seeded demo users and sample books, plus a tiny generated sample PDF stored in `UPLOAD_DIR`.
- Demo role-switch login.
- PDF upload with a 40 MB limit and pending approval.
- Author book listing/edit/delete (approved books cannot be deleted by authors).
- Admin statistics, approval/rejection, users, and orders.
- Simulated purchase that creates an order and grants library access.
- Online PDF streaming endpoint that verifies reader library ownership.

## Apply the overlay

Extract this archive from the repository root. Its paths start with `apps/backend/` and will overlay the corresponding files.

Then start the database/backend containers and run the Prisma commands:

```bash
docker compose up -d --build database backend
docker compose exec backend pnpm exec prisma generate
docker compose exec backend pnpm exec prisma migrate dev --name selfpublish_mvp
docker compose exec backend pnpm exec prisma db seed
```

If the backend container cannot stay running yet, run the migration and seed commands using a one-off container:

```bash
docker compose run --rm backend pnpm exec prisma migrate dev --name selfpublish_mvp
docker compose run --rm backend pnpm exec prisma db seed
```

Use the normal `exec` commands when possible. Do not use `docker compose down -v`; that would delete the existing PostgreSQL and upload volumes.

## Demo accounts

- `admin@selfpublish.test`
- `author@selfpublish.test`
- `reader@selfpublish.test`

There are no passwords. This is an assignment-only role switch, not production authentication. The frontend will store the selected demo account and send its database ID in the `x-user-id` header. The API verifies the account and role for protected operations.

## Routes

- `GET /api/auth/demo-users`
- `POST /api/auth/demo-login` with `{ "email": "reader@selfpublish.test" }`
- `GET /api/categories`
- `GET /api/books?search=&category=` — approved books only
- `GET /api/books/:id` — approved book detail
- `GET /api/books/mine` — author books
- `POST /api/books/upload` — multipart fields: `title`, `description`, `price`, optional `categoryId`, and `file` (PDF)
- `PATCH /api/books/:id` — edit an author's own book
- `DELETE /api/books/:id` — delete an author's own non-approved book
- `POST /api/books/:id/purchase` — simulated reader purchase
- `GET /api/library` — reader library
- `GET /api/library/:bookId/read` — authorized inline PDF stream
- `GET /api/library/:bookId/progress`
- `POST /api/library/:bookId/progress` with `{ "pageNumber": 2 }`
- `GET /api/admin/stats`
- `GET /api/admin/books`
- `PATCH /api/admin/books/:id/approve`
- `PATCH /api/admin/books/:id/reject` with optional `{ "reason": "..." }`
- `GET /api/admin/users`
- `GET /api/admin/orders`

All routes are under `/api` due to the existing Nest global prefix.

## MVP limitations

- Demo role-switch login is not production authentication: no passwords, sessions, password hashing, or real security boundary.
- PDF only; EPUB support is intentionally out of scope for the time-limited assignment.
- Payments are simulated. A completed demo order is created and access is granted immediately.
- PDF reading access is checked against the reader's library, but this is not DRM and cannot prevent screenshots or copying by a determined user.
