# Pastebin Lite

A production-quality, anonymous-first Pastebin web application backed by PostgreSQL with atomic concurrency-safe view counting, deterministic time-to-live (TTL) expiration, strict Zod validation, and XSS-safe rendering.

---

## Features

- **Anonymous Paste Creation & Sharing**: Create and view pastes with zero registration or login friction.
- **Time-to-Live (TTL) Expiration**: Choose presets (5 minutes, 1 hour, 1 day, 7 days), custom durations, or permanent pastes.
- **Maximum View Limits**: Burn-after-reading caps (`max_views`) enforced atomically in PostgreSQL under concurrent load.
- **Combined Constraints**: Combine TTL and `max_views` together—whichever limit triggers first makes the paste unavailable.
- **Concurrency-Safe View Counting**: Single atomic `UPDATE ... WHERE ... RETURNING` statement guarantees parallel requests never exceed `max_views`.
- **Deterministic Test Clock**: Supports `TEST_MODE=1` + `x-test-now-ms` header exclusively in test environments; completely ignored in production.
- **Optional Google Sign-In**: Users may optionally sign in to manage and revoke pastes they created (`GET /api/my-pastes`, `DELETE /api/pastes/:id`).
- **Security by Default**: Zod validation, 256 KiB UTF-8 content cap, cryptographically secure 96-bit URL-safe IDs, parameterized Drizzle queries, strict `Cache-Control: no-store` headers, and safe React text rendering (zero `dangerouslySetInnerHTML`).

---

## Technology Stack

- **Frontend**: React 19, TypeScript (strict mode), Tailwind CSS v4, Lucide React
- **Backend**: Node.js, Express 4, Zod
- **Database & ORM**: PostgreSQL (Google Cloud SQL in AI Studio), Drizzle ORM (`drizzle-orm`, `drizzle-kit`), `pg` connection pool
- **Optional Auth**: Firebase Authentication (Google Sign-In) + Firebase Admin SDK
- **Testing**: `node:test` + `tsx` (unit, API integration, and concurrency suites) + Playwright CLI end-to-end verification

---

## Architecture

```
Browser / Automated API Client
            │
            ▼
┌───────────────────────────────────────────┐
│        Express Server (server.ts)         │
│  ┌─────────────────┐  ┌────────────────┐  │
│  │  SPA Static /   │  │  /api Router   │  │
│  │  Vite Middleware│  │  + Zod + Clock │  │
│  └─────────────────┘  └───────┬────────┘  │
└───────────────────────────────┼───────────┘
                                │
                                ▼
                  ┌──────────────────────────┐
                  │  Paste Service           │
                  │  (Drizzle ORM + pg Pool) │
                  └─────────────┬────────────┘
                                │ Atomic Conditional UPDATE
                                ▼
                  ┌──────────────────────────┐
                  │   PostgreSQL (pastes,    │
                  │   users tables + indexes)│
                  └──────────────────────────┘
```

### View-Counting Contract

- `GET /api/pastes/:id` is the single authoritative endpoint that retrieves content and atomically increments `view_count` by 1.
- Visiting `/paste/:id` loads the SPA shell without touching the database on the HTML request, then issues exactly one deduplicated request to `GET /api/pastes/:id`.
- Failed lookups (missing, expired, exhausted, or deleted) return HTTP `404` and never increment `view_count`.

---

## Project Structure

```
server.ts                     # Express + Vite / static production server entry point
src/
  server-app.ts               # Express API app factory (body limits, JSON errors, security)
  db/
    schema.ts                 # Drizzle PostgreSQL schema (pastes, users, indexes, checks)
    index.ts                  # pg Pool (Object Method) + Drizzle client
    drizzle.config.ts         # Drizzle Kit configuration
    users.ts                  # Concurrency-safe user upsert helper
  lib/
    clock.ts                  # Centralized clock abstraction (TEST_MODE=1 override)
    expiration.ts             # Pure TTL & view-count expiration rules
    validation.ts             # Zod schemas and UTF-8 byte limits
    id.ts                     # 96-bit cryptographic base64url ID generator
    paste-service.ts          # PostgreSQL persistence & atomic view counting
    errors.ts                 # Structured HTTP error hierarchy
    url.ts                    # Dynamic origin resolution (no hardcoded domain)
    api-client.ts             # Frontend typed API client with single-flight deduplication
    format.ts                 # Pure client formatting utilities
  middleware/
    auth.ts                   # Required & optional Firebase Auth verification
  routes/
    api.ts                    # /api/healthz, /api/pastes, /api/pastes/:id, /api/my-pastes
  components/                 # Modular React UI components
tests/
  unit/core.test.ts           # Pure logic unit tests
  integration/api.test.ts     # Real PostgreSQL HTTP API & concurrency test suite
```

---

## Environment Setup

Copy `.env.example` and configure the environment variables:

```env
APP_URL="http://localhost:3000"
SQL_HOST="<postgres-host-or-unix-socket>"
SQL_DB_NAME="<database-name>"
SQL_USER="<app-read-write-user>"
SQL_PASSWORD="<app-password>"
SQL_ADMIN_USER="<admin-migration-user>"
SQL_ADMIN_PASSWORD="<admin-password>"
TEST_MODE="0"
```

