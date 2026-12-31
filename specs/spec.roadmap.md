# Product Roadmap

## Overview

ScrumChartBoard is a chart-first Scrum metrics dashboard with an expanding interactive planning surface (Board, Interval Planner, Timeline Editor). It began as a no-database static-site tool that loads three JSON files (`dashboard.json`, `project.json`, `intervals.json`) and renders seven Chart.js visualizations. It is evolving into a dual offering:

- **Open core** (MIT, self-hostable) — polished, import-friendly, works fully offline or with a lightweight companion server for sync.
- **Hosted cloud / freemium** (future) — accounts, real-time-ish sync, Jira/Linear/CSV imports, shareable links, multi-project views, and paid tiers as described in the landing page.

This top-level spec defines the product direction, data strategy, phasing, and governance for specs. It is the single source of truth that all feature specs (`spec.*.md`) and implementation work must align with. See also `spec.landing.md` (marketing vision and pricing), `spec.main_tabbar.md` (navigation policy), and the detailed page specs.

Current shipped state (as of Phase 1 complete / v0.4.0):
- Landing page with hero, feature illustrations, palette switcher, and pricing stubs (updated with muted "Coming soon" paid tiers per design).
- Four-tab app (Board, Interval Planner, Timeline, Dashboard) — only completed, fully specced pages appear (per `spec.main_tabbar.md`).
- `Store.js` + `Board.js` + `IntervalPlanner.js` + `TimelineEditor.js` with localStorage persistence and optional REST sync (`Store.apiBase`).
- Lightweight Node/Express server in `server/` (GET/POST `/board?team=...&project=...`, file-per-project JSON, no auth yet; now also serves built SPA + samples for self-host).
- Mature chart pipeline (`GetData.js`, `Model.js`, `Scrum.js`, seven chart classes) **now supports BoardAdapter** so board data (cards + planning intervals + timelines) can drive dynamic parts of the charts (status, types, timelines, per-interval committed/completed etc.).
- JSON Editor standalone page (`editor.html`) for the 3 legacy JSON files (forms, live preview, Copy per section).
- CSV import: in Board (bulk cards) and wired into Editor (for cardTypes/cardStatus). Downloadable starter sample CSVs (rich examples, no guesswork) surfaced next to imports. Enhanced for roundtrip (status + intervalId columns).
- Comprehensive test suite (285+ passing specs covering new board features and legacy charts), visual regression, E2E, lint, and GitHub Pages release deploy.
- BoardAdapter + toJsonFiles helper (export of board state to 3-JSON format); Export JSON button in Board UI. Plus new Export/Import full state JSON and cards CSV for roundtrips.
- `Store.apiBase` wired via `?apiBase=` query + local persist + visible badge (enables live sync to self-host server/).
- `?tab=` support: URL now reflects the active tab (pushState on click, read on load with precedence over defaults, preserves team/project/apiBase etc.). Early class application prevents FOUC of the wrong panel.
- Self-host packaging: Dockerfile + docker-compose for combined SPA + API (one-command, persistent data). CI has Docker build job for ongoing packaging verification.
- Round-trip import/export complete (CSV bidirectional for cards+assignments; full board state JSON roundtrip; GH import as bootstrap).
- Phase 1 complete (PR #113): capacity/velocity full + tests; packaging full with Docker+compose+server SPA serve + .dockerignore; roundtrip full incl. state/CSV/GH + Editor hub; landing proof points + README quickstart + E2E verification (server parity + Docker commands documented); GH import fully shipped with editor support, heuristics, 285 tests, docs. All gated (lint/test/build), multiple commits/pushes. 0.4.0 prepped (package.json, CHANGELOG).
- (See "Phase 0 Completed", "Phase 1 Completed", and the Phase sections below for details; duplicate enumeration cleaned.)

**Note on spec drift**: Some specs pre-date the interactive board work (`spec.persistence.md`, `spec.backlog.md`, `spec.work_item*.md`, placeholder `spec.planner.md`). The shipped card model (UUIDs, statuses `backlog|todo|inprogress|done`, `intervalId`, etc.) differs from the older integer-ID work-item schema. Reconciliation notes + deprecation guidance were added during Phase 0 (see DATA_FORMAT + roadmap updates in v0.3.0).

### Phase 0 Completed (as of latest build)
- ✅ JSON editor (issue #74, full forms + preview + copy per the spec).
- ✅ CSV import (cards → Board + into editor for types/status; per roadmap bullet). Plus enhanced downloadable starter sample CSVs (rich data, quoted examples) with "Sample CSV"/"Download sample" links next to every import control.
- ✅ BoardAdapter (transforms Store data to Model shape so board drives charts; + toJsonFiles helper for export).
- ✅ Export JSON UI (Export JSON button in Board + "Download JSON files" button in Editor preview; downloads the three legacy JSON files from live store data or current editor forms for roundtrips/self-host).
- ✅ `Store.apiBase` wiring ( `?apiBase=...` + persisted + visible sync badge for self-host server sync story).
- ✅ `?tab=` support (URL reflects active tab + direct links + param preservation + no FOUC; per spec.main_tabbar.md).
- ✅ Small polish: delete confirmations (cards, intervals, timeline themes), inline title editing (dblclick), basic backlog filter (title/type).
- Core Board/Planner/Timeline + tab bar + Store + server (from prior work; tests/build clean).

Phase 0 is complete (delivered in v0.3.0 via PR #111). See the "Phase 0 Completed" list and "Current shipped state" for delivered items; remaining work is in Phase 2+.

### Phase 1 Completed (as of v0.4.0 / PR #113)
- ✅ Round-trip (CSV bidirectional + full state JSON + GH import bootstrap + Editor "Load board state" / "Download 3 JSONs").
- ✅ Planner: interval editing (name/dates), capacity (per-interval + warnings banner/lanes for non-done overcommit), velocity suggestions ("Use ~N" from history).
- ✅ Self-host packaging: Dockerfile (multi-stage), docker-compose (SPA+API+volume on :8080), server serves dist/ + samples + /board; one-command `docker compose up --build`; E2E parity verified + CI Docker job.
- ✅ GitHub import (Board + standalone Editor; heuristics for labels→type + points from title/body; tests + docs).
- ✅ Editor as roundtrip hub + landing proof points updated (Open tier reflects shipped; doh-strip claim updated).
- ✅ 0.4.0 release prep: CHANGELOG, package.json, roadmap/ docs / README updates; 285 tests, lint clean.

---

## Vision & Positioning

"See the sprint, not the noise."

- Forty seconds (or less) from first visit or sign-up to a meaningful burnup and planning surface.
- Zero "Doh! There is no data available!" empty states for real users.
- Four beautiful palettes that work in light and dark; semantics never change.
- Self-host or cloud. Open source forever for the core experience.
- The tool a ScrumMaster or team lead actually enjoys opening before a retro.

Landing page (see `app/index.html` and `spec.landing.md`) articulates three tiers:
- **Open** ($0/forever) — self-host, MIT, all charts, CSV import, community.
- **Team** (paid per seat) — hosted, SSO, Jira & Linear sync, multi-project, shareable links, priority support.
- **Studio** (talk to us) — on-prem, custom branding, audit logs, SAML, SLA + CSM.

All roadmap work must either deliver against these promises or explicitly update the landing copy and this spec.

---

## Current State & Known Gaps

**Shipped & Tested**
- Chart dashboard from static JSON (DATA_FORMAT.md).
- Full interactive planning surface (Board/Planner/Timeline) sharing a `Store`.
- Theme system with live palette/mode switching on landing (no reload) and reload on dashboard for chart color consistency.
- Optional sync to the thin REST server.
- Sample data served in dev; copied into GH Pages deploys.

**Gaps vs. Marketed / Specced Experience**
- No easy data creation or import path (manual JSON or copy sample is the reality; landing promises "auto-imported from Jira, Linear, or a single CSV").
- Board/planner data is completely disconnected from the rich dashboard charts (no `BoardAdapter`, no export to `intervals.json` shape).
- No JSON editor/form tool (open issue #74).
- `Store.apiBase` is never set by the app UI; users must hack it for sync.
- No user accounts, projects, or permissions — server is anonymous (team/project strings only).
- Landing CTAs, pricing numbers, Docs/Changelog links are stubs.
- Tab state not reflected in URL (desired in `spec.main_tabbar.md`).
- Some out-of-scope MVP items from board/planner specs remain (editing cards, confirms in places, etc.).
- Conflicting data models across specs vs. implementation.

**Infrastructure**
- Static SPA + optional separate Node server.
- GH Pages for the open demo (with sample data only).
- Strong testing and CI discipline.

---

## Data Model Strategy (Critical Decision)

The single biggest architectural choice for the next 1–2 phases is how the legacy chart data and the new interactive board data relate.

**Recommendation**
1. Make the interactive model (`cards`, `intervals`, `timelines` in Store, plus project-level config for name, cardTypes, cardStatus, timelines metadata, backlog link, etc.) the **primary source of truth** for new projects and for the hosted product.
2. Provide bidirectional adapters/exporters so:
   - A live board+planner project can produce (or incrementally update) the three JSON files that power the full dashboard charts.
   - Existing static JSON users can import into the board/planner surface.
3. Keep the pure static three-JSON path supported indefinitely for simple self-host "published dashboard" use cases and for teams that only want charts without the kanban/planner UI.
4. Over time, the `Model` and chart inputs should be derivable from (or directly consume) Store data + a small project config object.

This unifies the experience, makes the board/planner immediately valuable (you see impact in the charts), and satisfies the "import once, plan + visualize" promise.

Until unification lands, board data remains a parallel planning tool whose output can be manually or semi-automatically turned into chart JSONs.

---

## Phased Roadmap

### Phase 0 — Foundation & Immediate Usability (shipped in v0.3.0)

**Shipped** (PR #111 merged; closes #109; advances #85 + #74). Goal achieved: A self-host user can create a project and see both live planning and rich charts without hand-editing JSON. See "Phase 0 Completed" list and Current shipped state above.

- Ship / reconcile the Board + Planner + Timeline feature (close tracking issue; ensure all "Out of Scope for MVP" items that are now required are either done or moved).
- Implement the JSON editor page per `spec` intent in open issue #74 (two-column, tabbed forms for Dashboard/Project/Intervals, live JSON preview, Copy button; later local draft + server save).
- Add at least CSV import (cards → Board; optionally rows → intervals for metrics). Wire it into both the new editor and a standalone import flow.
- Implement a `BoardAdapter` (or equivalent) + export so board cards + intervals can populate burnup, velocity, status, capacity, satisfaction, etc. charts. Make the Dashboard able to render from Store data when present (or via explicit "snapshot" action).
- Wire `Store.apiBase` configuration (query param `?apiBase=...` for quick testing + a small persisted settings surface or env injection for self-hosters running their own server). ✅ done (query + persist + badge UI)
- Reconcile or explicitly deprecate outdated specs (`spec.persistence.md`, backlog/work-item family) and update any cross-refs.
- Add `?tab=` support and preserve other params (per `spec.main_tabbar.md`). ✅ done.
- Small polish: card editing (title/type/points), delete confirmations where specced, basic search/filter on backlog columns if it unblocks users. ✅ done (see Remaining list).
- Docs: update README "Using the project", DATA_FORMAT.md (add board data shape + CSV samples), CONTRIBUTIONS, this roadmap. Add a "What's new" or changelog entry.
- Success criteria: clone → `npm run dev` → create/edit data via editor → see both board and full dashboard charts for the same project → optional sync to local `server/`. (Export JSON + samples downloads also now live)

**Phase 0 Remaining items — all completed for v0.3.0** (see AI todos + PR #111 for tracking; merged to master):
- Reconcile/deprecate outdated specs (persistence.md, backlog/work_item family etc. vs current card model) + cross-refs. ✅ (notes + deprecation in roadmap + DATA_FORMAT).
- Add `?tab=` URL support + preserve params + load precedence (per main_tabbar.md). ✅ done.
- Small polish (card editing, delete confirmations, backlog filter). ✅ done.
- Full ship/reconcile of board feature + REST/export polish (close #85). ✅ (BoardAdapter, Export in Board+Editor, full wiring, samples, self-host flow).
- Docs + CHANGELOG + close issues (#74, #85, #109). ✅ (all updated; PR #111 + MCP comments).
- Verify end-to-end (dev + server sync, Export, samples, visual baselines). ✅ (lint 0, 272 tests, servers verified, flow end-to-end tested).

✅ All sub-items (apiBase, Export, samples, editor, ?tab=, polish, deprecations, docs) shipped.

Phase 0 success criteria met. Phase 1 (self-host packaging, roundtrip, capacity/velocity, GH import, editor hub) shipped in v0.4.0 / PR #113. See "Phase 0 Completed" and "Phase 1 Completed" lists above/below for delivered; next is Phase 2 (hosted cloud foundation).

### Phase 1 Completed — Self-Host Complete & Packaging (v0.4.0 / PR #113)

- Round-trip import/export (CSV ↔ full project state including historical metrics). ✅ (enhanced cards CSV bidirectional with status/intervalId; full state JSON export/import in Board + Store + editor; samples/docs updated; GH import as additional bootstrap path).
- Finish remaining MVP items from existing specs (editing intervals/themes, capacity warnings, etc.). ✅ (interval name/dates + capacity editing + dynamic over-allocation warnings banner + per-lane indicators; non-done committed vs per-interval capacity; replaces basic >40).
- Improve the editor to be the primary way to manage both chart config and board data. ✅ (Load board state JSON button + \"Download 3 JSONs (from board)\" using BoardAdapter.toJsonFiles; + standalone GitHub import; updated ledes/notes; Editor as roundtrip/bootstrap hub).
- Packaging & ops: Dockerfile + docker-compose example that serves the static app + the board API server together; one-command self-host story. ✅ (multi-stage Dockerfile; compose with named volume for board-data; server/index.js serves dist/ + SPA fallback + samples when present; <5min quickstart in README; compose version warning fixed + E2E smoke via unified server (SPA + /board + /teams samples) + direct node parity documented).
- Optional: GitHub import for issues as cards, basic velocity-based planning suggestions in the planner. ✅ velocity done; GitHub import completed (backlog \"Import GitHub\" + standalone \"Import from GitHub\" in editor.html; shared pure `mapGitHubIssueToCard` with improved all-labels scan + title/body points heuristics + error handling for rate/auth; 8+ unit tests; wired to Store + boardState for roundtrip/derive; docs + samples updated). Client fetch (public works, PAT for more). See CHANGELOG + Board.js:mapGitHubIssueToCard.
- Update landing page proof points and remove \"coming soon\" language that is now true. ✅ started (enhanced Open tier list with Docker self-host, board+planner+capacity+velocity, GitHub import, roundtrip, editor hub, adapter-driven charts; doh-strip claim updated; clarified import for GH/CSV/state reality; more polish possible).
- Success: non-technical ScrumMaster can self-host a useful instance in under 15 minutes. ✅ (Docker <5min claim + quickstart; GH/CSV/state import no-guess; planner usable immediately; charts live; volume persist; README top section + samples).

### Phase 2 — Hosted Cloud Foundation (enables "Team" tier)

Umbrella: GitHub issue #116. Open-core self-host anonymous `?team=` / `?project=` mode (optional `?apiBase=`) stays fully functional; cloud is additive. No half-auth. Architecture choices marked **OPEN DECISION** in the slice specs are for the owner — do not treat recommendations as already decided.

Implement in this dependency order (each slice is independently shippable once its dependencies have landed):

1. **(a) Multi-tenant backend + data model** — `spec.cloud_backend.md`. No slice dependency. OPEN DECISIONS: hosting topology, database, app-owned schema vs BaaS.
2. **(b) Authentication & accounts** — `spec.auth_accounts.md`. Depends on (a). OPEN DECISIONS: magic link vs OAuth, auth implementation, session transport. SSO/SAML later for paid.
3. **(c) Project ownership, membership & invites** — `spec.project_ownership.md`. Depends on (a)(b). Users own or are invited to projects; each project holds unified config + board state + (later) historical snapshots. Cloud IDs augment anonymous `team`/`project` strings; they do not remove self-host URLs.
4. **(d) Server-authoritative sync** — `spec.cloud_sync.md`. Depends on (a)(b)(c). Server wins for cloud users; localStorage is cache; graceful offline + conflict notes.
5. **(e) Read-only shareable links** — `spec.shareable_links.md`. Depends on (a)(b)(c)(d). OPEN DECISION: token vs visibility setting.
6. **(f) Hosted "Start free project" + user dashboard** — `spec.hosted_onboarding.md`. Depends on (a)–(e). Landing flow creates an account + project and lands in a live dashboard + board; user dashboard lists my projects and recent activity. See also `spec.landing.md`.
7. **(g) Billing hooks** — `spec.billing_hooks.md`. Depends on (a)(b)(c). Stripe customer/project metadata; charging stays soft-launched. OPEN DECISIONS: Customer = user vs project, soft-launch depth.

- Success: a new user can sign up and have a real, shareable, multi-device project with both planning and charts in < 60 seconds.

### Phase 3 — Integrations & Monetization

- Jira and Linear sync (at minimum: import issues as cards with type/points/status, pull some sprint metrics into intervals for charts; two-way updates later).
- In-app CSV/JSON upload and connectors.
- Multi-project rollups and cross-project velocity/satisfaction views (justifies "multi-project" in Team tier).
- Shareable read-only dashboard links that don't require login.
- Priority support workflows.
- Audit logging (lightweight, for Studio tier).
- Update pricing page with real numbers and working CTAs (trial signup that creates a project).
- Success: paid-tier value is demonstrable; conversion funnel exists from landing.

### Phase 4 — Enterprise (Studio) & Scale

- On-prem / air-gapped packaging and deployment docs.
- Custom palette/branding per organization.
- SAML/SCIM, advanced RBAC, audit export.
- SLA, named CSM, dedicated infrastructure options.
- Performance & scale work for large numbers of cards/intervals or many concurrent users.
- Optional white-label or embedded dashboard use cases.

---

## Cross-Cutting Concerns

**Governance**
- Every significant feature or behavior change must have (or update) a spec in `specs/`.
- Use the `/spec-lint` process (or equivalent) before releases that touch user-facing areas.
- Landing page marketing claims must be backed by shipped code or clearly marked as roadmap.
- Update root docs (README, DATA_FORMAT.md, CONTRIBUTIONS.md, and the AI agent instructions file `CLAUDE.md`) when behavior or workflow changes.

**Testing & Quality**
- Maintain the existing high bar: unit (node-runner), E2E, visual regression, lint.
- New interactive or import code must have corresponding specs in `test/spec/`.
- Visual baselines updated only for intentional changes.

**Theming & UX**
- All new UI must respect the existing CSS custom properties and palette system.
- ThemeSwitcher behavior (reload on dashboard, live on landing) is intentional and must be preserved or explicitly evolved in a spec.

**Persistence & Sync**
- `Store` abstraction remains the seam (see current implementation and `spec.board.md`, `spec.interval_planner.md`, `spec.timeline_editor.md`).
- For cloud, the server becomes the source of truth; local is an optimistic cache.
- Future conflict resolution and offline queuing are Phase 2+ concerns.

**Backend Evolution**
- The current `server/index.js` + file storage is a deliberate stepping stone (see closed issue for its addition).
- It is acceptable to keep file-per-project storage for early hosted phases for simplicity, or to introduce a real DB (Postgres, SQLite, or hosted equivalent) when user/project/auth layers arrive.
- Auth and multi-tenancy are Phase 2 concerns; do not add half-auth in Phase 0/1.

---

## Out of Scope / Non-Goals (Near Term)

- Real-time simultaneous multi-user editing on the same board/planner (Phase 2+; simple presence indicators maybe earlier).
- AI-generated retros, risk predictions, or sprint plans (interesting future, not core to v1 product).
- Native mobile apps or offline-first PWA beyond basic service-worker caching.
- Full two-way Jira/Linear sync or complex workflow mapping in first integration pass.
- Public API for third-party developers (internal APIs only until hosted is stable).
- Changing the fundamental "one project = one team + one set of intervals" model without a dedicated spec.

---

## Success Metrics (Proposed)

**Self-host / Open**
- New user time-to-first-useful-dashboard (with their own data) < 10–15 minutes.
- Board + charts visible for the same project without manual data duplication.

**Hosted / Product**
- Sign-up to first rendered burnup + one planned card < 60 seconds (with sample or import).
- Multi-device sync works for a logged-in user without localStorage gymnastics.
- Clear differentiation: Team tier users get value from imports and sharing that pure self-host does not yet provide.

**Process**
- All new work traceable to this roadmap or a referenced feature spec.
- Spec-lint and test/lint gates pass on every PR that touches user experience or data shape.

---

## References & Maintenance

- Marketing & pricing vision: `spec.landing.md`, `app/index.html` (hero, pricing section, final CTA).
- Navigation policy: `spec.main_tabbar.md`.
- Phase 2 hosted slices: `spec.cloud_backend.md`, `spec.auth_accounts.md`, `spec.project_ownership.md`, `spec.cloud_sync.md`, `spec.shareable_links.md`, `spec.hosted_onboarding.md`, `spec.billing_hooks.md`.
- Detailed behaviors: `spec.board.md`, `spec.interval_planner.md`, `spec.timeline_editor.md`, `spec.dashboard.md`, and siblings.
- Data format (chart JSONs): `DATA_FORMAT.md`.
- Implementation entry points: `app/scripts/main.js`, `Store.js`, `GetData.js`, `Model.js`, `server/index.js`, `vite.config.js`.
- Open tracking: GitHub issues (e.g. board feature, JSON editor #74).
- Workflow: AI agent instructions (`CLAUDE.md`), `CONTRIBUTIONS.md`, GitHub branch/PR rules.

This spec should be updated (not replaced) as phases complete. When a phase is largely done, move its bullets to a "Completed" section or archive note and adjust the current "Phase X" pointers.

When in doubt, prefer shipping a smaller, coherent slice that unblocks real users over perfect future architecture. The open-core self-host experience must remain delightful and complete even if the cloud tier is delayed.

---

*Drafted from repo exploration (code, specs/, tests, server, landing, GitHub issues, CI/deploy). Current as of workspace state post-board + server additions. Living document — update with each milestone.*