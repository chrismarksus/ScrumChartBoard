# Hosted Onboarding

## Overview

Phase 2 slice **(f)**. Turns the landing **"Start free project"** promise into a hosted flow: create an account, create a project, land in a live dashboard + board in under 60 seconds. Adds a basic **user dashboard**: my projects and recent activity.

**User value:** A new visitor does not need `?team=abc&project=sample`, Docker, or JSON files. They click Start, sign in, and see a seeded project they can edit and later share.

Today every landing CTA points at the sample dashboard (`spec.landing.md`, `app/index.html`). `main.js` redirects to the landing page when `?team=` or `?project=` is missing (`spec.dashboard.md`). Hosted onboarding adds a parallel entry that uses `projectId` after sign-in. Self-host and the sample demo keep the current CTAs.

See `spec.auth_accounts.md`, `spec.project_ownership.md`, `spec.cloud_sync.md`, `spec.shareable_links.md`, `spec.landing.md`, `spec.roadmap.md`.

---

## Dependencies

- **Depends on:** slices (a)–(e): `spec.cloud_backend.md`, `spec.auth_accounts.md`, `spec.project_ownership.md`, `spec.cloud_sync.md`, `spec.shareable_links.md`.
- **Unblocks:** Phase 2 success criterion (sign-up → shareable multi-device project &lt; 60s). Slice (g) can add billing metadata without blocking this flow.

Share links (e) are required so the success line "shareable" is true at the end of onboarding. If (e) slips, this slice can still ship create-and-open, but Phase 2 is not complete.

---

## Scope

- Hosted landing CTAs: **Start a free project** / **Start free** begin onboarding (not the sample). **See sample dashboard** still opens `abc` / `sample`.
- Onboarding steps: (1) sign in / sign up via slice (b); (2) name the project (default "My project"); (3) create project, seed starter document, redirect to `dashboard.html?projectId=...&tab=dashboard`.
- Starter seed: enough cards + at least one interval so the board is non-empty **and** BoardAdapter can drive at least one chart (burnup or status). No "DOH!" empty state for a brand-new hosted project.
- User dashboard page (standalone, **not** a main tab): list of my projects (name, updated time, role), **New project**, open project, sign out.
- Recent activity: last N events for the signed-in user (project created, board saved, member joined, share created). Cap at 20. No cross-user feed.
- After first project, returning users who hit hosted `/` while signed in may go to the user dashboard (OPEN QUESTION).
- 60-second path is measured on a typical connection with email/OAuth already available (magic-link inbox time is excluded from the 60s budget if email is slow — document that caveat).

---

## Data Model

### Starter document

Reuse `spec.cloud_backend.md` document shape. Seed contents should be original sample-like data (not a live customer project): a handful of cards across statuses, one or two intervals, optional one timeline theme. Config includes `projectName`, `teamName`, `dashboardName`.

### `activity_events`

| Field | Notes |
|---|---|
| `id` | UUID |
| `userId` | Actor |
| `projectId` | Nullable for account-only events |
| `type` | `project.created` \| `project.saved` \| `member.joined` \| `share.created` \| `share.revoked` |
| `createdAt` | |
| `summary` | Short human string |

`project.saved` may be coalesced (at most one per project per minute) so the feed is readable.

---

## API Sketch

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/projects` | Already in slice (c); this slice adds `seed: true` (or server always seeds on create) |
| `GET` | `/api/projects` | User dashboard list |
| `GET` | `/api/activity` | Recent events for `GET /api/me` |

---

## UX Notes

- User dashboard is a new HTML entry or a view on the landing origin (e.g. `home.html` or `/app`). It is **not** added to `spec.main_tabbar.md`.
- Empty user dashboard: "Create your first project" primary button.
- Onboarding project name: required, default filled in, editable.
- After create, land on Dashboard tab with charts visible; Board tab shows seeded cards.
- Share: from project chrome, owner can create a link (`spec.shareable_links.md`) without leaving the 60-second story (share step is optional for the timer; the capability must exist).
- Hosted vs self-host landing: detect cloud mode (build-time or `/api/health`). Self-host landing keeps today's sample links (`spec.landing.md`).
- All new screens use existing palettes and the inline theme boot script (no FOUC).
- Mobile: onboarding form usable at 640px (`spec.landing.md` breakpoints).

---

## Self-Host Anonymous Mode

- Self-host / GitHub Pages landing CTAs stay `dashboard.html?team=abc&project=sample`.
- No user dashboard and no forced sign-in on self-host.
- Operators who want accounts run **cloud** mode; that is a different deploy, documented separately.
- Sample project remains the public "See sample dashboard" path on both deploys.

---

## Security & Privacy

- Onboarding create requires a session.
- Seed data is local to the new project; do not copy another tenant's document.
- Activity feed is per signed-in user; do not leak other members' emails in summaries beyond what membership UI already shows.
- User dashboard lists only memberships (`GET /api/projects`).
- Open redirects after login are forbidden; post-auth return URLs must be same-origin paths.

---

## Acceptance Criteria

- [ ] On a cloud deploy, **Start a free project** leads to sign-in (if needed), project create, and a live dashboard with charts and a non-empty board.
- [ ] Timed walkthrough (automated or scripted manual): signed-in create → visible burnup or status chart + one card, excluding email wait, completes in under 60 seconds on localhost/cloud staging.
- [ ] New project is listed on the user dashboard; opening it on a second browser after sign-in shows the same server state (`spec.cloud_sync.md`).
- [ ] Owner can create a share link from the project and a signed-out viewer can open it (`spec.shareable_links.md`).
- [ ] **See sample dashboard** still opens the anonymous sample.
- [ ] Self-host landing CTAs unchanged; no account required.
- [ ] User dashboard is not a fifth main tab.
- [ ] Recent activity shows at least `project.created` after onboarding.

---

## Test Plan

- E2E (cloud mode test double or staging): start CTA → auth double → create → assert chart canvas or status counts and board card titles from seed.
- E2E self-host/dev: landing Start/sample links still hit `team=abc&project=sample`.
- API: seed document validates; activity list scoped to user.
- Visual: user dashboard and onboarding form in light/dark + one palette (update baselines only if this slice changes pixels on existing pages).
- Manual: 60-second stopwatch on desktop and a 640px-wide viewport.

---

## Open Questions

- After login, default landing: user dashboard vs last opened project?
- Should the starter seed be skippable ("empty project")? (Recommend: seed by default, empty optional.)
- Exact user-dashboard URL and whether it reuses `index.html`.
- How hosted mode is detected on a static GitHub Pages build (recommend: Pages stays self-host/demo; cloud is a separate origin).

---

## Out of Scope for MVP

- Jira/Linear import during onboarding (Phase 3).
- Multi-project rollup charts (Phase 3).
- Pricing checkout (`spec.billing_hooks.md` is metadata only; landing prices may stay stubs).
- Marketing copy rewrite beyond CTA targets and a short hosted vs self-host note (`spec.landing.md` update happens when this slice ships).
- Teams tab / Project tab (`spec.teams.md`, `spec.project.md`).
- Real-time co-editing.
