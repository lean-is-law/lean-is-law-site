# Lean Is Law service descriptions and checkout acknowledgement

## What is ready

This release covers the ₹99 Personalised Workout Plan & Preference-Based Meal Ideas and the ₹499 one-hour Google Meet session. The customer-facing pages, generated PDFs and email templates describe the services without discussing certification or independent review. No professional endorsement is claimed. This wording does not establish legal compliance. The repository stays in test-safe mode. Only a confirmed release copy enables sales. Saved purchases use the existing database.

## Test the website

Run this command in PowerShell on the owner's computer. It verifies the branch, runs the tests, then updates only the two Cloudflare test services. The local launcher uses the account from the two successful 19 December test uploads. If it is unavailable, the equivalent in-repository script is scripts/stage-v2.mjs. Use the existing test account. No migration, new secret, Razorpay dashboard change or real payment is required.

```powershell
& "E:\Lean Is Law\Tools\node.exe" "E:\Lean Is Law\transparency-account.cjs" --stage
```

1. Check the founder section, pricing, FAQ and Terms on https://leanislaw-staging.therealaarkay.workers.dev/ on mobile and desktop.
2. Open /live-checkout and /coaching on that test site. Check for TEST MODE before continuing. Both boxes must start empty. Accepting only one must leave payment disabled. Unticking either must disable payment again.
3. Use the configured test inbox and test payment method. Verify the ₹99 PDF has the new title, optional meals notice, seven menus and recovery. Verify the ₹499 booking, link and calendar entry. Test sessions can create real calendar invitations, so use an owner-controlled slot and inbox.
4. Check email wording after updating Google below. Old messages and downloaded files cannot change. Earlier orders retain their saved plans. Recovered copies use the current PDF renderer once it is published.

## Update Google emails separately

The existing Apps Script deployment may serve both test and live orders. Changing that deployment will update outgoing messages for both. Keep the previous version number for rollback. Test with a separate deployment and test-only settings if you need full isolation. Do not change the live URL to perform a test.

```powershell
Get-Content -Raw -Encoding UTF8 "E:\Lean Is Law\transparency\backend\live\gmail-apps-script.gs" | Set-Clipboard
```

In **Lean Is Law PDF Delivery**, replace Code.gs with the copied source. Save it. For the shared deployment, when ready to change email wording, choose **Deploy → Manage deployments → Edit → New version → Deploy**. Keep the existing URL, permissions, Calendar service and private properties. Confirm a test PDF email and a Meet confirmation. Never paste private keys into source or chat.

## Consent and meal checks

The server requires existing consent plus the exact product acknowledgement before requesting an order or reserving an hour. Receipt prefixes lil_P02_ and lil_C02_ identify the PDF and session service acknowledgements respectively for Terms version 2 dated 20 December 2026. The prior lil_P01_ and lil_C01_ receipts refer to version 1 at revision 0e48aba. They remain unchanged. See the checkout text in dist/live-payment-flow.js and dist/coaching.html at this revision. Each receipt retains its full random suffix. Order creation time is live_orders.created_at or coaching_bookings.created. It records acceptance when the order was submitted, not an exact tick time or proof that the customer read the text. Older receipts do not evidence this acknowledgement. For future changes, archive the original wording in Git, increment the relevant code in the client and backend/payment-core.mjs and update tests together.

Only food choices, exclusions, staple preference, meal source, facilities, preparation time and budget reach the meal selector. Availability is inferred from what the buyer can source or prepare. No inventory or price service is used. Ingredient rotation helps vary suggestions. It does not calculate nutrient targets. Health and allergy checks still run first.

## Before any public change

The owner confirmed professional review on 20 December 2026 and requested release of the tested version. This is an owner confirmation, not an independent audit. The release script checks the private release copy after owner confirmation and before upload. It leaves the tracked and test settings off. For any later content change, confirm the review again. Use scripts/owner-launch.mjs --check for read-only checks, --upgrade for an approved update, --pause to stop new sales, and --open to resume a paused release after checking the issue. Keep the current deployment IDs available for rollback.

---

## Historical setup notes for the earlier versions

The following instructions are retained for reference and existing-order support. They do not apply to publishing this update.

