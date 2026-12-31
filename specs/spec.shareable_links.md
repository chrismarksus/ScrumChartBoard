# Shareable Links

## Overview

Phase 2 slice **(e)**. Lets a project owner create a **read-only** link so someone can view the dashboard and board **without** being a member. Access is granted by an unguessable token or by a project visibility setting — both are specified; the owner picks the default via OPEN DECISION below.

**User value:** A ScrumMaster can send a stakeholder a URL and they see charts and the board without creating an account. This is the Phase 2 form of "shareable links" on the landing Team tier (`spec.landing.md`). Phase 3 may extend public dashboard links; this slice delivers the first working read-only share.

See `spec.project_ownership.md`, `spec.cloud_sync.md`, `spec.dashboard.md`, `spec.board.md`, and `spec.roadmap.md`.

---

## Dependencies

- **Depends on:** `spec.cloud_backend.md` (a), `spec.auth_accounts.md` (b), `spec.project_ownership.md` (c), `spec.cloud_sync.md` (d).
- **Unblocks:** Phase 2 success criterion "shareable" project. Slice (f) should expose Share in the hosted project chrome once this slice exists.

---

## Scope

- Owner can create, copy, and revoke a share link for a project.
- Link opens a read-only view of Dashboard + Board + Planner + Timeline (same four tabs as `spec.main_tabbar.md`). No edits, no imports, no invites, no JSON Editor save.
- Token is unguessable (≥128 bits). Store hash only.
- Optional expiry (owner can set "no expiry" or a date). Revoke is immediate.
- Visibility setting on the project: `private` (default) or `link` (anyone with the current link). `public` listed-in-directory is out of scope.
- Viewer chrome: banner "Read-only shared view" + project name. No Sign-in required to view; Sign in remains available.
- Members who open a share link while signed in still get their member (writable) session if they are members; the share token does not downgrade a member.

---

## Share Options (OPEN DECISION)

### OPEN DECISION 7 — Default share mechanism

| Option | What it is | Tradeoffs |
|---|---|---|
| **A. Token URLs only** | `?share=<token>` (or `/s/<token>`). Project stays `visibility: private`. | Easy revoke; URL is the secret. Leaked URL = access until revoke. |
| **B. Visibility `link` + token** | Owner sets visibility to `link`; URL still carries a token so `projectId` alone is not enough. | Clearer settings UI; two concepts to explain. |
| **C. Visibility `link` without secret** | Anyone who knows `projectId` can read. | Simple; UUID guessing is unlikely but weaker than a token. |

**Recommendation:** Option B (visibility flag + secret token). Option C is not recommended.

---

## Data Model

### `share_links`

| Field | Notes |
|---|---|
| `id` | UUID |
| `projectId` | FK |
| `tokenHash` | Unique |
| `createdBy` | owner user id |
| `createdAt` | |
| `expiresAt` | null = no expiry |
| `revokedAt` | null = active |

Phase 2: at most one **active** share link per project (creating a new one revokes the previous). Multiple concurrent links are out of scope.

`projects.visibility`: `private` \| `link`.

---

## API Sketch

| Method | Path | Who | Purpose |
|---|---|---|---|
| `POST` | `/api/projects/:id/share` | owner | Create/rotate link; returns raw token **once** + URL |
| `DELETE` | `/api/projects/:id/share` | owner | Revoke active link; set visibility `private` |
| `GET` | `/api/share/:token` | anyone | Read-only `{ name, revision, document }` or `404` if invalid/expired/revoked |

`GET /api/share/:token` must not accept writes. `PUT` on that path is `405`.

Rate-limit share GETs per IP (same order as other API limits).

---

## UX Notes

- Owner control lives in project settings (slice c UI), not on a new tab.
- Copy button puts the full URL on the clipboard; show the URL once after create/rotate.
- Read-only view: hide add-card form, drag handles, delete, import, planner create/edit, timeline edit, theme editing of data. Palette/mode switcher may stay (local preference only).
- Invalid token: same generic not-found as unknown project.
- Shared dashboard uses the unified document (config + board) so charts render without `teams/` JSON files (`spec.cloud_sync.md`).
- `?tab=` still works on the share URL (`spec.main_tabbar.md`).

---

## Self-Host Anonymous Mode

- Self-host has no share tokens. "Sharing" remains "send the `?team=&project=` URL" plus optional network access to `apiBase`, as today.
- Do not require tokens to open self-host projects.
- Cloud share routes are not mounted in `selfhost` mode.

---

## Security & Privacy

- Tokens hashed at rest; raw token only in the URL and the one-time create response.
- Revoked/expired tokens return `404`.
- Share GET returns project document (card titles, etc.) — owners must see copy that the link is a secret.
- No indexable public gallery. Recommend `noindex` on share pages.
- Share viewers cannot list members or emails.
- Referrer leakage: prefer path tokens over query tokens if the owner chooses; if query tokens are used, document the risk.
- CSRF does not apply to GET share reads; writes remain cookie-auth member-only.

---

## Acceptance Criteria

- [ ] Owner can create a share link and open it in a signed-out browser; dashboard charts and board cards are visible.
- [ ] Signed-out share viewer cannot add, drag, delete, or import; API writes with only the share token fail.
- [ ] Revoked or expired token shows not-found; previously loaded tab cannot save.
- [ ] Non-owner member cannot create or revoke the link.
- [ ] Rotating the link invalidates the previous URL.
- [ ] Private project without a token is not readable by `projectId` alone.
- [ ] Self-host sample URL still works with no share token.

---

## Test Plan

- API: create/revoke/rotate; GET valid/invalid/expired; PUT rejected; member 403/404 on share admin routes.
- SPA/E2E: open share URL signed out; assert read-only banner and absence of add-card form; revoke; reload fails.
- Regression: member session on the same project remains writable.

---

## Open Questions

- Path form `/s/<token>` vs query `?share=` (recommend path).
- Should share viewers see the Planner and Timeline tabs or Dashboard+Board only? (Recommend: all four tabs, read-only, so "planning + charts" matches the Phase 2 success line.)
- Default expiry: none vs 30 days.

---

## Out of Scope for MVP

- Password-protected share links.
- Per-viewer analytics.
- Embeddable iframe / white-label.
- Public directory of projects.
- Commenting or suggested edits by viewers.
- Phase 3 "shareable read-only dashboard links" marketing expansion beyond this read-only token view.
- Self-host token shares.
