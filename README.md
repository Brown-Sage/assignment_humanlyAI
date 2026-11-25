# HelpDesk — Support Ticket Management System

A mini helpdesk application where users raise support tickets and administrators manage and resolve them. Built with **Node.js + Express (JavaScript)**, **PostgreSQL (Prisma ORM)**, and a **React (Vite)** frontend.

> Assignment: Full Stack Developer – Technical Assignment (HumanLi.ai)

## Quick Start

### Option 1 — Docker (recommended)

```bash
docker compose up --build
```

- Frontend: http://localhost:8080
- API: http://localhost:5000 · Swagger docs: http://localhost:5000/api/docs

Then seed demo accounts (from the `server/` folder):

```bash
cd server
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/helpdesk?schema=public" npm run seed
```

### Option 2 — Manual

**Prerequisites:** Node.js ≥ 20, PostgreSQL ≥ 14.

1. **Database** — create a Postgres database and note the connection string.
2. **Server**

   ```bash
   cd server
   cp .env.example .env          # edit DATABASE_URL, JWT_SECRET
   npm install
   npx prisma migrate dev        # create schema
   npm run seed                  # demo users + tickets
   npm run dev                   # http://localhost:5000
   ```

3. **Client** (new terminal)

   ```bash
   cd client
   npm install
   npm run dev                   # http://localhost:5173 (proxies /api → :5000)
   ```

### Demo accounts (after seeding)

| Role  | Email               | Password  |
| ----- | ------------------- | --------- |
| Admin | admin@helpdesk.com  | Admin@123 |
| User  | john@example.com    | User@123  |
| User  | jane@example.com    | User@123  |

## Features

- **Authentication** — register/login with bcrypt-hashed passwords and JWT (7-day expiry). Two roles: `USER` and `ADMIN`.
- **Role-based access control** — role enforced by middleware; ticket ownership enforced in the service layer (users see/modify only their tickets; admins see everything; foreign tickets return 404 to avoid leaking existence).
- **Ticket management** — create, view, edit, delete; categories, priorities, statuses; full-text search, filtering (status/priority/category), sorting and pagination.
- **Comments** — ticket authors and admins can discuss on any accessible ticket.
- **Admin panel** — dashboard with ticket statistics (by status/priority/category), all-tickets view with filters, and a full activity log.
- **Event-driven workflow** — an in-process event bus emits domain events (`TICKET_CREATED`, `TICKET_UPDATED`, `STATUS_CHANGED`, `TICKET_RESOLVED`, `COMMENT_ADDED`). Decoupled listeners persist an **activity log** entry for every event and create **in-app notifications** (e.g. the ticket author is notified when an admin changes status or replies; admins are notified of new tickets/comments). Listeners are fire-and-forget — a logging failure never breaks the API request.
- **Security** — helmet, CORS allow-list, rate limiting on auth endpoints, zod input validation on every route, central error handler (no stack traces in production).
- **API docs** — OpenAPI 3 spec served via Swagger UI at `/api/docs`; Postman collection in `HelpDesk.postman_collection.json`.
- **Tests** — 37 integration tests (auth, tickets, comments, RBAC, event side-effects) using Node's built-in test runner + Supertest against a real Postgres test database.
- **Docker** — one command runs Postgres + API + frontend.

## Tech Stack & Decisions

| Layer     | Choice                          | Why |
| --------- | ------------------------------- | --- |
| Backend   | Node.js + Express (ESM, JS)     | Required stack; layered module structure (routes → controller → service → Prisma) keeps responsibilities separated |
| Database  | PostgreSQL + Prisma             | Relational data with FKs/enums/indexes; Prisma gives type-safe queries and declarative migrations |
| Auth      | JWT + bcryptjs                  | Stateless tokens; roles embedded in the token payload and re-checked server-side |
| Validation| zod                             | Single schema per route, used by the `validate` middleware; errors returned as structured field lists |
| Events    | Node `EventEmitter`             | Zero-dependency in-process pub/sub, enough for this scale; listeners isolated from request lifecycle |
| Frontend  | React 18 + Vite + Tailwind CSS  | Fast DX; React Router; axios instance with token interceptor and 401 auto-logout |
| Testing   | `node --test` + Supertest       | Native ESM support without Babel; real Postgres test DB with advisory-locked setup |
| Docs      | OpenAPI 3 + Swagger UI          | Executable documentation directly from the running API |

## Project Structure

```
├── docker-compose.yml
├── HelpDesk.postman_collection.json
├── server/
│   ├── prisma/            # schema.prisma, migrations, seed.js
│   ├── src/
│   │   ├── app.js         # express app assembly (exported for tests)
│   │   ├── index.js       # entrypoint + graceful shutdown
│   │   ├── config/        # env loading
│   │   ├── lib/           # prisma client, event bus
│   │   ├── middleware/    # auth (JWT/roles), validation, error handler
│   │   ├── events/        # event listeners (activity logger, notifications)
│   │   ├── modules/
│   │   │   ├── auth/          # schema, service, controller, routes
│   │   │   ├── tickets/
│   │   │   ├── comments/
│   │   │   ├── notifications/
│   │   │   └── admin/         # stats + activity logs
│   │   └── docs/openapi.yaml
│   └── tests/             # integration tests + helpers
└── client/
    └── src/
        ├── api/           # axios instance + interceptors
        ├── context/       # AuthContext (login/register/logout, /me)
        ├── components/    # Layout, badges, pagination
        └── pages/         # Login, Register, Tickets, TicketDetail,
                          # CreateTicket, AdminDashboard, ActivityLog, Notifications
```

