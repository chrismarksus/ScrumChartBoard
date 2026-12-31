# Cloud Backend

## Overview

Phase 2 slice **(a)** — the first independently shippable piece of issue #116 ("Hosted Cloud Foundation"). This spec defines the multi-tenant backend, the unified project document, and the persistence architecture that later slices build on.

**User value:** Cloud users get a real server-side home for a project (config + board state) instead of anonymous `team`/`project` strings and a JSON file on disk. Self-host users keep the current thin `server/` and `?team=` / `?project=` flow unchanged.

Today the companion server (`server/index.js`) stores one JSON file per `{team}_{project}` pair, with no accounts, no ownership, and last-write-wins `GET`/`POST /board`. Charts still load from static `teams/{team}/...` JSON (see `spec.dashboard.md` and `DATA_FORMAT.md`). The interactive board uses `Store` + `localStorage` key `scrum_board_{team}_{project}` and optional `Store.apiBase` (see `spec.board.md` and `spec.persistence.md`). This slice introduces a **cloud backend** that can sit beside that path; it does not replace it.

See `spec.roadmap.md` (Phase 2 and Backend Evolution), `spec.auth_accounts.md`, `spec.project_ownership.md`, `spec.cloud_sync.md`, `spec.shareable_links.md`, `spec.hosted_onboarding.md`, and `spec.billing_hooks.md`.

---

## Dependencies

- **Depends on:** none (foundation slice).
- **Unblocks:** `spec.auth_accounts.md` (b), `spec.project_ownership.md` (c), `spec.cloud_sync.md` (d), `spec.shareable_links.md` (e), `spec.hosted_onboarding.md` (f), `spec.billing_hooks.md` (g).

This slice may ship with **no login UI**. Cloud project routes stay closed until slice (b) lands (no half-auth: unauthenticated callers must not read or write owned projects). Anonymous `/board?team=&project=` remains available on self-host builds.

---

## Scope

- A documented **deployment mode** flag: `selfhost` (default) vs `cloud`.
- In `selfhost` mode: current `GET`/`POST /board`, file-per-project storage, SPA + `/teams` static serving, rate limits, and path-traversal guards stay as shipped.
- In `cloud` mode: a multi-tenant API that stores **users** (schema only in this slice), **projects**, and **project documents**.
- Unified project document: project config (name, card types/status, timelines metadata, backlog link) + live board state (`cards`, `intervals`, `timelines`) in one record. Historical snapshots are reserved, not implemented.
- Stable project IDs (UUIDs). Optional human slug for URLs later.
- Health endpoint, structured error JSON, and request IDs suitable for hosted ops.
- Migration notes from `{team}_{project}.json` files to project documents (manual/admin; not a silent rewrite of self-host volumes).
- Docker/self-host packaging continues to default to `selfhost` mode.

---

## Architecture Options (OPEN DECISION)

These choices belong to the repository owner. Specs below stay valid under any option; implementation of slice (a) must not start until the owner records a choice (issue comment or follow-up spec note).

### OPEN DECISION 1 — Hosting topology

| Option | What it is | Tradeoffs |
|---|---|---|
| **A. Evolve `server/`** | One Node/Express process serves the SPA, anonymous `/board`, and new `/api/*` cloud routes. | Matches Phase 1 Docker story; one deployable. Cloud and self-host share a codebase, so mode flags must be strict. |
| **B. Separate cloud service** | Keep thin `server/` for self-host; add `cloud/` (or similar) for hosted API. | Clearer blast radius; two servers to test and document. More packaging work. |
| **C. Split static + managed API** | SPA stays on GitHub Pages / CDN; API is a hosted Node or serverless backend. | Cheap static hosting; CORS, cookies, and "same origin" auth get harder. GH Pages cannot run the API. |

**Recommendation:** Option A for Phase 2 (evolve `server/` behind a mode flag). Revisit B only if cloud ops outgrow a single process.

### OPEN DECISION 2 — Database

