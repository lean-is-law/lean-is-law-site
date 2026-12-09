# Lean is Law - One-purchase-one-plan backend (STAGING ONLY)

The working website is unchanged. This folder is a **disabled, separate experiment** and nothing here is served from the live `leanislaw` Worker.

## What the code does

- The server, not the browser or Pages CMS, sets the price to **Rs. 99 / 9,900 paise**.
- Server checks whether the questionnaire can currently be handled before it creates a Razorpay order. The database stores only a one-way hash of the approved profile until the purchase is confirmed.
- Cloudflare Turnstile is required before creating payment orders.
- Razorpay's response signature is checked with HMAC-SHA256 using the order ID from our own database.
- A separate Razorpay API lookup confirms **captured** status, matching order ID, INR currency, exact amount and no reported refund.
- Only then is a 256-bit access token issued; only its SHA-256 hash is stored.
- The same approved answers can finalise exactly one stored plan per order. The SQL schema uses `final_plans.order_id` as the primary key, and an atomic first-wins insert.
- A paid buyer can retrieve the **same saved** plan. They cannot alter one answer and generate another plan using that purchase.
- Nothing requires a paid AI or a PDF-generation API.

## Routing and deployment verification

`/sandbox` and `/sandbox/` both serve the staging checkout. The staging Worker is configured to run its script first and forwards ordinary website file requests to the `ASSETS` binding. `/api/health` returns a public, non-secret staging version marker and whether test checkout is ready. It never activates or charges live payments.

When checking Cloudflare deployment, compare the latest GitHub `main` commit with the most recent successful build for `leanislaw-staging` in Cloudflare → Workers & Pages → Deployments. The new `/api/health` route should return `revision: "sandbox-route-v2"`. If it returns a 404, the new Worker has not been deployed to that domain yet.

## Manual recovery of saved TEST plans

After a completed simulated payment, both the 10-step staging questionnaire
and the original fictional-profile sandbox display a 64-character **private
recovery code**. This is the same 256-bit random access token already issued
after verification; no new database credentials or payment API are needed.

A tester can copy the code, close the browser, then open
`https://leanislaw-staging.therealaarkay.workers.dev/sandbox-recover`.
The recovery page sends the code only in an HTTPS Authorization header to
`GET /api/plans/me`, using the existing hashed token in D1. It retrieves
the **original saved** test plan and downloads the same PDF without creating
a new order, saving new questionnaire answers or charging again. An unknown
token receives HTTP 401. Neither the recovery page nor the code is linked to
the live Worker.

The code is a **bearer secret**: anyone who obtains it can access that test
plan. It is deliberately not placed in URLs, stored in browser localStorage
or sent to an email service. Users must copy and retain it safely. Losing it
still means losing access. This is a test-only proof of re-download, **not**
a production customer identity/recovery system. Real use requires properly
authenticated account recovery, consent, user deletion, refunds, abuse
protection and a privacy review.

## Real 10-step questionnaire -> simulated INR 99 checkout

The staging-only route `https://leanislaw-staging.therealaarkay.workers.dev/sandbox-intake`
now uses the same ten-step questions and validation as the main website.
Use **fictional answers only**. This is an unreviewed development product, with
no policy or consent flow for actual customer health data.

- `backend/staging-intake-page.mjs` serves a staging-only copy of the real
  questionnaire without the public free-plan renderer.
- `dist/app.js` includes a conditional `window.LEAN_STAGING_ONLY` hook.
  The public questionnaire retains its existing preview; staging passes the
  exact form answers to `dist/staging-checkout.js` instead.
- The staging client does a preliminary suitability check and uses an official
  Cloudflare dummy test widget. The server validates the form and creates a
  Razorpay TEST order at the server-set price of INR 99.
- On captured test payment, the server saves exactly one final plan to D1.
  The PDF is downloaded only from the saved, authenticated server response.
- The access token stays in the tab's memory. A tester can separately copy
  the private test recovery code and later retrieve the exact saved plan.
  Production customer recovery remains unimplemented.

**Not production security:** the JavaScript fitness rules remain accessible
as static scripts, and the original public website still provides a free
*demonstration* PDF. For launch, replace the public full-plan demonstration
with a protected flow, add refunds/dispute handling, durable recovery,
expert fitness and nutrition reviews, real bot protection, privacy policy
and rate limiting. No real payments are enabled by this work.

## Razorpay sandbox checkout test — no real money

An isolated test page now lives at `https://leanislaw-staging.therealaarkay.workers.dev/sandbox`.

