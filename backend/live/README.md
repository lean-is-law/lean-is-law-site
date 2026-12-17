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
  with scheduled cleanup every 15 minutes; no raw IP address is stored in the table.
- Razorpay checkout HMAC verification against the order ID in D1,
  followed by a separate captured-payment API lookup.
- A D1 entitlement token stored only as its SHA-256 hash; one
  immutable `live_plans` row per `live_orders` payment.
- Authenticated re-download of the **same saved plan**, not new content.
  Pausing new sales does not automatically remove old purchasers' access.
- A separate `dist/live-checkout.html` real-purchase page and
  `dist/live-recover.html` recovery page. The checkout page is fail-closed:
  no questionnaire, Razorpay or customer-data scripts load unless the
  backend status approves launch. At readiness, public calls to action lead to checkout.
- Separate webhook secret for Razorpay's raw-body signed event
  verification, deduplicated by Razorpay event ID.
- Confirmed refund/dispute updates block further plan retrieval,
  including events that arrive before final payment verification.
  Full refunds and disputes revoke access. Partial refunds retain access by default.
  Set REVOKE_ON_PARTIAL_REFUND=true to revoke access for confirmed partial refunds.
- Mocked integration tests; no real transactions or stored credentials.

## Production D1 configured (separate deployed Worker, checkout disabled)

The new Cloudflare D1 database `leanislaw-orders-live` is now identified by
`b40e647a-903b-4e68-9b5c-e3868c9bba2d` in
`backend/live/wrangler.production.jsonc`. The separate production Worker was deployed manually, live secrets were added by the owner, and the five application tables were confirmed in Cloudflare D1. This **does not** enable any real charges.
The original `backend/live/wrangler.production.example.jsonc` is retained
with its placeholder ID for future reference.

**Database setup:** The original five tables were confirmed in `leanislaw-orders-live` only. Before using email collection and delivery, the owner must apply `backend/live/schema/0002_customer_email.sql` and then 0003_server_fulfilment.sql to the live database after approvals. The dedicated paytest database uses the same migrations.
Do not apply this schema to `leanislaw-orders-test`.

**Deployed but not open for sales:** The separate real Worker exists, but the checkout must not be activated solely because it deploys. All payment flags remain false; email delivery setup and professional fitness content review are outstanding.

## Customer policy and support pages (10 December 2026)

The individual merchant is **Rhythm Kumar**, operating Lean is Law from
Sukapur, New Panvel, Maharashtra, India. Contact
`therealaarkay@gmail.com` and `+91 8168532312`.
The business owner confirmed KYC approval, India-only sales, no existing
GST registration, ₹99 as the final cost for this particular product,
48-hour complaint acknowledgement and a seven-day resolution target.

The website policy wording is now drafted in complete customer-facing form
with an effective date rather than unfinished placeholders:

- `/contact.html`: merchant, grievance contact and support.
- `/pricing.html`: one-time ₹99 final total; download plus emailed PDF.
- `/privacy.html`: questionnaire, order email, Cloudflare/Razorpay/Google
  services, ongoing stored-plan access and privacy requests.
- `/terms.html`: truthful health disclosure, supported 18–64 adult
  profiles, allergy limitations, digital plan use and support.
- `/refund-policy.html`: no voluntary change-of-mind refunds after
  delivery; legally required exceptions, handling targets and disputes.

**Review pending.** The contact page lists the business address supplied by the owner.
Confirm the address disclosure is sufficient before accepting live sales.
See the [review notes](../../LAUNCH-REVIEW.md). The merchant and qualified reviewer must
confirm policy accuracy, provider-specific timelines and the product's
fitness/nutrition risk disclosures. Keep `POLICY_PAGES_PUBLISHED=false`
until this review and technical email testing are complete.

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
The default webhook policy retains access after partial refunds and revokes it after a full refund or dispute.

`POLICY_PAGES_PUBLISHED=false` and `LIVE_PAYMENTS_ENABLED=false` remain
unchanged. Do not use a blanket "no refunds under any circumstances" claim.

## Emailing the actual purchased PDF

The user has requested **automatic emailing of the finished PDF as an
attachment**, plus the browser download and the recovery-code route.
This is prepared in `backend/live/email-delivery.mjs` (signed bridge)
and `backend/live/gmail-apps-script.gs` (authorised owner's Gmail),
with customer email supplied through the paid checkout and retained
against the Razorpay order. The production-only D1 migration
`schema/0002_customer_email.sql` adds the required columns.

No Gmail password is stored. The setup is in `EMAIL_SETUP.md`, including
the new private Cloudflare variables `EMAIL_WEBAPP_URL` and
`EMAIL_BRIDGE_SECRET`. The production flag `EMAIL_DELIVERY_READY=false`
must remain off until credentials, database migration and controlled
end-to-end delivery tests are completed. Order creation requires the
email provider gate as well as all original release approvals.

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

## Testing the complete purchase

Follow [the launch checklist](../../LAUNCH.md) for both deployments, dashboard events and support resends.
The same code runs on the fixed payments-test hostname with a distinct PAYTEST_DB binding,
test Razorpay keys and a designated test inbox. Each page of its PDF contains the test order reference.
On both deployments the worker snapshots the reduced plan at checkout. Signed captures, the browser
and scheduled reconciliation use that snapshot. Pending unpaid snapshots expire after seven days.
For new paid orders, saving the final plan and clearing the matching temporary copy happen
in a single D1 batch. An interrupted write retains the draft for a retry. The saved plan is
structured data. The PDF writer renders the email attachment and downloads from this data.
Existing saved purchases keep their original choices when future templates change.
The first scheduled run after expiry clears the unpaid snapshot even when payment credentials
are unavailable. The order record still retains the email address and profile digest. This
is a snapshot cleanup, not an erasure of the entire order. The privacy wording awaits review.
An interrupted payment confirmation can be retried in the original tab without another
order. The payment result is held in memory only. If the tab closes, email delivery and
reconciliation still operate independently. Support should check the original order first.
Verification issues a private code and stores its digest. The email contains the PDF only.
Support can retry delivery through POST /api/admin/resend-email using a private ADMIN_TOKEN.
A successful explicit resend uses its own signed delivery generation. Routine retries reuse that generation.
