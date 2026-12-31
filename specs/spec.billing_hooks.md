# Billing Hooks

## Overview

Phase 2 slice **(g)**. Adds **Stripe customer and project metadata hooks** so a later paid Team tier can charge without reshaping accounts or projects. Actual charging, invoices, and enforced seat limits are a **soft launch**: hooks and test-mode wiring only, unless the owner later expands scope.

**User value:** Hosted projects can be associated with a billing customer when paid plans turn on. Free Phase 2 users are not blocked by a paywall. Landing Team/Studio prices may remain stubs (`spec.landing.md`).

See `spec.auth_accounts.md`, `spec.project_ownership.md`, `spec.hosted_onboarding.md`, `spec.roadmap.md`, and issue #116.

---

## Dependencies

- **Depends on:** `spec.cloud_backend.md` (a), `spec.auth_accounts.md` (b), `spec.project_ownership.md` (c). Does not require (d)–(f) to merge, but should land after (c) so `projectId` exists.
- **Unblocks:** Phase 3 monetization (real Checkout, pricing CTAs). Not required for the 60-second free-project success path.

---

## Scope

- Persist `stripeCustomerId` on the user (nullable).
- Persist optional `stripe` metadata on the project: `{ projectId, ownerUserId }` sent to Stripe as Customer/Subscription metadata when a customer exists.
- Server-side Stripe SDK in **cloud** mode only; secret key from environment.
- Create Stripe Customer on first billing-related action **or** lazily when an owner opens a "Billing" stub — pick one in implementation, document it.
- Webhook endpoint that verifies Stripe signatures and records `customer.updated` / test events; no entitlement enforcement in Phase 2.
- Owner-only billing stub page or section: "Billing is not enabled yet" plus customer id presence for operators in test mode.
- Feature flag `BILLING_ENABLED` default **off**. When off, no Stripe calls.

---

## Billing Options (OPEN DECISION)

### OPEN DECISION 8 — Who is the Stripe Customer?

| Option | What it is | Tradeoffs |
|---|---|---|
| **A. User = Customer** | Each owner user maps to one Stripe Customer; projects are metadata. | Matches "pay per team" loosely if one owner = one team; messy if one user owns many paid projects. |
| **B. Project = Customer** | Each project is a Stripe Customer. | Clean per-project billing; more customers; invitees are not the payer. |
| **C. Future Organization = Customer** | Introduce orgs now. | Right long-term for Team tier; extra model in Phase 2. |

**Recommendation:** Option A for Phase 2 hooks (user-level `stripeCustomerId`) with `projectId` in metadata. Revisit B/C before real charging in Phase 3.

### OPEN DECISION 9 — Soft-launch depth

| Option | Tradeoffs |
|---|---|
| **A. Metadata + webhook only** | Smallest; no Checkout UI. |
| **B. Test-mode Checkout Session** | Proves the funnel; still no live charges. |
| **C. Live charges** | Out of Phase 2 unless the owner explicitly expands #116. |

**Recommendation:** Option A; Option B if the owner wants a clickable "Start free trial" before Phase 3.

---

## Data Model

On `users` (`spec.cloud_backend.md` / `spec.auth_accounts.md`):

| Field | Notes |
|---|---|
| `stripeCustomerId` | `cus_...` or null |

On `projects` (optional columns):

| Field | Notes |
|---|---|
| `billingStatus` | `none` (default) \| `trial` \| `active` \| `past_due` — unused for enforcement in Phase 2 |
| `stripeSubscriptionId` | null in Phase 2 unless Option 9B |

Webhook inbox table `stripe_events`: `id` (Stripe event id, unique), `type`, `receivedAt`, `payload` (JSON). Idempotent processing.

---

## API Sketch

| Method | Path | Who | Purpose |
|---|---|---|---|
| `POST` | `/api/billing/customer` | signed-in owner | Ensure Stripe Customer; store id |
| `POST` | `/api/billing/webhook` | Stripe | Raw body + signature verify |
| `GET` | `/api/billing/status` | signed-in | `{ enabled, customerIdPresent, billingStatus }` |

No card data touches our server (Stripe-hosted fields only, when Checkout exists).

---

## UX Notes

- No paywall on create-project or onboarding (`spec.hosted_onboarding.md`).
- Landing Team "Start free trial" may stay `#` until Phase 3 (`spec.landing.md`). If Option 9B is chosen, that CTA may open test Checkout for signed-in owners only.
- Billing stub uses the same theme tokens as the rest of the app.
- Self-host UI never shows billing.

---

## Self-Host Anonymous Mode

- Self-host and GitHub Pages builds omit Stripe keys, webhook route, and billing UI.
- MIT open core stays free with no phone-home billing check.
- Cloud billing code paths must be unreachable when `SCRUM_MODE` is not `cloud` or `BILLING_ENABLED` is off.

---

## Security & Privacy

- Stripe secret key and webhook secret only in server environment.
- Webhook: verify signature; reject missing/invalid signatures with `400`; constant-time compare via Stripe SDK.
- Idempotency: duplicate event ids are no-ops.
- Do not log full webhook payloads if they contain emails; log event id + type.
- `GET /api/billing/status` never returns the secret key; customer id only to the owning user.
- PCI: no PAN/CVC on our origin in Phase 2.

---

## Acceptance Criteria

- [ ] With billing flag off, cloud onboarding and project APIs behave as in slices (a)–(f); no Stripe network calls.
- [ ] With billing flag on and test keys, ensuring a customer stores `stripeCustomerId` on the user.
- [ ] Project id and owner user id can be attached as Stripe metadata (API or documented script).
- [ ] Webhook with invalid signature is rejected; valid test event is stored once even if delivered twice.
- [ ] Non-owner cannot call billing customer ensure for someone else's user.
- [ ] Self-host server starts with no Stripe env vars and serves `/board` as today.
- [ ] No Phase 2 UI blocks a free user from creating or opening a project.

---

## Test Plan

- Unit: flag off short-circuit; metadata payload shape; webhook idempotency with fixture events.
- API: signature failure; authz on `/api/billing/*`.
- Do not call live Stripe in CI; use fixtures or Stripe mock.
- Regression: self-host `server/security.test.js` still passes.

---

## Open Questions

- Tax, currency, and price IDs — deferred to Phase 3.
- Whether invitees count as seats (Phase 3).
- Customer portal vs custom billing page later.
- Data processing agreement / Stripe as subprocessor for hosted privacy notes.

---

## Out of Scope for MVP

- Live charges, dunning, invoices, receipts UI.
- Seat enforcement, plan limits, feature gating of share links or sync.
- Studio contracts, SLAs, custom invoicing.
- Changing landing price stubs unless Option 9B is explicitly chosen.
- Self-host billing.
- Using billing state to deny Phase 2 free-project success.