- It uses fictional sample profiles. It is **not** connected to actual paid customer intake.
- It loads Razorpay's official checkout in **Test Mode**, and the Cloudflare Turnstile *official dummy test widget*.
- The server accepts the test purchase flow only on the exact staging hostname, with a `rzp_test_` Key ID, `SANDBOX_CHECKOUT=true`, and **both live-launch flags set to false**.
- The official dummy Turnstile tokens verify using Cloudflare's published test secret; the dummy Siteverify response identifies hostname `example.com`. The dummy key pair is unsuitable for production and provides **no real bot protection**. Use real Turnstile credentials plus proper rate limiting for a future live release.
- The backend then validates the Razorpay signature and checks a captured, exact-₹99 INR test payment. It issues a temporary in-memory token and saves one immutable plan per test order in D1.
- The browser downloads a PDF generated from **the saved plan returned by the authenticated API**, not from new questionnaire answers.
- The access token is deliberately lost when the tab reloads. User account recovery, retention and refund handling are not implemented.
- Razorpay checkout may show test payment methods; **do not use real banking information**.

This is a sandbox build only: the main site's `wrangler.jsonc` is unchanged and the real checkout path remains disabled. The only newly enabled action is simulated payment testing on `leanislaw-staging`.

Cloudflare official test keys: https://developers.cloudflare.com/turnstile/troubleshooting/testing/

## Database binding configured

The Cloudflare D1 test database **leanislaw-orders-test** is now referenced in
`backend/wrangler.staging.jsonc` as binding `DB`.
The separate `backend/wrangler.staging.example.jsonc` remains a reusable placeholder.

**Configuration is not deployment:** the database binding becomes active only if
someone deliberately deploys the separate staging Worker using its configuration.
The root `wrangler.jsonc` and the live `leanislaw` website are unchanged.
Both staging flags remain false, so even a staged deployment will refuse orders.

## Deliberate launch barriers

The staging configuration `backend/wrangler.staging.jsonc` retains both
`PAYMENTS_ENABLED=false` and `CONTENT_REVIEW_APPROVED=false`.
`SANDBOX_CHECKOUT=true` permits only simulated Razorpay test payments with explicit safety checks.
Never set these to true for a real customer yet.

The existing root `wrangler.jsonc` has **not been changed**. GitHub-to-Cloudflare deployments continue using only your existing static website, so this code cannot charge a user.

## Before any real deployment

1. Have a qualified exercise professional and registered dietitian review **all** exercise sets/reps, adaptations, nutrition content, suitability and exclusions. The current plan content is still unreviewed.
2. Create a separate **test-mode** Razorpay account/key pair. Never commit API keys or secrets to GitHub, Pages CMS or browser code.
3. Create a Cloudflare D1 database, then apply `backend/migrations/0001_orders.sql`.
4. The D1 ID is now configured in `backend/wrangler.staging.jsonc`. Before a separate staging deployment, configure a Turnstile widget and hostname. Never deploy this staging configuration to the live `leanislaw` Worker.
5. Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `TURNSTILE_SECRET` as encrypted Worker secrets in Cloudflare, **not in code**.
6. Complete payment capture/refund and dispute webhook processing, fraud-rate limits, privacy consent, retention/deletion policy, error recovery, and test payment flows before accepting real money.
7. Integrate the website's frontend checkout securely so a customer can pay for a server-approved profile and store the temporary entitlement token. Keep protected plan downloads behind the entitlement.
8. Re-evaluate pricing and Razorpay fees; any Pages CMS price is display-only, the backend currently always charges Rs.99.

## Local tests

Run `node backend/tests/payment-staging.test.mjs` with Node 22+.
The tests mock the Razorpay APIs, Turnstile and D1, so they do not process payments or create accounts.

**The current demo questionnaire and PDF are publicly accessible for testing.**
They are NOT a protected paid product. Disable ungated final plan generation and
public production downloads before switching payments on.

## Endpoints, once intentionally activated in a staging Worker

- `POST /api/orders` - server checks answers, Turnstile and amount; creates provider order
- `POST /api/orders/verify` - verifies Razorpay checkout signature AND captured payment; issues token
- `POST /api/plans/finalize` - verifies token, prevents changing the approved answers, saves first plan
- `GET /api/plans/me` - retrieves exactly the saved plan for an authenticated token

## Data safety notes

The database stores a profile digest until payment and, after finalization, a reduced plan record. Height and weight are not stored in that reduced record. This still involves personal fitness information. Obtain consent, handle user deletion requests and design a secure recovery flow before collecting real submissions. Plan access tokens are secrets and must not be placed in public URLs, analytics events, or local storage without evaluating the risk.

References:
- Razorpay: https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/
- Razorpay security checklist: https://razorpay.com/security/checklist
- Cloudflare D1: https://developers.cloudflare.com/d1/get-started/
- Cloudflare static assets + backend: https://developers.cloudflare.com/workers/static-assets/binding/
