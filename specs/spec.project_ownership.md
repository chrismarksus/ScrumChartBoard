# Project Ownership

## Overview

Phase 2 slice **(c)**. Introduces the hosted **project** as an owned resource: a signed-in user can create a project, invite others, and open only projects they belong to. Each project holds the unified document from `spec.cloud_backend.md` (config + board state; snapshots later).

**User value:** Work is no longer "whoever knows the `team`/`project` strings." Owners control membership. Invitees open the same live project after signing in.

This is distinct from the placeholder **Project** tab in `spec.project.md` (unbuilt Gantt-style page) and from anonymous `?project=` query strings used by self-host (`spec.dashboard.md`, `spec.board.md`).

See `spec.auth_accounts.md`, `spec.cloud_sync.md`, `spec.shareable_links.md`, `spec.hosted_onboarding.md`, and `spec.roadmap.md`.

---

## Dependencies

- **Depends on:** `spec.cloud_backend.md` (a), `spec.auth_accounts.md` (b).
- **Unblocks:** `spec.cloud_sync.md` (d), `spec.shareable_links.md` (e), `spec.hosted_onboarding.md` (f), `spec.billing_hooks.md` (g).

---

## Scope

- Create project (owner = current user). Seed an empty unified document (starter sample content is slice f).
- List projects the current user owns or is invited to (API; full "My projects" page is slice f).
- Membership roles for Phase 2: `owner` and `member`. Members can read and write the project document. Only owners invite, revoke, rename, or delete.
- Invite by email: pending invite until the invitee signs in with that email (or accepts while signed in).
- Authorization on every cloud project read/write: session required; membership required.
- Cloud app entry: `dashboard.html?projectId=<uuid>` (exact param name may be `projectId`). Anonymous `?team=&project=` is ignored for owned cloud projects.
- Delete project (owner only) with confirmation (reuse the confirm pattern in `spec.confirm_delete.md` when UI exists; API must still require owner).

---

## Data Model

### `project_members`

| Field | Notes |
|---|---|
| `projectId` | FK |
| `userId` | FK |
| `role` | `owner` \| `member` |
| `createdAt` | |

Unique (`projectId`, `userId`). Exactly one `owner` in Phase 2 (transfer of ownership is out of scope).

### `project_invites`

| Field | Notes |
|---|---|
| `id` | UUID |
| `projectId` | FK |
| `email` | Lowercase |
| `role` | `member` |
| `tokenHash` | For invite links |
| `invitedBy` | user id |
| `expiresAt` | Recommend 14 days |
| `acceptedAt` | null until accepted |

`projects.ownerUserId` stays in sync with the owner membership row.

---

## API Sketch

All routes require a valid session (`401` otherwise). Non-members receive `404` (not `403`) on project IDs they cannot see, to reduce ID probing.

| Method | Path | Who | Purpose |
|---|---|---|---|
| `POST` | `/api/projects` | signed-in | Create `{ name }` → project + empty document + owner membership |
| `GET` | `/api/projects` | signed-in | List `{ id, name, role, updatedAt }` for memberships |
| `GET` | `/api/projects/:id` | member | Metadata + document |
| `PATCH` | `/api/projects/:id` | owner | Rename |
| `DELETE` | `/api/projects/:id` | owner | Delete project, members, invites, document |
| `POST` | `/api/projects/:id/invites` | owner | `{ email }` → pending invite |
| `GET` | `/api/projects/:id/members` | member | List members + pending invites (invites visible to owner) |
| `DELETE` | `/api/projects/:id/members/:userId` | owner | Remove member (cannot remove self as last owner) |
| `POST` | `/api/invites/accept` | signed-in | `{ token }` binds membership if email matches |

Document writes (`PUT .../document`) are specified in `spec.cloud_sync.md`; this slice must already **authorize** those writes as member-only.

---

## UX Notes

- Minimal UI for this slice to be shippable: after sign-in, **Create project** (name field) and a plain list of project names linking to `dashboard.html?projectId=...`.
- Project settings drawer or page: members list, invite-by-email, pending invites, remove member. Owner-only controls hidden for members.
- Invite email contains a link; if the invitee is signed out, send them through sign-in (`spec.auth_accounts.md`) and then accept.
- Opening a `projectId` without membership shows a generic "Project not found" (same as missing).
- Do **not** add a Project tab to the main tab bar (`spec.main_tabbar.md`). Membership UI is not a planning tab.
- Board / Planner / Timeline / Dashboard tabs stay as they are; they load the owned project's board document instead of `scrum_board_{team}_{project}` when `projectId` is present (full sync semantics in slice d; this slice may still write through a simple authenticated GET/PUT).

---

## Self-Host Anonymous Mode

- Self-host continues to key everything by `?team=` and `?project=` strings.
- No membership tables required for Docker/self-host.
- A self-host operator who later enables cloud mode is a different deployment; anonymous URLs must not suddenly require login on existing self-host installs.
- Sample project `abc` / `sample` remains a public demo, not an owned cloud project.

---

## Security & Privacy

- Every cloud project endpoint checks session + membership.
- Invite tokens: hashed, expiring, single accept; email on the invite must match the signed-in user's email.
- Owners cannot invite themselves as a second role; duplicate invites refresh expiry rather than creating unbounded rows.
- Removing a member immediately denies subsequent API access; cached local copies are a slice (d) concern and must not be treated as authorization.
- Project names and member emails are visible to other members — say so in invite copy.
- Audit log is Phase 3/Studio; Phase 2 still records `createdAt` / `invitedBy` for support.

---

## Acceptance Criteria

- [ ] Signed-in user can create a project and is stored as `owner`.
- [ ] `GET /api/projects` returns only projects the caller belongs to.
- [ ] Non-member `GET /api/projects/:id` returns `404`.
- [ ] Owner can invite an email; invitee who signs in with that email becomes `member` and can open the project.
- [ ] Member cannot invite, delete the project, or remove other members.
- [ ] Owner can remove a member; that user then gets `404` on the project.
- [ ] Unauthenticated cloud project calls return `401`.
- [ ] Self-host `?team=abc&project=sample` still opens without an account.
- [ ] Main tab bar is unchanged (no new Project/Teams tab).

---

## Test Plan

- API tests: create/list/get; 401/404 matrix for owner, member, stranger, anonymous; invite accept with matching and mismatched email; expired invite; member forbidden on owner routes.
- SPA tests (jsdom or E2E): create project → land on dashboard URL with `projectId`; stranger URL shows not found.
- Regression: anonymous board localStorage keying unchanged when `projectId` is absent.

---

## Open Questions

- Can a user belong to many projects in Phase 2? (Recommend: yes, no hard cap until billing.)
- Invite email: required for this slice, or is copy-paste invite link enough for first ship? (Recommend: link + email send if slice b already sends mail.)
- Rename: owner only, confirmed above — should members suggest names? (No.)
- Soft-delete vs hard-delete of projects.

---

## Out of Scope for MVP

- Roles beyond owner/member (viewer role is approximated by share links in `spec.shareable_links.md`).
- Ownership transfer, organizations/workspaces, seat limits.
- The unbuilt Project tab (`spec.project.md`) and Teams tab (`spec.teams.md`).
- Read-only public links (`spec.shareable_links.md`).
- Conflict-aware sync (`spec.cloud_sync.md`).
- Onboarding sample seed and polished "My projects" (`spec.hosted_onboarding.md`).
- Per-project Stripe metadata (`spec.billing_hooks.md`).
