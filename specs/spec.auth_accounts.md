# Auth & Accounts

## Overview

Phase 2 slice **(b)**. Adds real accounts and sessions for the hosted cloud so a person can sign up, sign in, and sign out. This is the identity layer that project ownership (`spec.project_ownership.md`) and the rest of Phase 2 require.

**User value:** A new user can create an account in seconds (target: contribute to the overall "sign up → live project in under 60 seconds" goal in `spec.roadmap.md` and issue #116) and return later on another device as the same person.

Today there is no login. Anyone who knows `?team=` and `?project=` can open the SPA; anyone who can reach the thin server can `GET`/`POST /board`. Roadmap rule: **do not add half-auth**. This slice ships a complete sign-in loop for cloud mode, or it does not ship.

See `spec.cloud_backend.md`, `spec.landing.md`, `spec.hosted_onboarding.md`, and `spec.roadmap.md`.

---

## Dependencies

- **Depends on:** `spec.cloud_backend.md` (a) — user table / store and `cloud` mode.
- **Unblocks:** `spec.project_ownership.md` (c), and every later cloud UX slice.

Auth can land before projects exist: a signed-in user with zero projects is a valid state. The "My projects" list is slice (f).

---

## Scope

- Account record: email (required), optional display name, created timestamps.
- Sign-up and sign-in for **cloud mode only**.
- Session that the SPA and `/api/*` can trust (httpOnly cookie recommended).
- Sign-out that invalidates the session.
- Minimal account chrome: "Sign in" / signed-in email or name / "Sign out" on hosted landing and app shell.
- CSRF protection for cookie sessions; secure cookie flags in production.
- Rate limits on auth endpoints (tighter than the general filesystem budget).
- Clear error states: invalid/expired link, unknown email (without account enumeration where practical), network failure.

First factor (pick via OPEN DECISION below): **email magic link** and/or **OAuth** (GitHub and/or Google). Passwords are not required for Phase 2.

---

## Auth Options (OPEN DECISION)

### OPEN DECISION 4 — First sign-in method

| Option | What it is | Tradeoffs |
|---|---|---|
| **A. Email magic link** | User enters email; server sends a one-time link. | No password storage; depends on outbound email deliverability. |
| **B. OAuth only** (GitHub and/or Google) | Redirect to provider; we store provider subject + email. | Fast for developers; excludes users without those accounts. |
| **C. Magic link + one OAuth provider** | Either path creates the same `users` row (match on verified email). | Best conversion; more moving parts (email + OAuth app). |

**Recommendation:** Option C if email sending is available; otherwise Option A first, OAuth immediately after. Do not ship password auth in Phase 2 unless the owner explicitly wants it.

### OPEN DECISION 5 — Auth implementation

| Option | What it is | Tradeoffs |
|---|---|---|
| **A. First-party** | We issue magic-link tokens and sessions in our DB. | Fits MIT self-host later; we own email templates and token hygiene. |
| **B. Library** (e.g. Auth.js / Passport) | Battle-tested handlers inside `server/`. | Less custom crypto; still our hosting and email. |
| **C. Hosted IdP** (Clerk, Auth0, Cognito, etc.) | Vendor hosts login UI and sessions. | Fastest UX; cost, vendor lock-in, harder air-gapped/self-host story. |

**Recommendation:** Option B (or A if the owner wants zero auth libraries). Option C only if the owner accepts a hosted-only dependency for the Team tier.

SSO/SAML stays out of Phase 2 (paid/Studio later, per `spec.roadmap.md` and `spec.landing.md`).

### OPEN DECISION 6 — Session transport

| Option | Tradeoffs |
|---|---|
| **A. httpOnly Secure SameSite cookie** | Natural for same-origin SPA+API (backend option A). CSRF needed. |
| **B. Bearer token in `localStorage`** | Easier CORS; XSS can steal the token. |

**Recommendation:** Option A when the SPA and API share an origin.

---

## Data Model

Extends `users` from `spec.cloud_backend.md`.

### `auth_tokens` (magic link) — if email is chosen

| Field | Notes |
|---|---|
| `id` | UUID |
| `userId` or `email` | Account to bind after verify |
| `tokenHash` | Store hash only, never the raw token |
| `expiresAt` | Short TTL (recommend 15 minutes) |
| `consumedAt` | Single use |

### `sessions`

| Field | Notes |
|---|---|
| `id` | UUID |
| `userId` | FK |
| `expiresAt` | Sliding or fixed (recommend 30 days sliding) |
| `createdAt` | |

### `oauth_identities` — if OAuth is chosen

| Field | Notes |
|---|---|
| `userId` | FK |
| `provider` | `github` \| `google` |
| `providerSubject` | Unique per provider |

---

## API Sketch

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/auth/magic-link` | Body `{ email }`. Always 204/200 with generic "check your email" if email auth is on. |
| `GET` | `/api/auth/callback` | Consumes magic-link token; sets session cookie; redirects into the app. |
| `GET` | `/api/auth/oauth/:provider` | Starts OAuth. |
| `GET` | `/api/auth/oauth/:provider/callback` | Completes OAuth; sets session. |
| `POST` | `/api/auth/logout` | Clears session. |
| `GET` | `/api/me` | `{ id, email, displayName }` or `401`. |

Exact paths may vary; behaviour must match.

---

## UX Notes

- Hosted landing (`spec.landing.md`): add **Sign in**. Keep **See sample dashboard** as the anonymous sample (`?team=abc&project=sample`).
- Magic-link request screen: email field + submit; success copy does not reveal whether the email was new.
- After first successful sign-in, land on a signed-in empty state **or** continue into slice (f) onboarding when that slice exists. Until (f), a simple "You're signed in" page with sign-out is enough for this slice to be independently shippable.
- Theme/palette: auth screens use the same CSS custom properties as the rest of the app (`spec.roadmap.md` theming).
- Self-host builds hide Sign in entirely.

---

## Self-Host Anonymous Mode

- `selfhost` mode does not mount auth routes and does not require cookies.
- `dashboard.html?team=&project=` continues to work with no account.
- Optional `?apiBase=` sync stays anonymous, matching today’s `server/`.
- GitHub Pages demo stays account-free.

---

## Security & Privacy

- No half-auth: cloud `/api/projects*` (slice c+) must reject missing/invalid sessions with `401`. Do not ship a UI that "looks logged in" while APIs stay open.
- Magic-link tokens: high entropy, hashed at rest, single use, short TTL, HTTPS only.
- Session cookies: `HttpOnly`, `Secure`, `SameSite=Lax` (or `Strict` if OAuth redirects allow).
- OAuth: validate `state`; store only provider subject + verified email.
- Do not log raw tokens, cookies, or magic-link URLs.
- Email is personal data: collect the minimum; document retention in a later privacy note.
- Account enumeration: magic-link request returns the same response for unknown and known emails.
- Rate-limit magic-link sends per IP and per email.

---

## Acceptance Criteria

- [ ] In cloud mode, a new visitor can create an account with the chosen method and receive a session.
- [ ] `GET /api/me` returns the account when the session is valid and `401` otherwise.
- [ ] Sign-out clears the session; `GET /api/me` then returns `401`.
- [ ] Expired or reused magic-link tokens fail closed (if email auth is enabled).
- [ ] Self-host / default mode: no sign-in wall; sample dashboard URL still loads.
- [ ] Auth screens respect the active palette and light/dark mode.
- [ ] Owner has recorded choices for OPEN DECISION 4–6 before implementation merges.

---

## Test Plan

- API tests: sign-in happy path (with test double for email/OAuth); `/api/me` 401/200; logout; reused token rejected; rate limit on magic-link.
- Session fixation / cookie flags asserted in tests where the test runner can see `Set-Cookie`.
- SPA: signed-out cloud landing shows Sign in; self-host landing does not.
- Regression: existing `npm test` board/chart specs and self-host `/board` tests stay green.
- Manual: complete sign-in on a phone-width viewport; confirm theme switcher still works.

---

## Open Questions

- Which OAuth providers, if any, for the first hosted launch?
- Who sends email (SMTP, transactional provider) and what From domain?
- Session length and "remember this device" copy.
- Whether display name is collected at first sign-in or later.
- Account deletion / export (recommend: out of Phase 2 unless legally required for launch).

---

## Out of Scope for MVP

- SSO, SAML, SCIM (`spec.roadmap.md` Phase 4).
- Passwords, MFA, social account linking UI beyond the first chosen methods.
- Project membership (`spec.project_ownership.md`).
- User dashboard / project list (`spec.hosted_onboarding.md`).
- Billing identity (`spec.billing_hooks.md`).
- Auth on self-host anonymous `/board`.
- Half-finished login that does not protect APIs.
