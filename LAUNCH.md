# Lean is Law checkout

Use Part A now. It uses Razorpay Test Mode and sends a real attachment to your test inbox. The public ₹99 checkout opens only after the owner completes Part B.

## A. Test mode

1. Open PowerShell in the repository folder containing this guide. Use Node 22.13 or newer. Sign in to the Cloudflare account that owns `therealaarkay.workers.dev` and check the existing test database.

   ```powershell
   npx wrangler login
   npx wrangler whoami
   npx wrangler d1 info leanislaw-orders-paytest --config backend/live/wrangler.payments-test.jsonc
   ```

   Confirm the name is `leanislaw-orders-paytest` and the ID matches `database_id` in `backend/live/wrangler.payments-test.jsonc`. This database is already configured as `PAYTEST_DB`. The older sandbox uses `leanislaw-orders-test`. Test checkout sends PDFs only to the support Gmail address configured in `TEST_RECIPIENT_EMAIL`.

2. Apply the three migrations to the **new** database. The names shown should begin with 0001, 0002 and 0003. Use the second deploy command below to publish the updated staging **website** as well. Both workers are needed for this test.

   ```powershell
   $testConfig = 'backend/live/wrangler.payments-test.jsonc'
   npx wrangler d1 migrations list leanislaw-orders-paytest --remote --config $testConfig
   npx wrangler d1 migrations apply leanislaw-orders-paytest --remote --config $testConfig
   npx wrangler deploy --config $testConfig
   npx wrangler deploy --config backend/wrangler.staging.jsonc
   ```

   On its first deployment the test API stays closed until you add its secrets.

3. Set up Gmail. Open your existing Apps Script project and replace the contents of `Code.gs` with **all** of `backend/live/gmail-apps-script.gs`. In **Project Settings → Script properties**, set `EMAIL_BRIDGE_SECRET` to the same private random value you will enter in Cloudflare. Keep an existing strong value if the same script already serves another worker. Select **Deploy → Manage deployments → your web app → Edit → Version → New version → Deploy**. Use **Execute as me** and **Anyone** access. Approve the requested MailApp permission in your own Google account. Copy the existing URL ending in `/exec`. Editing the deployment keeps the URL. For first-time setup see [EMAIL_SETUP.md](backend/live/EMAIL_SETUP.md).

4. In Razorpay Dashboard select **Test Mode → Account & Settings → API Keys**. Use a key ID starting with `rzp_test_` and its matching secret. Choose a separate random webhook secret. For the test Turnstile widget use Cloudflare’s published passing secret `1x0000000000000000000000000000000AA`. Its matching public site key is already in the test config. Generate independent random values for `ORDER_RATE_LIMIT_SALT` and `ADMIN_TOKEN` in your password manager (32+ characters each). Keep them there. Run each command below and paste only its requested value at the hidden prompt.

   ```powershell
   npx wrangler secret put RAZORPAY_KEY_ID --config $testConfig
   npx wrangler secret put RAZORPAY_KEY_SECRET --config $testConfig
   npx wrangler secret put RAZORPAY_WEBHOOK_SECRET --config $testConfig
   npx wrangler secret put TURNSTILE_SECRET --config $testConfig
   npx wrangler secret put ORDER_RATE_LIMIT_SALT --config $testConfig
   npx wrangler secret put EMAIL_WEBAPP_URL --config $testConfig
   npx wrangler secret put EMAIL_BRIDGE_SECRET --config $testConfig
   npx wrangler secret put ADMIN_TOKEN --config $testConfig
   ```

   **If Razorpay rejects the test login**, run `& '..\Tools\node.exe' '.\scripts\check-test-keys.mjs'` in PowerShell from the checkout folder on the Windows machine with the project tools. At the first prompt paste the test ID, check for asterisks and press Enter. At the second prompt do the same for the matching secret. A read-only request checks the pair with Razorpay. Only a successful check updates both Cloudflare test keys together. The tool never creates an order. Keep the secret out of screenshots and chat.