Never commit real credentials or `.env` files to source control.

---

## Installation & Running Locally

```bash
npm install
npm run lint
npm run build
npm run dev
```

### Running Automated Tests

```bash
# Unit tests (pure logic)
npx --yes tsx --test tests/unit/core.test.ts

# Full API integration + concurrency tests against PostgreSQL
npx --yes tsx --test tests/integration/api.test.ts
```

---

## API Documentation

### `GET /api/healthz`

Checks server health and database connectivity.

- **200 OK**: `{ "ok": true }`
- **503 Service Unavailable**: `{ "ok": false, "error": "Database health check failed." }`

### `POST /api/pastes`

Creates a new paste.

**Request Body (`application/json`, max 320 KiB payload / 256 KiB UTF-8 content):**
```json
{
  "content": "Hello from Pastebin Lite",
  "title": "Optional title",
  "language": "plaintext",
  "ttl_seconds": 3600,
  "max_views": 5
}
```

- `content`: Required non-empty string (exact whitespace/newlines preserved).
- `ttl_seconds`: Optional positive integer (`1` to `31536000`). Omit for no time expiration.
- `max_views`: Optional positive integer (`1` to `1000000`). Omit for unlimited views.

**201 Created:**
```json
{
  "id": "k9M2xPq8R4vL0nWz",
  "url": "https://your-domain.com/paste/k9M2xPq8R4vL0nWz",
  "title": "Optional title",
  "language": "plaintext",
  "expires_at": "2026-12-06T18:45:00.000Z",
  "max_views": 5,
  "created_at": "2026-12-06T17:45:00.000Z"
}
```

**400 Bad Request**: Missing/empty content, invalid constraints, or malformed JSON.
**413 Payload Too Large**: Request body exceeds 320 KiB.

### `GET /api/pastes/:id`

Atomically validates expiration/view limits and increments `view_count` by 1.

**200 OK:**
```json
{
  "id": "k9M2xPq8R4vL0nWz",
  "content": "Hello from Pastebin Lite",
  "title": "Optional title",
  "language": "plaintext",
  "remaining_views": 4,
  "expires_at": "2026-12-06T18:45:00.000Z",
  "created_at": "2026-12-06T17:45:00.000Z",
  "view_count": 1,
  "max_views": 5
}
```

**404 Not Found**: Returned when paste does not exist (`NOT_FOUND`), expired (`EXPIRED`), exhausted (`VIEW_LIMIT_EXHAUSTED`), or deleted (`DELETED`).

### Deterministic Time Testing (`TEST_MODE=1`)

When the environment variable `TEST_MODE=1` is explicitly enabled, requests may include:

```
x-test-now-ms: 1800000060000
```

All expiration checks route through `src/lib/clock.ts`. Whenever `TEST_MODE` is unset or not `"1"`, `x-test-now-ms` is completely ignored.

---

## Technical Interview Reference

1. **Database Choice (PostgreSQL)**: Provides ACID transactions, row-level locking for atomic view-count increments, native `TIMESTAMPTZ`, `TEXT` for arbitrary UTF-8 content, check constraints, and B-tree indexes.
2. **Concurrency-Safe View Counting**: Instead of an unsafe `SELECT` followed by `UPDATE`, `retrievePasteAndIncrementView` executes one atomic conditional update:
   ```sql
   UPDATE pastes
   SET view_count = view_count + 1, updated_at = $now
   WHERE id = $id
     AND deleted_at IS NULL
     AND (expires_at IS NULL OR expires_at > $now)
     AND (max_views IS NULL OR view_count < max_views)
   RETURNING *;
   ```
   PostgreSQL locks the matching row during `UPDATE` and re-evaluates the `WHERE` predicate after concurrent transactions commit, guaranteeing two parallel requests can never exceed `max_views`.
3. **Cryptographic IDs**: Generated with `crypto.randomBytes(12).toString('base64url')` (96 bits of entropy, 16 URL-safe characters, non-sequential to prevent enumeration), plus unique-violation retry handling.
4. **XSS Prevention**: Stored content is rendered exclusively via React text nodes (`<pre><code>{paste.content}</code></pre>`), never `dangerouslySetInnerHTML`, paired with `X-Content-Type-Options: nosniff`.
5. **Scaling to 1 Million Users**:
   - Add scheduled background cleanup (e.g., batched `DELETE FROM pastes WHERE expires_at < NOW() - INTERVAL '1 day'`) leveraging the `pastes_expires_at_idx` index.
   - Add per-IP rate limiting at the edge/API gateway (e.g., token bucket in Redis) to prevent abuse on `POST /api/pastes`.
   - Offload large payloads (>64 KiB) to object storage (GCS/S3) while keeping metadata and atomic view counters in PostgreSQL.
   - Use connection pooling (PgBouncer / Cloud SQL Proxy) and read replicas for non-mutating analytics/history queries while keeping atomic view updates on the primary.
