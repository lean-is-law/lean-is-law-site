# Lean is Law — REAL-payment integration (NOT DEPLOYED)

This directory prepares a **separate** Razorpay Live Mode payment backend.
It is NOT the existing `leanislaw` website or the `leanislaw-staging`
test backend. No real checkout is active. The public app and its tested
Razorpay sandbox continue working.

**Important distinction:** Code readiness is not product readiness.
The existing fitness/rules library is explicitly unreviewed
(`details.suitableForSale=false`), so the production backend refuses to
create a real-payment order even if someone sets its flags to `true`.
Until the fitness content is reviewed and a new rules version explicitly
approved, no customer should be asked to pay.

## Already implemented

- Separate production-only Worker, with a fixed INR 99 = 9,900 paise
  amount set by the backend. Client-supplied prices are ignored.
- Rejects all `rzp_test_` keys; accepts only `rzp_live_` credentials.
- Strict website Origin/CORS, expected standalone Worker hostname and
  HTTPS enforcement.
- Real Cloudflare Turnstile Siteverify with exact production hostname
  and `lean_checkout` action. **Dummy test widgets will fail.**
- Hashed-IP D1 order throttling (maximum 20 order attempts per hour per IP),
  with daily scheduled cleanup; no raw IP address is stored in the table.
- Razorpay checkout HMAC verification against the order ID in D1,
  followed by a separate captured-payment API lookup.
- A D1 entitlement token stored only as its SHA-256 hash; one
  immutable `live_plans` row per `live_orders` payment.
- Authenticated re-download of the **same saved plan**, not new content.
  Pausing new sales does not automatically remove old purchasers' access.
- A separate `dist/live-checkout.html` real-purchase page and
  `dist/live-recover.html` recovery page. The checkout page is fail-closed:
  no questionnaire, Razorpay or customer-data scripts load unless the
  backend status approves launch. The public website does not link to it.
- Separate webhook secret for Razorpay's raw-body signed event
  verification, deduplicated by Razorpay event ID.
- Confirmed refund/dispute updates block further plan retrieval,
  including events that arrive before final payment verification.
  **Partial refunds currently revoke plan access too:** this must agree
  with the published customer policy before launch.
- Mocked integration tests; no real transactions or stored credentials.

## Production D1 selected (configuration only)

The new Cloudflare D1 database `leanislaw-orders-live` is now identified by
`b40e647a-903b-4e68-9b5c-e3868c9bba2d` in
`backend/live/wrangler.production.jsonc`. This **does not** deploy the
production Worker, add secrets, initialize tables, or accept real charges.
The original `backend/live/wrangler.production.example.jsonc` is retained
with its placeholder ID for future reference.

**Database setup still needed:** apply the SQL in
`backend/live/schema/0001_live_checkout.sql` to **only**
`leanislaw-orders-live`. There should then be five application tables:
`live_orders`, `live_plans`, `blocked_payments`,
`checkout_limits`, and `razorpay_webhook_events`.
Do not apply this schema to `leanislaw-orders-test`.

**Deployment is deliberately postponed:** the real Worker and live checkout
must not be deployed or activated solely because the D1 ID is set. All
launch flags remain false, and the fitness rules remain unapproved.

## Guardrails (all initially OFF)

`backend/live/wrangler.production.example.jsonc` is an **unusable
example**, intentionally missing a real production D1 database ID.
Its payment-release flags are all `false`; its rules version is
`NO_APPROVED_MODEL_YET`.

This Worker can create an order only when all these conditions hold:
1. A separate production D1 database is configured.
2. Live Razorpay key pair, webhook secret and real Turnstile secret
   exist as encrypted Cloudflare Worker secrets.
3. `LIVE_PAYMENTS_ENABLED=true`
4. `CONTENT_REVIEW_APPROVED=true`
5. `POLICY_PAGES_PUBLISHED=true`
6. `SECURITY_REVIEW_APPROVED=true`
7. `FULFILMENT_READY=true`
8. `APPROVED_RULES_VERSION` equals a genuinely approved new plan
   version, and the generated plan has `suitableForSale=true`.

Setting the flags alone will NOT approve today's fitness generator.
Do not alter the existing root `wrangler.jsonc` or staging config.

## Integration still required before first REAL charge

### Business and payment operations
- Razorpay KYC/live account approval and live API keys, configured only
  in a separate production Worker; never share or commit secret values.
- Confirm capture/settlement settings, supported payment methods,
  fees/taxes and merchant legal name.
- Create a high-entropy `ORDER_RATE_LIMIT_SALT` secret for hashed per-IP
  abuse prevention; rate-limit support must be reviewed under expected traffic.
- Create `leanislaw-orders-live` (NEW D1, **not** the existing test DB),
  then apply `schema/0001_live_checkout.sql` there only.
- Create real Turnstile widget for the main site. Protect order creation
  with a provider rate limit and replay/abuse tests.
- Register Razorpay Live Mode webhook
  `https://leanislaw-payments-live.therealaarkay.workers.dev/api/webhooks/razorpay`
  with a NEW, private webhook secret; subscribe to
  `refund.processed`, `payment.refunded`, and
  `payment.dispute.created`, as available.
- Simulate and verify duplicate/out-of-order webhooks,
  full and partial refunds, disputed payments, customer cancellations,
  duplicate checkout callbacks and lost browser connectivity.
- Publish accurate business contact, Privacy Policy, Terms, Refund/
  Cancellation Policy, and other pages required by Razorpay or law.
- Review the existing, currently disabled customer checkout/recovery pages
  for accessibility and payment failures. Add identity-verified support for
  lost access and payment interruptions. Do not rely solely on a manually
  copied recovery code for a real paid consumer product.
- Verify an approved plan library with a qualified exercise
  professional and registered dietitian. Do not mark `suitableForSale=true`
  until actual clinical/fitness content has been evaluated.

### Set up when the above exists

The separate production Worker expects encrypted secrets:
`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`,
`RAZORPAY_WEBHOOK_SECRET`, `TURNSTILE_SECRET`,
`ORDER_RATE_LIMIT_SALT`.
Its public configuration includes
`PUBLIC_ORIGIN=https://leanislaw.therealaarkay.workers.dev`,
`TURNSTILE_EXPECTED_HOSTNAME=leanislaw.therealaarkay.workers.dev`,
`TURNSTILE_EXPECTED_ACTION=lean_checkout`,
`TURNSTILE_SITE_KEY=<your public production widget key>`, and
`EXPECTED_WORKER_HOSTNAME=leanislaw-payments-live.therealaarkay.workers.dev`.

The Live Worker is designed to be hosted on a separate workers.dev
hostname. The primary website must use strict Origin/CORS to call it;
do not copy the API key secret into frontend JavaScript.

## Endpoints (not live)

- `GET /api/status` — reports checkout readiness, no credentials
- `POST /api/orders` — validate Turnstile, approved answers, create INR 99 order
- `POST /api/orders/verify` — verify signature and Razorpay captured status
- `POST /api/plans/finalize` — first-wins storage for one approved plan
- `GET /api/plans/me` — re-download the same saved plan with bearer token
- `POST /api/webhooks/razorpay` — signed refund/dispute revocation

### Automated tests

Run `node backend/live/tests/live-checkout.test.mjs` and
`node backend/live/tests/checkout-client.test.mjs` with Node 22.
All payments, signed events, D1 operations and Turnstile responses are
mocked. CI is intentionally offline; a separate sandbox acceptance
test and a professional security review are needed before production.

Official docs:
- https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/
- https://razorpay.com/security/checklist
- https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
- https://developers.cloudflare.com/d1/reference/migrations/