# Add ₹499 coaching to the existing ₹99 site

Use this section if the ₹99 checkout is already open. The booking change is separate from the current public website until you publish it. Avoid merging to an auto-deploying main branch or running a plain production deploy. The repository's default flags close checkout.

## 1. Get a separate copy on your Windows computer

In PowerShell, run these lines one at a time. Stop on any error. The existing checkout folder stays on its current branch.

```powershell
Set-Location 'E:\Lean Is Law\checkout-work'
git -c safe.directory='E:/Lean Is Law/checkout-work' fetch origin coaching/release-ten-with-current-pdf
git -c safe.directory='E:/Lean Is Law/checkout-work' worktree add --detach '..\coaching-release' FETCH_HEAD
Set-Location '..\coaching-release'
$node = '..\Tools\node.exe'
$wrangler = '..\Tools\cloudflare\node_modules\wrangler\bin\wrangler.js'
& $node --test 'backend/tests/*.test.mjs' 'backend/live/tests/*.test.mjs' 'tests/*.test.js'
```

If the coaching worktree already exists, use that folder and check for unsaved changes before updating. Do not overwrite local work.

## 2. Allow Google Meet to create private session links

Open [Google Apps Script](https://script.google.com/home) under the account that sends the existing PDF emails. The same account will host the meetings.

1. Open the existing Lean is Law mail project. Note its current deployment version so you can roll back. Copy the updated script with the PowerShell line below, then replace the previous mail bridge code in the editor. Leave all script properties and private keys alone.

   ```powershell
   Get-Content -Raw -Encoding UTF8 '.\backend\live\gmail-apps-script.gs' | Set-Clipboard
   ```

2. Choose **Services → + → Google Calendar API → Add**. Keep the identifier **Calendar** and save. If you use a standard Google Cloud project, also enable the Calendar API in that project.
3. Select **prepareCoaching** in the function menu and click **Run**. Review Google's permission request. This checks Calendar, Meet availability and email quota without creating an event or sending mail. Stop if the check fails.
4. Choose **Deploy → Manage deployments → Edit → New version → Deploy** for the existing web app. Keep its existing URL, execution identity and access settings. If the test service uses a different script project, update that test project first. A shared deployment also serves the existing PDF emails. Check PDF delivery immediately after this change and restore the previous version if it fails.

## 3. Test the new site

These commands add new booking tables to the test database and publish just the two test services. Run each in the same PowerShell window from the coaching-release folder. Check each target before continuing.

```powershell
$testConfig = 'backend/live/wrangler.payments-test.jsonc'
& $node $wrangler d1 execute leanislaw-orders-paytest --remote --config $testConfig --file backend/live/schema/0004_coaching.sql
& $node $wrangler deploy --config $testConfig
& $node $wrangler deploy --config backend/wrangler.staging.jsonc
```

- Open the [staging homepage](https://leanislaw-staging.therealaarkay.workers.dev/) on desktop and phone. Confirm there is no sample menu. Use **Get My Personalised Plan** and verify that the page shows test mode.
- Choose an hour and answer all ten questions. Change the goal and check that question two changes with it. Use the existing test inbox and Razorpay test mode only. Verify the amount is ₹499. Check a second tab cannot take an hour while payment is pending. The hold lasts up to 12 minutes and ends no later than the 24-hour cutoff.
- After a successful test, close the tab. Check the organiser calendar shows one 60-minute event, the customer email has a working Meet link, and only the separate coach email includes all ten answers grouped into five lines. Both test emails go to the test inbox. Verify a booked time disappears. A full test refund should cancel the event and free a future time.
- Check ₹99 test purchase, PDF email, recovery and full-refund blocking still work. Review the published staging terms, privacy, prices and cancellation wording. Resolve any delivery or policy concerns before enabling bookings.

### When a confirmed booking has no email

Keep the original booking. Use **Check email status** in the original tab or let the 15-minute retry run. Meet opens when the customer follows the emailed link. For a test update with the booking tables already present, skip the database command above. The two test deployments preserve existing bookings.

In the test database, check just the delivery status. Keep all order details private.

```sql
SELECT state, notified, COUNT(*) AS total FROM coaching_bookings
WHERE state IN ('confirmed','review','cancelled') GROUP BY state, notified;
```

Matching state and notified values mean Google acknowledged the request. A pending label is retried. For `pending:unauthorized`, check the version serving test requests in Apps Script Executions and the existing signing configuration. Older PDF-only versions reject coaching requests. For `calendar_error`, check Calendar access and run **prepareCoaching**. For `meeting_pending`, wait for the existing event. For `meeting_failed`, check its conference status. For `buyer_mail`, `coach_mail` or `mail_daily_limit`, check the sender's permissions and quota. The old script can return only a general `mail_send_unavailable` for several of these cases. Never share signing secrets, private Meet URLs or raw responses.

## 4. Publish only after testing

This release keeps the existing 1.1.0 PDF. If the combined test site is already running the tested coaching form, leave that site in place. The first command checks both sites and the existing database structure. Type PREPARE to save a private SQL backup under %LOCALAPPDATA%\LeanIsLaw\Production-backups and add empty booking tables. Press Enter to cancel. The first command never publishes or pauses sales. Keep this backup private because it may contain customer data. Proceed only after storage is verified.

The second command verifies all eight live payment and delivery settings by name, checks the live checkout and staged changes, then asks for owner confirmations. Complete this during a quiet period. Both checkouts pause temporarily during the update. Keep PowerShell open and verify the targets are leanislaw-payments-live and leanislaw.

```powershell
& $node '.\scripts\owner-launch.mjs' --prepare-coaching
& $node '.\scripts\owner-launch.mjs' --upgrade
```

Only type **OPEN BOTH** when ready to accept real orders for both products. Verify the public booking page and PDF entry point. The release checks read availability without buying. If paused mid-update use `--open` from this same folder once the issue is fixed. Use `--pause` on this release to pause new sales while preserving recovery and processing existing bookings. The previous release script cannot manage paid coaching bookings.


</details>

## Day-to-day operation

- Start times are 6, 7, 10 and 11 am and 3, 4, 7 and 8 pm IST every day. The booking service offers the next 14 dates starting tomorrow. Each slot closes exactly 24 hours before it starts. A payment first verified at or after the cutoff needs review for rescheduling or a refund. It checks website bookings and blocked hours. Unrelated Google Calendar events do not remove slots. Reserve these hours for coaching or block conflicts before accepting orders.
- To block a single unbooked start in the Cloudflare D1 console, substitute the desired local date and time in the example. Use the correct test or live database. Existing bookings must be handled directly with the customer. Removing a calendar event alone does not cancel a booking.

  ```sql
  INSERT OR IGNORE INTO coaching_blackouts(slot)
  VALUES (unixepoch('2027-01-01T06:00:00+05:30') * 1000);
  ```

- The existing scheduled job retries failed deliveries every 15 minutes. Check for unresolved paid bookings with this read-only query. If an hour was taken before a late payment arrived, contact the customer to arrange another time or a refund. Refunds are handled by the owner through Razorpay.

  ```sql
  SELECT order_id, state, datetime(slot/1000,'unixepoch','+330 minutes') AS start_ist
  FROM coaching_bookings WHERE state='review'
  OR (state IN ('confirmed','cancelled') AND (notified IS NULL OR notified<>state));
  ```

---

# Original checkout setup for a new installation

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

2. Apply the four migrations to the **new** database. The names shown should begin with 0001, 0002, 0003 and 0004. Use the second deploy command below to publish the updated staging **website** as well. Both workers are needed for this test.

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
- The tool uses the code and website from commit `dc33f1f` and refuses to open if those inputs differ. It stores your confirmations and date under `%LOCALAPPDATA%\LeanIsLaw`. It builds temporary release copies for Cloudflare. Git files, staging settings, saved orders and existing keys stay unchanged.
- Cloudflare may ask about replacing remote configuration. Check the target names are `leanislaw-payments-live` and `leanislaw`. Leave the window open. The service is deployed with sales paused, followed by the website. After verifying both, the tool asks for `OPEN BOTH`. This allows real customers to pay ₹99 for a PDF or ₹499 for a session. Press Enter to leave sales paused. Only the final deployment enables new orders.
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
