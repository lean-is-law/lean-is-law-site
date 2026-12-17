# Lean is Law — Gmail PDF email delivery setup (pre-launch)

This integration is prepared **but NOT enabled for live payments**. A verified
purchase will save exactly one plan, generate the PDF on the Cloudflare Worker
and email that very same PDF as an attachment. The buyer can also immediately
download the saved plan on the website and later re-download with the code.
There is no automatic newsletter or marketing subscription.

**Cost/capacity:** Google Apps Script MailApp is free for small-volume use with
a regular Gmail account, currently limited to approximately **100 recipients
per day** (quota may change). If the quota or provider is unavailable,
email is marked pending; the PDF remains accessible on the website, and the
15-minute Worker cron can retry pending delivery later.

Important: Cloudflare Email Service on Workers Free currently cannot send to
**arbitrary, unverified customer addresses**. Do not use a Cloudflare Email
Sending Free binding for general customer mail.

## What the business owner needs to do

1. Sign into `https://script.google.com/` using the Gmail account
   `therealaarkay@gmail.com`. Open your existing project. For first-time setup, create a **New project** named
   `Lean is Law PDF Delivery`.
2. Delete the starter contents of `Code.gs`, then copy **all** of
   `backend/live/gmail-apps-script.gs` into the editor. Save.
3. Under **Project Settings** (gear icon) > **Script Properties**, add:
   - Name: `EMAIL_BRIDGE_SECRET`
   - Value: a newly generated, random password of **at least 32 characters**.
   Do NOT reuse Razorpay, Turnstile or rate-limit secrets. Do not paste the
   secret into GitHub or ChatGPT.
4. For an existing web app, choose **Deploy → Manage deployments → select your web app → Edit → Version → New version → Deploy**. This preserves the existing /exec URL. On first setup choose **Deploy → New deployment → Web app**.
   - Execute as: **Me** (the account owner)
   - Who has access: **Anyone** (the URL accepts POST but HMAC validation
     refuses unsigned or tampered orders; customers do not interact directly).
   - Authorize MailApp access when Google prompts for permission.
5. Copy the deployed Web App URL, which starts with
   `https://script.google.com/macros/s/` and ends with `/exec`.
   **Keep it private**, although the message signature is the main control.
6. In Cloudflare, select `leanislaw-payments-test` for Part A or `leanislaw-payments-live` for the reviewed launch. Go to
   Settings > Variables and Secrets, and add both as **Secret** variables:
   - `EMAIL_WEBAPP_URL` = the Apps Script **/exec** URL
   - `EMAIL_BRIDGE_SECRET` = the **same** new random secret from step 3.
   Never put either into the public website or GitHub.
7. Keep `EMAIL_DELIVERY_READY` **false** in the production Wrangler config.
   Keep `LIVE_PAYMENTS_ENABLED`, `POLICY_PAGES_PUBLISHED`,
   `CONTENT_REVIEW_APPROVED`, `SECURITY_REVIEW_APPROVED` and
   `FULFILMENT_READY` **false**.
   The real checkout must stay disabled until the content and delivery
   undergo independent security, legal and suitability review.

## Database and inbox test

Follow [LAUNCH.md](../../LAUNCH.md) to apply migrations 0001–0003 to the new paytest D1 database.
Check the live database's migration history separately before applying 0002 and 0003 there.
The worker signs the mode and delivery generation. Staging mail has a [TEST] subject.
Earlier signed live messages remain valid. Admin resends deliberately use a new generation after a successful delivery.

## Safeguards built into code

- Do not charge if the email bridge URL/secret or
  `EMAIL_DELIVERY_READY` is missing.
- Verify captured Razorpay payment server-side and save the approved plan
  before attempting an email.
- Require customer email and matching confirmation inputs before checkout;
  email address stored in D1 for order support, sent to Razorpay for prefill.
- Mailer accepts only HMAC-SHA256 signed payloads containing a verified
  order identifier and PDF bytes. No customer can trigger the script directly
  without the private shared secret.
- Apps Script avoids duplicate sends for repeated same-order messages using
  a lock and sent-order record. This record store has a Google Apps Script
  properties quota; revisit it as order volume grows.
- D1 records email attempts and success. Failures do not erase the already
  saved PDF. Cloudflare's existing scheduled trigger retries pending email
  deliveries after a cooldown.
- The emailed attachment contains plan details, **not the private recovery
  code**. The customer gets their code in the browser only.
- The initial launch needs an end-to-end controlled email test with a
  non-paying test account and a manual inbox check; automated GitHub tests
  do NOT confirm real Gmail deliverability.

## Operational limitations

- No SMTP password, Gmail password or OAuth refresh token is required in
  the Worker; Apps Script runs under the owner's authorised Google account.
- Google may limit sending, block unverified scripts or require permissions;
  if so, the backup provider is Brevo (free-tier daily email limit, but free
  personal Gmail sender addresses may be rewritten).
- Customers must be able to obtain their purchased PDFs even if Google has
  a temporary outage. Retain the on-site saved plan and recovery-code route.
- Unlimited code re-downloads means no fixed application expiry, **not** an
  ironclad guarantee of perpetual hosting or indefinite operation.
- Email service access, mailbox privacy, failure notifications and quota
  monitoring must be tested before accepting money.

Official resources:
- https://developers.google.com/apps-script/guides/web
- https://developers.google.com/apps-script/reference/mail/mail-app
- https://developers.google.com/apps-script/guides/services/quotas