5. In Razorpay **Test Mode → Account & Settings → Webhooks**, add this URL with the same **test webhook secret**. Enable `payment.captured`, `order.paid`, `refund.processed` and `payment.dispute.created`. The service also accepts `payment.refunded` if offered. Check for `refund.processed` during step 9. Confirm the webhook is enabled and payments are set to capture. The URL is `https://leanislaw-payments-test.therealaarkay.workers.dev/api/webhooks/razorpay`.

6. Open [test status](https://leanislaw-payments-test.therealaarkay.workers.dev/api/status). Look for `"mode":"test"`, `"checkoutReady":true` and an empty `missingGates` list. A missing `DB_SCHEMA` means the binding or migrations need checking. Open [staging checkout](https://leanislaw-staging.therealaarkay.workers.dev/live-checkout.html) and look for **TEST MODE: no real money**. Check the final response header with the following command. In your browser, press F12 and check **Console** for CSP errors when the challenge, checkout window and recovery page open.

   ```powershell
   curl.exe -sIL https://leanislaw-staging.therealaarkay.workers.dev/live-checkout.html
   curl.exe -sIL https://leanislaw-staging.therealaarkay.workers.dev/live-recover.html
   ```

   The final response should have one Content-Security-Policy. Its connect-src must contain the test API; script-src must allow Razorpay Checkout and Cloudflare Challenges. On macOS or Linux use `curl -sIL`.

7. Make **two separate test purchases** with fictional supported adult answers and your configured email. For the first purchase, keep the tab open. Select a test method offered in the checkout, such as Razorpay’s successful test UPI ID `success@razorpay` if available, or use a card from the [official test instructions](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/). Confirm the test payment. Download the PDF, copy the private recovery code, and open the **[TEST]** email. Check every PDF page for **TEST - NOT FOR SALE** and the matching test order. Download the attachment under a different filename. To compare both files, drag each into PowerShell after typing `Get-FileHash `. The two SHA256 values should match.

8. For the second purchase, close the tab immediately after the test payment succeeds. Confirm the second email arrives without reopening checkout. Check spam and Razorpay’s webhook delivery history. A missed webhook is also checked every 15 minutes for orders aged 10 minutes to 48 hours. The code is displayed only in a completed browser checkout. If the tab closed before the code appeared, the email still provides the PDF and support can resend it.

9. Open [staging recovery](https://leanislaw-staging.therealaarkay.workers.dev/live-recover.html), paste the first purchase’s code and download the same plan. Issue a **partial test refund** in Razorpay and retry recovery after webhook delivery. It should still work. Refund the rest and retry after the processed event. The same code should now be refused. Record both order references and results privately.

### Retest after the December checkout update

With the existing test settings and databases, run these commands from the reviewed project root. They update only the test site and test payment service. Publish the site first because the new payment service requires the consent field.

```powershell
npx wrangler deploy --config backend/wrangler.staging.jsonc
npx wrangler deploy --config backend/live/wrangler.payments-test.jsonc
node scripts/launch-check.mjs
```

Refresh staging. Repeat steps 6–9 with test credentials. Leave the checkbox empty first and verify checkout stops. Accept the terms and complete a test order. Copy the code while hidden, reveal it, then switch tabs and return. It should be hidden again. Check email and the download. Save the code privately before returning to answers. Confirm one email per purchase, including when closing the tab immediately after payment. No changes to the Google script, keys or database are needed for this update.

## B. Before real money — owner only

### Owner command for the reviewed December release

Use this on the original Windows computer from the checkout-work directory. It uses the local Node and Wrangler installation, a full Git checkout and the Cloudflare account already signed in on that computer. Complete the reviews and account setup below before opening. Use this command in place of manually editing the approval settings and deploying steps 4 and 5. Do not repeat database or secret setup already verified.

```powershell
& "..\Tools\node.exe" ".\scripts\owner-launch.mjs" --check
& "..\Tools\node.exe" ".\scripts\owner-launch.mjs" --open
```

- `--check` runs public read-only checks while paused. `--open` repeats them, checks the names of the eight Cloudflare secrets and asks about the five release decisions individually. Confirm only completed items. A pending review, a failed test or an unresolved policy decision means stop. Press Enter to decline. A readiness check cannot validate the secret values, prove delivery of a real purchase or provide legal approval.
- The tool uses the reviewed code and website from commit `5befe9a` and refuses to open if those inputs differ. It stores your confirmations and date under `%LOCALAPPDATA%\LeanIsLaw`. It builds temporary release copies for Cloudflare. Git files, staging settings, saved orders and existing keys stay unchanged.
- Cloudflare may ask about replacing remote configuration. Check the target names are `leanislaw-payments-live` and `leanislaw`. Leave the window open. The service is deployed with sales paused, followed by the website. After verifying both, the tool asks for `OPEN 99`. This allows real customers to pay ₹99. Press Enter to leave sales paused. Only the final deployment enables new orders.
- If final verification fails the tool attempts to restore the paused payment service. A closed window, interruption or failed restore can leave the status unknown. Check the [live status](https://leanislaw-payments-live.therealaarkay.workers.dev/api/status) and pause if needed. Never retry a customer charge to diagnose a failed confirmation.

To pause this release on the same computer, run this from checkout-work. Keep the approval record and the full Git history available.

```powershell
& "..\Tools\node.exe" ".\scripts\owner-launch.mjs" --pause
```

**Future updates** — The tracked site and production config still contain the pre-launch defaults. Publishing the tracked site through GitHub after opening can replace the owner-approved website and block checkout. Publishing the original payment config can also interrupt delivery. Finish any planned main-branch updates before opening. For later changes, pause first, review the new version and publish matching website and payment builds. Do not redeploy this December version over a newer release.

1. Have a qualified trainer and dietitian review the workout and nutrition material. **TODO(owner)** record their approval, the approved rules version and review date. Only then update the content’s `suitableForSale` and the real `APPROVED_RULES_VERSION` to match the generated model. Review the security and policy findings, confirm the seven-day cleanup wording and resolve the remaining legal and operating questions. Verify the principal business address before publishing it. See the [review notes and complaint procedure](LAUNCH-REVIEW.md).
2. Back up the live database. Check its current columns and migration history before applying changes. Earlier releases supported manual SQL setup.

   ```powershell
   $liveConfig = 'backend/live/wrangler.production.jsonc'
   $backup = Join-Path $env:TEMP ("lean-orders-" + (Get-Date -Format "yyyyMMdd-HHmmss") + ".local-backup.sql")
   npx wrangler d1 export leanislaw-orders-live --remote --config $liveConfig --output $backup
   if ($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $backup)) { throw "Backup failed. Stop here." }
   npx wrangler d1 migrations list leanislaw-orders-live --remote --config $liveConfig
   npx wrangler d1 execute leanislaw-orders-live --remote --config $liveConfig --command "PRAGMA table_info(live_orders)"
   npx wrangler d1 execute leanislaw-orders-live --remote --config $liveConfig --command "PRAGMA index_list(live_orders)"
   ```

   Keep the backup private and outside the repository. The **15 December 2026** snapshot was a manual installation. It already had `customer_email`, `email_attempted_at` and `email_sent_at`. The two email indexes were missing. All three new columns (`pending_plan_json`, `payment_checked_at`, `email_generation`) were absent.

   **Only if the manual database still matches those columns**, use the following two steps. The first adds any missing email indexes. The second installs the new order storage once. Repeating the full 0002 file would try to add existing columns again.

   ```powershell
   npx wrangler d1 execute leanislaw-orders-live --remote --config $liveConfig --file backend/live/manual/email-indexes.sql
   if ($LASTEXITCODE -ne 0) { throw "Email indexes failed. Stop here." }
   npx wrangler d1 execute leanislaw-orders-live --remote --config $liveConfig --file backend/live/schema/0003_server_fulfilment.sql
   if ($LASTEXITCODE -ne 0) { throw "Check the current columns before retrying." }
   npx wrangler d1 execute leanislaw-orders-live --remote --config $liveConfig --command "PRAGMA table_info(live_orders)"
   npx wrangler d1 execute leanislaw-orders-live --remote --config $liveConfig --command "PRAGMA index_list(live_orders)"
   ```

   Check for the three new columns and `idx_live_orders_email_pending`, `idx_live_orders_customer_email` and `idx_live_orders_reconcile`. If already present, skip these updates. For a different starting state, reconcile with the backup first. A database managed entirely by Wrangler should use its migration history and `npx wrangler d1 migrations apply leanislaw-orders-live --remote --config $liveConfig` instead. Never mix the two procedures.

3. In Razorpay **Live Mode**, check merchant identity, capture settings and the ₹99 final price. Configure the events from A5 at `https://leanislaw-payments-live.therealaarkay.workers.dev/api/webhooks/razorpay`. Use a distinct live webhook secret. In Cloudflare Turnstile, configure the real public site hostname and use the real site key in the live config. Set the eight Worker secrets listed in A4 using `--config $liveConfig` on each command. Use the live payment credentials, real Turnstile secret and independent live rate-limit salt and admin token. The Gmail bridge URL and signing secret must match the Apps Script deployment.
4. Deploy the reviewed API with sales paused and publish the matching site assets. If GitHub already publishes the root Worker, verify which commit it deployed. Check the production headers and refresh the checkout and recovery pages with the Console open.

   ```powershell
   npx wrangler deploy --config $liveConfig
   npx wrangler deploy --config wrangler.jsonc
   curl.exe -sIL https://leanislaw.therealaarkay.workers.dev/live-checkout.html
   curl.exe -sIL https://leanislaw.therealaarkay.workers.dev/live-recover.html
   node scripts/launch-check.mjs
   ```

   The production CSP should allow only the **live** payment API in addition to the named provider hosts. The checker prints each gate and reports technical failures. Intentionally paused sales may have outstanding approvals.
5. In the production config, enable each flag only after its named review is complete. Check `CONTENT_REVIEW_APPROVED`, `POLICY_PAGES_PUBLISHED`, `SECURITY_REVIEW_APPROVED`, `FULFILMENT_READY` and `EMAIL_DELIVERY_READY` one at a time. Set `LIVE_PAYMENTS_ENABLED` last. Deploy the updated live config and run `node scripts/launch-check.mjs --expect-live`. This check uses only GET and HEAD. **TODO(owner)** verify live dashboard settings, finished policies, qualified content approval and the staging inbox result before enabling sales.

## C. After launch

- **Pause new sales.** Set `LIVE_PAYMENTS_ENABLED` to `"false"` in the production config and run `npx wrangler deploy --config backend/live/wrangler.production.jsonc`. Keep the worker, D1, verification, webhook, mail and recovery settings available for existing buyers.
- **Resend a PDF.** Verify the buyer and order using your existing support process, especially for a changed address. Run the following in PowerShell 7. Enter the admin token privately. Use the test worker and test token for a rehearsal. Omit `email` to send to the stored address. A successful response says `sent`; `pending` means the scheduled retry has the order. Sending again after a confirmed success requests another copy.

  ```powershell
  $supportToken = Read-Host 'Admin token' -AsSecureString
  $payload = @{order_id='order_REPLACE_WITH_VERIFIED_ORDER'} | ConvertTo-Json
  # To correct an address, use this payload instead:
  # $payload = @{order_id='order_REPLACE_WITH_VERIFIED_ORDER'; email='verified@example.com'} | ConvertTo-Json
  Invoke-RestMethod -Method Post -Uri 'https://leanislaw-payments-live.therealaarkay.workers.dev/api/admin/resend-email' -Authentication Bearer -Token $supportToken -ContentType 'application/json' -Body $payload
  Remove-Variable supportToken
  ```

- **Refunds and disputes.** Process refunds in the correct Razorpay dashboard and check webhook delivery. A full refund or dispute revokes future access and prevents support resends. A partial refund preserves access by default. Set `REVOKE_ON_PARTIAL_REFUND="true"` only if you intentionally change this policy and customer wording. Files already downloaded or emailed remain with the recipient.
- **Email quota.** Personal Gmail accounts typically allow 100 Apps Script email recipients per day. Test deliveries and support resends also consume quota. When Gmail declines a send, the plan stays available for download and recovery. The worker retries pending email every 15 minutes in batches of up to 20. Keep the paid order reference for support. [Google Apps Script quotas](https://developers.google.com/apps-script/guides/services/quotas)
