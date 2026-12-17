# Lean is Law — policy and security review

17 December 2026 · ₹99 one-time PDF · India · Sales paused

**Decision — ready for another staging check.** This review covers the source code, five customer policies, simulated purchases and public read-only checks. It does not certify legal compliance, test the system against attacks or verify the private settings of service providers. The owner reports that the trainer and dietitian checked the revised materials. Record their scope and approval privately. No release settings were changed.

## What the customer sees

| Area | Findings and action |
| --- | --- |
| Pricing and terms | One ₹99 payment buys one saved PDF. The price includes delivery. Buyers can download the same plan again. The plan offers meal ideas without calorie or portion targets. The new checkout explains these limits before payment. Recheck seller identity, receipt, tax status and payment options against the merchant account. |
| Eligibility | The service checks age 18–64 and holds unsupported profiles, including reported allergies and exercise restrictions. These are self-reported answers. The India declaration cannot establish location. Check the actual Razorpay settings for international payment methods. Use made-up details in previews. |
| Refunds | Keep the exclusion for a change of mind after correct delivery. Preserve remedies for duplicate charges, missing or late delivery, deficiencies and misdescription. See rules 2 and 7. A partial refund normally keeps access. Full refunds and disputes stop future access, without deleting downloaded copies. Verify partial and full refund events on one test order. Escalate an incorrect revocation or resolved dispute for manual review. |
| Contact | Rule 4(2) calls for the principal geographic address. The page currently gives only Sukapur, New Panvel, Maharashtra, India. Verify that the location actually identifies the business and supply the missing details if necessary. Use an authorised principal business location. A mailbox or PIN alone is not a verified substitute. No private address was added. Confirm the named grievance officer can operate the email and phone channels. |
| Consent | An unchecked box explains the purchase, data use and policy links. The server requires affirmative consent before opening an order. This flag alone does not document which notice was seen or establish a person's identity. Keep a dated copy of the notice and assess any applicable written consent and recordkeeping duties for health-related inputs under the 2011 rules. |
| Privacy | The order contains a draft before payment. Only an unpaid draft is removed at the first successful cleanup after seven days. The 15-minute schedule can be delayed. Order references, email and a profile fingerprint have no automatic expiry. Paid plans support repeat downloads. Copies may also exist in mailboxes and backups. The new notice explains these limits, withdrawal and correction. |

## Decisions before accepting payment

