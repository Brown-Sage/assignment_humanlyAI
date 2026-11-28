# HelpDesk — Support Ticket Management System

A mini helpdesk application where users raise support tickets and administrators manage and resolve them. Built with **Node.js + Express (JavaScript)**, **PostgreSQL (Prisma ORM)**, and a **React (Vite)** frontend.

> Assignment: Full Stack Developer – Technical Assignment (HumanLi.ai)

## Quick Start

### Option 1 — Docker (local development)

```bash
export JWT_SECRET="$(openssl rand -hex 32)"
docker compose up --build
```

- Frontend: http://localhost:8080
- API: http://localhost:5000 · Swagger docs: http://localhost:5000/api/docs

To load the demo accounts into the local Docker database, run this in another terminal:

```bash
docker compose exec -e NODE_ENV=development server npm run seed
```

### Option 2 — Manual

**Prerequisites:** Node.js 22 (also used in CI), PostgreSQL ≥ 14.

1. **Database** — create a Postgres database and note the connection string.
2. **Server**

   ```bash
   cd server
   cp .env.example .env          # set DATABASE_URL for your local database
   npm ci
   npm run prisma:generate
   npm run prisma:deploy         # apply the checked-in migrations
   npm run seed                  # demo users + tickets
   npm run dev                   # http://localhost:5000
   ```

3. **Client** (new terminal)

   ```bash
   cd client
   npm ci
   npm run dev                   # http://localhost:5173 (proxies /api → :5000)
   ```

### Local demo accounts (after seeding)

| Role  | Email               | Password  |
| ----- | ------------------- | --------- |
| Admin | admin@helpdesk.com  | Admin@123 |
| User  | john@example.com    | User@123  |
| User  | jane@example.com    | User@123  |

## Features

- **Authentication** — register/login with bcrypt-hashed passwords and JWT (7-day expiry). Two roles: `USER` and `ADMIN`.
- **Role-based access control** — middleware checks the authenticated role; the ticket and comment services enforce ownership. Users can access their own tickets; admins can access all tickets.
- **Ticket management** — create, view, edit, delete; categories, priorities, statuses; case-insensitive title and description search, filtering, sorting, and pagination.
- **Comments** — ticket authors and admins can discuss on any accessible ticket.
- **Admin panel** — dashboard with ticket statistics (by status/priority/category), all-tickets view with filters, and a paginated activity log.
- **Event-driven workflow** — an in-process event bus emits domain events (`TICKET_CREATED`, `TICKET_UPDATED`, `STATUS_CHANGED`, `TICKET_RESOLVED`, `COMMENT_ADDED`). Decoupled listeners persist an **activity log** entry for every event and create **in-app notifications** (e.g. the ticket author is notified when an admin changes status or replies; admins are notified of new tickets/comments). Listeners are fire-and-forget — a logging failure never breaks the API request.
- **Security** — Helmet, production CORS allow-list, rate limiting on auth endpoints, Zod validation of request bodies and list queries, and a central error handler.
- **API docs** — OpenAPI 3 spec served via Swagger UI at `/api/docs`; [Postman collection](HelpDesk.postman_collection.json).
- **Tests** — 35 integration tests (auth, tickets, comments, RBAC, event side-effects) using Node's built-in test runner + Supertest against a real Postgres test database.
- **Docker** — one command runs Postgres + API + frontend.

## Tech Stack & Decisions

| Layer     | Choice                          | Why |
| --------- | ------------------------------- | --- |
| Backend   | Node.js + Express (ESM, JS)     | Required stack; layered module structure (routes → controller → service → Prisma) keeps responsibilities separated |
| Database  | PostgreSQL + Prisma             | Relational data with FKs/enums/indexes; Prisma gives type-safe queries and declarative migrations |
| Auth      | JWT + bcryptjs                  | The API verifies signed tokens and checks their role claim. Role changes are reflected in newly issued tokens. |
| Validation| zod                             | Single schema per route, used by the `validate` middleware; errors returned as structured field lists |
| Events    | Node `EventEmitter`             | Zero-dependency in-process pub/sub, enough for this scale; listeners isolated from request lifecycle |
| Frontend  | React 18 + Vite + Tailwind CSS  | Fast DX; React Router; axios instance with token interceptor and 401 auto-logout |
| Testing   | `node --test` + Supertest       | Native ESM support without Babel; real Postgres test DB initialized with Prisma migrations |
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

Routes handle HTTP wiring and validation. Auth controllers and the ticket and comment services separate request handling from business rules, while the admin and notification routes query Prisma directly.

## Database Design

```
users ──1:N──> tickets ──1:N──> comments
  │                │  \
  │                │   ──1:N──> activity_logs
  │                └────1:N──> notifications
  └──1:N── comments / activity_logs / notifications
```

