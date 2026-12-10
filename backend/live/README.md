# Lean is Law — Real-payment infrastructure (DEPLOYED, CHECKOUT DISABLED)

The separate Razorpay Live Mode API Worker has been deployed as `leanislaw-payments-live` on Cloudflare. It is NOT the existing `leanislaw` website or the `leanislaw-staging` test backend. Its checkout remains **disabled** (`checkoutReady:false`) because the real-product approval flags are off. The public website and tested Razorpay sandbox remain separate and functional.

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

## Customer policy and support pages (10 December 2026)

The verified customer-support email is `therealaarkay@gmail.com`.
Pages added to the existing static public website:

- `/contact.html`: support email and current pre-launch service status.
- `/pricing.html`: planned one-time INR 99 price, PDF delivery and eligibility limits.
- `/privacy.html`: **DRAFT**, explicitly unapproved and noindex.
- `/terms.html`: **DRAFT**, explicitly unapproved and noindex.
- `/refund-policy.html`: **DRAFT**, explicitly unapproved and noindex.

The homepage, questionnaire, sample page, checkout and recovery page link to the relevant information. These draft pages **must not be considered the final policies** and must not be submitted as approved to Razorpay.

Before customer sales, the merchant must confirm the legal business name matching KYC, operational contact details (including phone/address as required), the final no-change-of-mind refund terms with legally required exceptions and handling times, data retention and deletion periods, and the full payment/digital delivery terms. The final wording should receive appropriate professional review. Until then, `POLICY_PAGES_PUBLISHED=false` must remain in place.

## Planned refund rule — no voluntary refunds for delivered digital plans

The product owner's intended customer policy is **no change-of-mind refunds
after successful delivery of the personalised PDF**. This is a one-time
digital purchase, not a subscription. `dist/refund-policy.html`,
`dist/terms.html` and `dist/pricing.html` use that wording.

The policy explicitly preserves applicable consumer remedies for duplicate
charges, non-delivery, defective/deficient service and material
misrepresentation. Indian consumer/e-commerce protections cover digital
products. The policy is **still a draft** pending legal and operational
review; reimbursement procedures, complaint-handling service levels and
payment-method refund processing timelines must be confirmed before launch.
The current webhook code revokes the saved plan even for partial refunds;
review this behavior before switching on real payments.

`POLICY_PAGES_PUBLISHED=false` and `LIVE_PAYMENTS_ENABLED=false` remain
unchanged. Do not use a blanket "no refunds under any circumstances" claim.

## Guardrails (all initially OFF)

`backend/live/wrangler.production.jsonc` now binds the separate live D1 database, which has the five application tables. The example config remains a placeholder reference. All payment-release flags are still `false`, and the rules version remains `NO_APPROVED_MODEL_YET`.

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

## Remaining checks before the first real charge

### Business and payment operations
- Verify Razorpay KYC/live account approval. The live API keys, webhook secret and real Turnstile secret have been reported as saved in encrypted Cloudflare Worker settings; verify availability without exposing their values, and never share or commit secrets.
- Confirm capture/settlement settings, supported payment methods,
  fees/taxes and merchant legal name.
- The operator reports adding `ORDER_RATE_LIMIT_SALT` as a Worker secret. Confirm it is configured and validate rate limiting under expected traffic.
- The separate `leanislaw-orders-live` D1 database was created and the user confirmed all five tables exist. Check indexes and database binding after any change.
- Create real Turnstile widget for the main site. Protect order creation
  with a provider rate limit and replay/abuse tests.
- The operator reports registering Razorpay's Live Mode webhook at
  `https://leanislaw-payments-live.therealaarkay.workers.dev/api/webhooks/razorpay`.
  Confirm the selected refund/dispute event types and receipt of a correctly signed delivery without leaking its secret.
- Simulate and verify duplicate/out-of-order webhooks,
  full and partial refunds, disputed payments, customer cancellations,
  duplicate checkout callbacks and lost browser connectivity.
- Review and finalise the pre-launch Contact, Pricing, Privacy, Terms and Refund/Cancellation pages. Only Contact and Pricing are public information; the three policies remain explicitly labelled drafts and the publication flag stays off.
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