1. Resolve the public business location and verify support intake. Keep customer records, signatures and private contact documents out of source control.
2. Document how long each record is needed and who will delete it. Start with abandoned orders. Separate them from paid plans, accounting, fraud and dispute records. Include Gmail, support mail, backups and provider logs. Until a schedule is approved, review retained records manually. Never delete a pending charge or an open case on age alone.
3. For a privacy request, verify the requester through an established channel, locate records using the order reference, explain how deleting a plan affects recovery and record what was corrected, removed or retained and why. Check that restoring a backup cannot silently reinstate a deletion. Recheck the phased Indian data protection commencement dates as obligations take effect.
4. Prepare for **1 January 2027** under the 2026 amendment. Arrange [National Consumer Helpline convergence](https://consumerhelpline.gov.in/public/convergencepartnersreq), supply a complaint copy, verify invoice seller-name sizing and carry out the yearly dark-pattern self-audit before displaying its certificate prominently. If advertising a price cut, check the preceding 30-day low. No certificate was issued by this review.

## Complaint handling

1. Accept email and phone complaints, including those without an order number. The contact page creates a random LL reference on the buyer’s device. Opening an email draft alone creates no support record.
2. On receipt, record the reference, time received, issue, status and owner in a private support log. If the customer omitted the reference, generate one from the contact page and check for duplication. Keep one number per case. A reference alone cannot establish ownership.
3. Acknowledge within 48 hours. Provide a copy of the recorded complaint through a verified channel. Never repeat secrets, bank data or unnecessary health information. For a phone complaint confirm how the person can receive the copy and updates.
4. Target resolution within seven calendar days. Escalate before one month from receipt. Communicate delays and record the outcome. Keep the original ticket in the email subject. Before any address change or PDF resend, independently verify the purchase and the requester.
5. Suggested acknowledgement — “We received your complaint on [date]. Your ticket is [reference]. We recorded the issue as [summary]. Please tell us if anything is missing. Reply in this thread for updates. We aim to resolve it by [date].”

## Security checks and limits

**58 local tests passed** using fictional buyers, local storage and simulated providers. The existing deployments passed read-only checks of test and live status, ₹99 price, permitted website origins, browser security policies on both sites and staging health. Test checkout reported ready and live sales reported paused. Those checks establish the published baseline. The changes below still need [staging verification](LAUNCH.md).

- **Payment and delivery.** The service checks the payment signature, stored order, captured amount and currency. Tests covered repeated confirmations, missing responses, duplicate delivery attempts, revocation and interrupted checkout. The owner previously confirmed test email after closing the tab and recovery by code. Repeat both after updating the site and payment service.
- **Private code.** Anyone with the code can retrieve the purchase. The updated confirmation keeps the code out of the field until requested, hides it on a tab switch and clears the checkout when leaving or returning to answers. Copying still puts the secret on the device clipboard. Do not put codes in email, URLs, screenshots or support notes.
- **Email.** Only the configured inbox can receive test deliveries. The revised bridge posts the signed attachment to the configured Google script once per attempt. It accepts a direct acknowledgement or fetches the one-time Google result without the PDF. Unexpected redirects stop the attempt. Confirm the new path on staging and check for duplicate messages.
- **Accounts and operations.** Check two-step verification and recovery access for GitHub, Cloudflare, Google and Razorpay. Restrict admin and script access, separate test and live credentials, and check that logs exclude codes, secrets and personal payloads. Verify a backup restores in isolation. Test support identity checks before changing a delivery email. A ticket number alone cannot authorise a resend.
- **Incident response.** If a private plan or credential is exposed, restrict affected access, pause new orders if necessary, preserve minimal evidence securely, rotate affected keys, check deliveries and assess applicable notification duties promptly. Follow [the launch guide](LAUNCH.md) for pausing and recovery. Account permissions, logs, incident handling and production delivery were outside the local tests.

## References

- [2011 privacy and security rules](https://upload.indiacode.nic.in/showfile?actid=AC_CEN_45_76_00001_200021_1517807324077&filename=GSR313E_10511%281%29_0.pdf&type=rule) and [phased DPDP commencement](https://www.meity.gov.in/static/uploads/2025/11/c56ceae6c383460ca69577428d36828b.pdf)
- [Google Apps Script response redirects](https://developers.google.com/apps-script/guides/content#redirects), [Cloudflare requests](https://developers.cloudflare.com/workers/runtime-apis/request/) and [OWASP session handling](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)

- [Department of Consumer Affairs — 2020 rules and amendments](https://consumeraffairs.gov.in/pages/consumer-protection-acts), especially rules 2, 4 and 7
- [2026 amendment](https://consumeraffairs.gov.in/public/upload/files/E%20Commerce%20Amendment%20Rules%202026_1789128659.pdf)
- [National Consumer Helpline — convergence](https://consumerhelpline.gov.in/public/convergencepartnersreq)
- [Razorpay — website guidance](https://razorpay.com/blog/payment-gateway-compliance/), [refunds](https://razorpay.com/docs/payments/refunds/normal/) and [disputes](https://razorpay.com/dispute-guide/)
- [Razorpay — checkout](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/) and [webhook validation](https://razorpay.com/docs/webhooks/validate-test/)
- [Cloudflare — static asset headers](https://developers.cloudflare.com/workers/static-assets/headers/) and [MDN — frame ancestors](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors)