- **users** — `id (uuid PK)`, `name`, `email (unique)`, `passwordHash`, `role (USER|ADMIN)`, timestamps.
- **tickets** — `id`, `title`, `description`, enum fields `category`, `priority`, and `status`, `authorId → users.id` (cascade delete), and timestamps. Indexes on `authorId`, `status`, `priority`, and `createdAt` support listing and filtering.
- **comments** — `id`, `body`, `ticketId → tickets.id` (cascade), `authorId → users.id`, `createdAt`. Index on `ticketId`.
- **activity_logs** — records domain events with `type`, `message`, `metadata (jsonb)`, and nullable `ticketId`/`actorId` (actor set-null on user deletion).
- **notifications** — per-user: `userId`, `ticketId`, `type`, `message`, `isRead`. Composite index on `(userId, isRead)` for the unread-count query.

Design notes:
- **Cascading deletes**: deleting a ticket removes its comments, logs and notifications; deleting a user removes their tickets/comments/notifications.
- **Enums enforced in Postgres** (not just app code) so invalid states cannot be persisted.
- **Ownership checks live in the service layer** — controllers/middleware handle *authentication* and *role*, services verify *resource ownership*, so the rules are enforced no matter which route calls them.

## API Overview

Interactive docs: **`/api/docs`** (Swagger UI) · [OpenAPI spec](server/src/docs/openapi.yaml) · [Postman collection](HelpDesk.postman_collection.json).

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

Errors return `{ "error": "message" }` with optional validation details. Reading or commenting on another user's ticket returns `403`; editing or deleting it returns `404`.

## Event Flow Example

1. Admin calls `PATCH /api/tickets/:id/status` → service updates the row.
2. Service emits `STATUS_CHANGED` (and `TICKET_RESOLVED` if new status is `RESOLVED`).
3. **activityLogger** listener inserts an `ActivityLog` row.
4. **notificationHandler** listener creates a `Notification` for the ticket's author.
5. The HTTP response is already on its way — events never block it.

## Testing

From the repository root, start PostgreSQL with Docker Compose, install the test dependencies, and run the suite:

```bash
docker compose up -d --wait db
cd server
npm ci
npm run prisma:generate
TEST_DATABASE_URL='postgresql://postgres:postgres@localhost:5432/helpdesk_test' npm test
```

The suite covers registration/login, token guards, RBAC (403s), ownership hiding (404s), CRUD, filters/search/pagination, comments, and the event side-effects (activity logs + notifications created asynchronously).

For an existing PostgreSQL server, set `TEST_DATABASE_URL` to a dedicated database whose name ends in `_test`. Prisma applies migrations and creates the database if needed and the configured account has permission. The suite clears the app tables between test cases; use separate databases for simultaneous runs. With no override, the runner expects `postgresql://postgres@localhost:5433/helpdesk_test`.

[GitHub Actions](.github/workflows/ci.yml) runs the 35 integration tests against PostgreSQL and builds the frontend on pushes to `main` and on pull requests.

## Deployment

Create a [Neon](https://neon.com/) PostgreSQL database and connect both Render services to the same GitHub repository. Set `NODE_VERSION=22` on both services to match CI.

| Setting | Render Web Service (API) | Render Static Site (frontend) |
| --- | --- | --- |
| Root directory | `server` | `client` |
| Build command | `npm ci --include=dev && npm run prisma:generate` | `npm ci --include=dev && npm run build` |
| Start command | `npm run prisma:deploy && npm start` | — |
| Publish directory | — | `dist` |

- **API environment:** Set `DATABASE_URL` to Neon's direct connection string, `JWT_SECRET` to a generated secret (`openssl rand -hex 32`), `NODE_ENV=production`, and `CORS_ORIGIN` to the frontend's HTTPS origin (no trailing slash). Render provides `PORT`.
- **Frontend environment:** Set `VITE_API_URL` to the API's HTTPS URL ending in `/api`. Add a **Rewrite** from `/*` to `/index.html` so opening or refreshing a ticket URL works.
- **Admin account:** Register a dedicated account with a unique password, then promote it from the production database console with `UPDATE users SET role = 'ADMIN' WHERE email = '<admin-email>' AND role = 'USER';`. Sign in again to receive a token with the new role. The demo seed is for local use only.

The frontend URL is the live demo. The API's `/health` and `/api/docs` endpoints are available on the API URL. Render's free API service can take about a minute to wake after inactivity.

## Notes for Reviewers

- The event system is intentionally simple (in-process bus). For a multi-instance deployment I'd swap the bus for Redis pub/sub or a durable queue (BullMQ) behind the same `emit()` interface — listeners and payloads wouldn't change.
- Login and registration share a rate limit of 20 requests per 15 minutes per IP as seen by Express. `/me` fetches the current profile from the database; protected routes authorize based on the signed token's role claim.
- Priority is admin-controlled by design: reporters set urgency when creating a ticket, but re-prioritization is a support-team decision.