| Option | What it is | Tradeoffs |
|---|---|---|
| **A. Keep JSON files** | Extend `server/data/` with per-project files plus index files for users. | Fastest to code; weak querying, locking, and multi-instance hosting. |
| **B. SQLite** | Single-file DB, fine for one node and Docker volumes. | Simple ops; awkward for multiple app instances and hosted HA. |
| **C. Postgres** (self-managed or hosted) | Relational store for users, memberships, projects, tokens. | Standard multi-tenant fit; needs a DB in cloud deploy (Docker Compose service or managed Postgres). Self-host can keep files. |

**Recommendation:** Option C for `cloud` mode; keep JSON files for `selfhost` mode. SQLite is acceptable only if the owner wants a single-node hosted pilot with no managed DB.

### OPEN DECISION 3 — Process vs managed backend

| Option | What it is | Tradeoffs |
|---|---|---|
| **A. App-owned schema** | ScrumChartBoard owns tables and SQL/migrations. | Full control; we operate backups and migrations. |
| **B. BaaS** (e.g. hosted Postgres + auth bundle) | Vendor stores rows and may own auth. | Faster auth later; couples Phase 2 to one vendor and complicates MIT self-host. |

**Recommendation:** Option A. Auth vendor choice is a separate OPEN DECISION in `spec.auth_accounts.md`.

---

## Data Model

IDs are UUID strings. Timestamps are ISO 8601 UTC.

### `users` (schema reserved; rows created in slice b)

| Field | Type | Notes |
|---|---|---|
| `id` | UUID | Primary key |
| `email` | string | Unique, stored lowercase |
| `displayName` | string | Optional |
| `createdAt` / `updatedAt` | timestamp | |
| `stripeCustomerId` | string \| null | Filled in slice (g); null until then |

### `projects`

| Field | Type | Notes |
|---|---|---|
| `id` | UUID | Primary key; used in cloud URLs |
| `name` | string | Required, 1–120 chars |
| `ownerUserId` | UUID | Set when slice (c) creates the project; nullable only during slice (a) fixtures |
| `visibility` | enum | `private` (default). `link` added in slice (e) |
| `createdAt` / `updatedAt` | timestamp | `updatedAt` bumps on document writes |
| `revision` | integer | Monotonic; starts at 1. Used by slice (d) |

### Project document (`project_documents` or JSON column on `projects`)

```json
{
  "config": {
    "dashboardName": "My Dashboard",
    "teamName": "My Team",
    "projectName": "My Project",
    "daysInInterval": 10,
    "cardTypes": {},
    "cardStatus": {},
    "cardTypeLabel": "Points",
    "cardStatusLabel": "Cards",
    "backlog": null,
    "timelinesMeta": []
  },
  "board": {
    "cards": [],
    "intervals": [],
    "timelines": []
  },
  "snapshots": []
}
```

- `board` matches the shipped `Store` shape (`DATA_FORMAT.md`).
- `config` is the unified replacement for the three chart JSON files for **new cloud projects**. Slice (f) seeds a starter config so the dashboard is never empty.
- `snapshots` is always `[]` in Phase 2 (reserved for later historical metrics).

Anonymous self-host files stay `{ cards, intervals, timelines }` only. Cloud documents are a different resource; do not silently change the self-host file shape.

---

## API Sketch (`cloud` mode)

Base path: `/api`. All cloud routes require authentication once slice (b) ships. Until then, cloud routes return `503` with `{ "error": "Cloud auth is not enabled" }` except health.

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | `{ ok: true, mode: "cloud" }` |
| `GET` | `/api/projects/:id` | Project metadata + document (authz in slice c) |
| `PUT` | `/api/projects/:id/document` | Replace document; body includes `revision` (conflict rules in slice d) |
| `GET` | `/board?team=&project=` | **Not mounted in cloud mode** for owned data. Self-host mode keeps it. |

Error body: `{ "error": "<message>", "code": "<machine_code>" }`.