Each backend module follows the same shape: **routes** (HTTP wiring + validation) → **controller** (request/response) → **service** (business rules + authorization) → **Prisma** (data access).

## Database Design

```
users ──1:N──> tickets ──1:N──> comments
  │                │  \
  │                │   ──1:N──> activity_logs
  │                └────1:N──> notifications
  └──1:N── comments / activity_logs / notifications
```

- **users** — `id (uuid PK)`, `name`, `email (unique)`, `passwordHash`, `role (USER|ADMIN)`, timestamps.
- **tickets** — `id`, `title`, `description`, `category`, `priority`, `status` (all enums), `authorId → users.id` (cascade delete), timestamps. Indexes on `authorId`, `status`, `priority`, `createdAt` (they back the list filters/sorts).
- **comments** — `id`, `body`, `ticketId → tickets.id` (cascade), `authorId → users.id`, `createdAt`. Index on `ticketId`.
- **activity_logs** — audit trail of every domain event: `type`, `message`, `metadata (jsonb)`, nullable `ticketId`/`actorId` (actor set-null on user deletion).
- **notifications** — per-user: `userId`, `ticketId`, `type`, `message`, `isRead`. Composite index on `(userId, isRead)` for the unread-count query.

Design notes:
- **Cascading deletes**: deleting a ticket removes its comments, logs and notifications; deleting a user removes their tickets/comments/notifications.
- **Enums enforced in Postgres** (not just app code) so invalid states cannot be persisted.
- **Ownership checks live in the service layer** — controllers/middleware handle *authentication* and *role*, services verify *resource ownership*, so the rules are enforced no matter which route calls them.

## API Overview

Interactive docs: **`/api/docs`** (Swagger UI) · raw spec: `server/src/docs/openapi.yaml`.

| Method | Endpoint                       | Auth        | Description |
| ------ | ------------------------------ | ----------- | ----------- |
| POST   | `/api/auth/register`           | public      | Register (role USER) |
| POST   | `/api/auth/login`              | public      | Login → JWT |
| GET    | `/api/auth/me`                 | any         | Current profile |
| GET    | `/api/tickets`                 | any         | List (users: own only; admins: all) + `page, limit, status, priority, category, search, sortBy, sortOrder` |
| POST   | `/api/tickets`                 | any         | Create ticket |
| GET    | `/api/tickets/:id`             | owner/admin | Details + comments |
| PATCH  | `/api/tickets/:id`             | owner/admin | Edit (users can't change `priority`) |
| DELETE | `/api/tickets/:id`             | owner/admin | Delete |
| PATCH  | `/api/tickets/:id/status`      | admin       | Change status |
| GET    | `/api/tickets/:id/comments`    | owner/admin | List comments |
| POST   | `/api/tickets/:id/comments`    | owner/admin | Add comment |
| GET    | `/api/notifications`           | any         | Own notifications + unread count |
| PATCH  | `/api/notifications/:id/read`  | any         | Mark read |
| PATCH  | `/api/notifications/read-all`  | any         | Mark all read |
| GET    | `/api/admin/stats`             | admin       | Dashboard statistics |
| GET    | `/api/admin/activity-logs`     | admin       | Paginated activity log |
| GET    | `/health`                      | public      | Liveness probe |

Error responses are consistent: `{ "error": "message" }` with optional `details` for validation failures; correct status codes (400 validation, 401 auth, 403 role/ownership, 404 existence-hiding, 409 conflicts).

## Event Flow Example

1. Admin calls `PATCH /api/tickets/:id/status` → service updates the row.
2. Service emits `STATUS_CHANGED` (and `TICKET_RESOLVED` if new status is `RESOLVED`).
3. **activityLogger** listener inserts an `ActivityLog` row.
4. **notificationHandler** listener creates a `Notification` for the ticket's author.
5. The HTTP response is already on its way — events never block it.

## Testing

```bash
cd server
npm test          # spins up against postgresql://postgres@localhost:5433/helpdesk_test
```

The suite covers registration/login, token guards, RBAC (403s), ownership hiding (404s), CRUD, filters/search/pagination, comments, and the event side-effects (activity logs + notifications created asynchronously).

The test harness creates `helpdesk_test`, applies migrations, and serializes setup across processes with a Postgres advisory lock. It expects a local Postgres on port 5433 (override with `TEST_DATABASE_URL`).

**Verification status:** 37/37 integration tests passing, plus a scripted end-to-end run covering every functional requirement of the assignment (auth/RBAC, ticket lifecycle, comments, all five domain events, pagination/sort/search/filter, dashboard stats).

## Deployment

- **DB**: Neon / Render Postgres (free tier) — copy the connection string into `DATABASE_URL`.
- **API**: Render — build `npm install && npx prisma generate`, start `npx prisma migrate deploy && npm start`, set `DATABASE_URL`, `JWT_SECRET`, `NODE_ENV=production`, `CORS_ORIGIN=<frontend-url>`.
- **Frontend**: Vercel — set `VITE_API_URL=https://<api-url>/api` (or rely on same-domain proxy), build `npm run build`.
- Seed production data (optional): run `npm run seed` once against the production `DATABASE_URL`.

## Notes for Reviewers

- The event system is intentionally simple (in-process bus). For a multi-instance deployment I'd swap the bus for Redis pub/sub or a durable queue (BullMQ) behind the same `emit()` interface — listeners and payloads wouldn't change.
- Login rate limiting (20 req / 15 min / IP) protects credential stuffing; JWTs carry `sub`, `role`, `email` and are re-verified against the DB for `/me`.
- Priority is admin-controlled by design: reporters set urgency when creating a ticket, but re-prioritization is a support-team decision.
