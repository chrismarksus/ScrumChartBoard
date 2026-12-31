# Cloud Sync

## Overview

Phase 2 slice **(d)**. Makes the **server authoritative** for cloud projects. `localStorage` becomes an optimistic cache. The app handles brief offline periods and surfaces conflict notes when two devices diverge.

**User value:** A signed-in member can edit the board on a laptop, open the same project on a phone, and see the server copy — without copying `localStorage` or passing `?apiBase=` by hand.

Today `Store._save()` writes `localStorage` and, if `Store.apiBase` is set, `POST`s the full board with failures silently ignored. `Store.sync()` on load replaces local state with the server GET (`spec.board.md`, `DATA_FORMAT.md`). That last-write-wins, anonymous model stays for self-host. Cloud projects need revisions, auth, and visible failure.

See `spec.cloud_backend.md`, `spec.project_ownership.md`, `spec.persistence.md` (historical local-only note), and `spec.roadmap.md` (Persistence & Sync).

---

## Dependencies

- **Depends on:** `spec.cloud_backend.md` (a), `spec.auth_accounts.md` (b), `spec.project_ownership.md` (c).
- **Unblocks:** `spec.hosted_onboarding.md` (f) multi-device success path. `spec.shareable_links.md` (e) can read the same document; ship (e) after (d) so shared views see server-authoritative state.

---

## Scope

- Cloud `Store` mode keyed by `projectId` (not `team`/`project` strings).
- Load: `GET` project document; write cache; render board + charts from that document (BoardAdapter path in `spec.dashboard.md` / current `main.js`).
- Save: local cache immediately; authenticated `PUT` with `revision`.
- Server increments `revision` on successful write.
- If client `revision` is stale → `409` + current server document. Client shows a **conflict note** and does not silently clobber.
- Offline: queue unsent local mutations; banner "Offline — changes saved on this device"; flush when back online.
- Sync badge for cloud: distinct from the self-host `apiBase` badge (e.g. "Cloud" / "Offline" / "Conflict").
- Charts for cloud projects derive from the unified document (`config` + `board`), not from public `teams/{team}/...` files.

Conflict resolution UI for Phase 2 is intentionally small: **Keep server copy** or **Overwrite server with my copy** (owner/member). No three-way merge.

---

## Data Model

Uses `projects.revision` and the project document in `spec.cloud_backend.md`.

Client cache key (cloud): `scrum_cloud_project_{projectId}` → `{ revision, document, dirty, updatedAt }`.

Self-host key remains `scrum_board_{team}_{project}`.

Pending queue (cloud): `scrum_cloud_queue_{projectId}` → last unsent document + base revision (full-document queue is enough for Phase 2; operation log is out of scope).

---

## API Sketch

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/projects/:id` | Returns `{ id, name, revision, document, role }` |
| `PUT` | `/api/projects/:id/document` | Body `{ revision, document }`. Success: `{ revision: n+1 }`. Stale: `409` `{ error, code: "conflict", revision, document }` |

Rules:

- `revision` in the PUT must equal the server's current revision.
- Document validation matches slice (a): `board.cards` / `intervals` / `timelines` arrays required.
- Members may PUT; share-link viewers may not (`spec.shareable_links.md`).

---

## UX Notes

- On cloud project load, show a short loading state; never flash the "DOH! There is not data available!" empty chart error (`spec.dashboard.md`) for a valid owned project. Starter seed is slice (f); until then an empty board + empty charts with a "Add cards on the Board tab" hint is acceptable.
- Offline banner is persistent until the queue flushes or the user discards.
- Conflict note: modal or banner with the two actions above. Copy should say another device saved first.
- Failed PUT that is not a conflict (500, 401): keep local dirty state, show retry. 401 sends the user through sign-in and then retries.
- Self-host `apiBase` badge behaviour stays as shipped when `projectId` is absent.
- Theme reload on dashboard (`spec.roadmap.md`) still applies; after reload, cloud load reads server/cache again.

---

## Self-Host Anonymous Mode

- No change to `Store.sync()` / `_save()` for `?team=&project=` ± `?apiBase=`.
- Silent POST failure on self-host remains (current behaviour); cloud mode must **not** be silent on auth or conflict errors.
- `localStorage` remains the only store when `apiBase` is unset.
- Cloud cache keys must never overwrite `scrum_board_{team}_{project}` for the same browser.

---

## Security & Privacy

- Document GET/PUT require session + membership (`spec.project_ownership.md`).
- Cache is per browser profile; sign-out should clear cloud project caches for that user on the shared-device path (recommend: clear `scrum_cloud_*` keys on logout).
- Conflict responses include the server document — only to authorized members.
- Do not put session tokens in `localStorage` if cookie sessions were chosen (`spec.auth_accounts.md`).
- Offline queue stays on device; it is not a second source of truth after a successful flush.

---

## Acceptance Criteria

- [ ] Member opens `projectId` on a fresh browser and sees the server document (after signing in).
- [ ] Edit on device A, reload device B, B shows A's saved board (server wins when B has no dirty local edits).
- [ ] Successful PUT increments `revision`.
- [ ] Stale PUT returns `409` and the UI shows a conflict note with Keep server / Overwrite actions.
- [ ] With network disabled, edits persist in the local cache and a offline banner is shown; restoring the network flushes the queue if the revision is still current.
- [ ] Self-host board with `?apiBase=` still syncs via `/board?team=&project=` with no login.
- [ ] Cloud load of a valid project does not redirect to landing for missing `team`/`project` params.
- [ ] Sign-out clears cloud caches on that browser.

---

## Test Plan

- Unit tests for Store cloud mode: cache write, revision header/body, 409 handling, offline queue flush (mock `fetch`).
- API tests: PUT revision match/mismatch; validation errors; 401/404.
- Integration: two clients, sequential saves; forced conflict.
- Regression: existing Store specs for localStorage + apiBase.
- Manual: airplane-mode edit, reconnect, confirm banner clears; second device conflict.

---

## Open Questions

- Polling interval vs load-only refresh for the second device (recommend: refetch on focus + after local save; websockets out of Phase 2).
- Whether Overwrite is allowed for `member` or owner-only (recommend: any member, with the conflict note).
- Maximum offline queue age before forcing a reload from server.

---

## Out of Scope for MVP

- Real-time simultaneous editing, presence, CRDTs, OT.
- Field-level merge UI.
- Service worker / installable PWA (`spec.roadmap.md` near-term non-goals).
- Changing self-host last-write-wins `/board` semantics.
- Historical snapshots.
- Share-link read path (`spec.shareable_links.md`).