Anonymous `selfhost` API is unchanged:

- `GET /board?team=X&project=Y`
- `POST /board?team=X&project=Y`

---

## UX Notes

- No new end-user screens in this slice.
- Self-host Docker and `npm` quickstart docs stay valid; cloud mode is opt-in via environment (`SCRUM_MODE=cloud` or equivalent — exact name is an implementation detail).
- Operators need a one-line health check and a data-directory or database URL in deploy docs when this slice is implemented.

---

## Self-Host Anonymous Mode

- Default mode is `selfhost`. Existing `?team=` / `?project=` URLs, `localStorage`, optional `?apiBase=`, file-per-project JSON, `/teams` samples, and Docker Compose keep working.
- Cloud tables and `/api/*` routes are absent or disabled unless cloud mode is explicitly enabled.
- No login wall on the open demo or self-host SPA.
- Rate limits and path sanitisation on filesystem routes remain.

---

## Security & Privacy

- Cloud mode must not serve owned project documents without auth (once slice b exists). Shipping slice (a) to production cloud **without** slice (b) is forbidden (no half-auth).
- Keep current protections: JSON body limit, rate limits, `safe()` / path-traversal rejection on any remaining filesystem routes.
- Project documents may contain card titles and planning notes — treat as private tenant data. No cross-tenant reads by ID guessing: authorization is enforced in slice (c); slice (a) must not expose a list-all-projects endpoint.
- Secrets (DB URL, later session keys) come from environment, never from the repo.
- Logs must not print full project documents or emails.

---

## Acceptance Criteria

- [ ] Documented mode flag: default `selfhost` preserves `GET`/`POST /board?team=&project=` and file storage.
- [ ] `cloud` mode exposes `GET /api/health` and persists a project document (config + board) keyed by project UUID.
- [ ] Cloud project document round-trips `cards`, `intervals`, and `timelines` without dropping fields the board already stores (`id`, `title`, `type`, `points`, `status`, `blocked`, `intervalId`, interval dates/capacity/active, timeline range/status).
- [ ] `snapshots` is present and empty; no snapshot UI.
- [ ] Unauthenticated access to cloud project documents is denied (or cloud routes refuse to start) — no anonymous read of owned projects.
- [ ] Self-host regression: `docker compose up` (or documented Node start) still serves SPA + `/board` + samples with no login.
- [ ] Owner has recorded choices for OPEN DECISION 1–3 before implementation merges.

---

## Test Plan

- Unit/API tests (extend `server/` tests): self-host `/board` contract unchanged; cloud health; create/read project document fixture; reject malformed board arrays (same rule as today’s POST `/board`).
- Mode isolation: with default env, `/api/projects/:id` is not a public data leak (404 or cloud-disabled).
- Packaging: existing Docker CI smoke (`SPA`, `/board`, samples) still passes in self-host mode.
- Manual: start self-host server, open `?team=abc&project=sample&apiBase=...`, confirm board sync still works.

---

## Open Questions

- Exact environment variable names and whether cloud mode can share the same Docker image as self-host (recommended: yes, flag only).
- Whether `config` lives in the same row as `board` or a sibling table (either is fine if the API returns one document).
- Backup/restore story for hosted Postgres vs volume files.
- Maximum document size (today’s JSON body limit is 2mb — keep or raise?).

---

## Out of Scope for MVP

- Login, sessions, magic links, OAuth (`spec.auth_accounts.md`).
- Invites, roles, membership lists (`spec.project_ownership.md`).
- Revision conflicts, offline queues (`spec.cloud_sync.md`).
- Share tokens (`spec.shareable_links.md`).
- Landing "Start free project" and "My projects" UI (`spec.hosted_onboarding.md`).
- Stripe (`spec.billing_hooks.md`).
- Historical snapshot capture/restore.
- Real-time multi-user editing, public third-party API, SSO/SAML.
- Changing the self-host `{team}_{project}.json` file format.
