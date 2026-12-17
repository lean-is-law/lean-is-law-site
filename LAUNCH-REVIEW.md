# Lean is Law — policy and security review

15 December 2026 · ₹99 one-time PDF · India · Sales paused

This is an initial code and policy review. The owner still needs independent legal and security sign-off. Record decisions privately. Never put personal addresses, customer details, approval signatures or credentials into the public repository by default.

## Before sales

| Area | Finding and action |
| --- | --- |
| Business location | The contact page shows Sukapur, New Panvel, Maharashtra, India. Rule 4(2) calls for a principal geographic business address. Confirm what adequately identifies this business with an Indian adviser and Razorpay. A PIN alone cannot establish the location. Use only a genuine authorised business location. Do not assume a mailbox or rented address qualifies. |
| Complaints | Confirm Rhythm Kumar’s appointment as Grievance Officer, the listed phone and inbox, and capacity to operate the process below. The website prepares a reference without submitting a form. Test both email and phone intake before publishing the policy. |
| Service and eligibility | One payment buys one saved plan. Only supported ages 18–64 are eligible. The product offers meal ideas without calculated portions or calories. Confirm claims with both professionals, remove stale draft notices after review and inspect the final PDF again. The India-only offer needs confirmation against the Razorpay account settings. |
| Refunds | The policy now explains access after a refund, the buyer support route, and separate provider and bank times. Verify a partial then full refund against the same test order, including recovery before and after. Record how an incorrectly revoked order or a resolved dispute is handled manually. |
| Privacy | Only the unpaid plan snapshot is automatically cleared on the first scheduled run after seven days. Outages can delay cleanup. Order identifiers, the profile digest and email remain. Set a justified retention period and erasure process for those fields, paid plans, delivery records, support mail and backups with the adviser. Review health-related data, consent and age handling in the preview and paid flows. Confirm the privacy wording before publication. |
| Invoices and business details | Recheck the merchant name, tax status, price breakdown and proof of purchase. Confirm what document the buyer receives and which seller details it must show. |
| Upcoming changes | Review the 2026 amendment effective 1 January 2027. Check National Consumer Helpline convergence, providing a complaint copy, invoice name display, the yearly dark-pattern self-audit and prominent certificate. If introducing a sale price, review the prior-price rule first. Do not display a certificate before completing the audit. |

## Complaint handling

1. Accept email and phone complaints, including those without an order number. The contact page creates a random LL reference on the buyer’s device. Opening an email draft alone creates no support record.
2. On receipt, record the reference, time received, issue, status and owner in a private support log. If the customer omitted the reference, generate one from the contact page and check for duplication. Keep one number per case. A reference alone cannot establish ownership.
3. Acknowledge within 48 hours. Provide a copy of the recorded complaint through a verified channel. Never repeat secrets, bank data or unnecessary health information. For a phone complaint confirm how the person can receive the copy and updates.
4. Target resolution within seven calendar days. Escalate before one month from receipt. Communicate delays and record the outcome. Keep the original ticket in the email subject. Before any address change or PDF resend, independently verify the purchase and the requester.
5. Suggested acknowledgement — “We received your complaint on [date]. Your ticket is [reference]. We recorded the issue as [summary]. Please tell us if anything is missing. Reply in this thread for updates. We aim to resolve it by [date].”

## Security checks

The local suite passed 49 tests. It uses fictional customers and simulated providers. The read-only launch check separately inspected published settings. No payments, messages, deployments or database changes were made during the review.

- The server verifies payment signatures, the stored order, captured amount and currency. Repeated confirmation and delivery retries use the saved purchase. The readiness response now compares a fictional plan from the installed generator against the configured approval version.
- The test delivery path rechecks the designated inbox on every send, including delayed retries. Payment and verification requests reject redirects. Checkout and recovery pages block embedding by another site.
- Recovery masks the code by default and clears the result when the buyer leaves, edits the field or chooses to clear it. A late response cannot reopen a cleared plan. Downloaded files remain on the device. The recovery code is a bearer credential. Keep it out of email and support records.
- Verify the reviewed site headers on both test and production deployments. The current online versions lack the new framing restriction. The live API and site still need the new checkout configuration. Recheck using the read-only command in [LAUNCH.md](LAUNCH.md) after publication.
- Have the security reviewer confirm production admin access, least privilege, secret separation and rotation, recovery handling, support identity checks, logs, deletion, backup recovery, and protection of the Google account. Confirm the actual live webhook settings, test closed-tab delivery and check that payment and email delivery remain functional during sales pauses.
- The launch settings stay disabled pending review. Local tests cannot establish the settings of external accounts or replace an independent review.

## References

- [Department of Consumer Affairs — 2020 rules and amendments](https://consumeraffairs.gov.in/pages/consumer-protection-acts), especially rules 2, 4 and 7
- [2026 amendment](https://consumeraffairs.gov.in/public/upload/files/E%20Commerce%20Amendment%20Rules%202026_1789128659.pdf)
- [National Consumer Helpline — convergence](https://consumerhelpline.gov.in/public/convergencepartnersreq)
- [Razorpay — website guidance](https://razorpay.com/blog/payment-gateway-compliance/), [refunds](https://razorpay.com/docs/payments/refunds/normal/) and [disputes](https://razorpay.com/dispute-guide/)
- [Razorpay — checkout](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/) and [webhook validation](https://razorpay.com/docs/webhooks/validate-test/)
- [Cloudflare — static asset headers](https://developers.cloudflare.com/workers/static-assets/headers/) and [MDN — frame ancestors](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors)
