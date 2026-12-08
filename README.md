# Lean is Law: editable website

This is the complete static website from the Lean is Law upload, adapted so
[Pages CMS](https://pagescms.org/) can edit selected headings, text, prices,
FAQ answers, photos and the two accent colours **without changing the layout**.

The website is still a non-payment preview. The plan engine is unchanged.
There is no Razorpay checkout, backend purchase verification or paid-plan lock
connected yet. Do not accept customer health information in this preview.

**Editable information:** `dist/content/site.json`.
**Editor configuration:** `.pages.yml`.
**Website files:** `dist/`.
**GitHub-to-Cloudflare configuration:** `wrangler.jsonc`.

The editing flow is: Pages CMS Save -> GitHub commit -> Cloudflare Worker automatic
build and deploy -> changed website. A CMS Save does **not** update the old
manually uploaded site unless the GitHub deployment connection is configured.

The upload remains owned by your Cloudflare account. The GitHub repository
should be owned by you. No ChatGPT plan is needed for the finished hosted site.

See SETUP-FOR-BEGINNERS.md for step-by-step instructions.

## Personalisation test lab (work in progress)

The separate route `/engine-lab.html` tests a rule-driven plan generator on fictional adult profiles. It is not linked from the public homepage and must not be sold as a completed product.

Change goal, training days, minutes, experience, equipment, activity, diet, food prep time, example budget, or consistency obstacle; the test page immediately updates the corresponding output. The new engine lives in `dist/personalization-v1.js` and does not replace the existing questionnaire engine.

Checks are stored in `tests/personalization.test.js` (Node.js: `node tests/personalization.test.js`). Tests include answer-by-answer changes and review routing for injuries, allergies, minors and ages 65+.

**Important remaining work before a paid launch:** exercise form/suitability review, nutrition review and meal portions, handling other equipment and restrictions safely, height/weight's legitimate role, robust downloadable PDF, verified Razorpay payments, storage, single-use entitlements, and proper customer privacy. The experiment does not collect or store customer information. Browser Print can save the fictional preview as a PDF, but that is not the final purchase PDF system.

### Schedule-cap fix
The test lab now shows 1-6 selected days. For new or physically demanding profiles, additional selected days may be labelled light activity or recovery rather than extra intense resistance sessions. For a regular gym/dumbbell user focused on muscle or strength, a six-day Push/Pull/Legs A/B draft is available. No part of this replaces professional suitability review, or constitutes a guaranteed 6-day workout prescription.

## Questionnaire -> updated personalised plan preview (next milestone)

The real 10-step questionnaire on `/start.html` now uses the experimental
`personalization-v1.js` generator when you click **Build my personalised plan draft**.
The optional **Try a sample -> 6-day gym example** choice makes the six-day
schedule easy to test without entering made-up answers manually.

The screen displays the actual selected 1-6 day workout/recovery schedule,
seven daily meal-idea cards, and obstacle-specific practical actions. Where
allergies, food exclusions, activity limitations or an unsupported age are
flagged, it shows review limits and does not silently issue an unsafe plan.

The **Print / Save preview as PDF** button uses the browser's built-in print
dialog. Select **Save as PDF**. This is a proof-of-concept, not an automatic
paid-plan PDF download. The selected profile is not saved on the server.

Important: this is still a non-payment prototype. Medical and dietetic
content/suitability review, complete nutrition and progression rules, a
proper PDF download feature, secure Razorpay integration, private saved
orders, and one-use entitlements are still missing. Do not publish it as a
finished personalized health service.

Regression tests: `node tests/personalization.test.js` and
`node tests/questionnaire-output-v1.test.js`.

## Direct branded PDF prototype (draft only)

The real ten-step questionnaire now enriches the rule-based outline with:
- equipment-specific exercise setup and technique notes, plus easier variations;
- a four-week practice outline (not a prescribed exercise progression);
- shopping staples, cooking-time notes, food variety, safety and budget caveats;
- a one-click **Download draft PDF** button for the supported adult, no-known-allergies preview cases.

The PDF is created entirely in the browser by our own `dist/plan-pdf.js`.
It does **not** call ChatGPT, an AI API, a PDF API, a CDN or a server.
It uses embedded standard PDF Helvetica/Helvetica-Bold references and no paid
font resources. The generated PDF is selectable text, and output file name is
`lean-is-law-plan-preview.pdf`. The user can still print the page as before.

Technical files:
- `dist/plan-details.js` provides reviewed-later training and food notes.
- `dist/plan-pdf.js` builds the actual PDF locally.
- `dist/plan-output-v1.js` shows the expanded content and download control.
- `tests/pdf-preview.test.js` checks PDF integrity, 1-6 days and safety gates.
- `tests/questionnaire-output-v1.test.js` tests questionnaire integration.

**Deliberately not enabled for restricted profiles:** when any injury/activity
limitation is flagged, age is outside 18-64, allergies or food exclusions are
reported, or equipment needs individual review, automatic complete-plan PDF
downloads are disabled. The page explains what must be checked first.
No automatic plan is provided for the restricted full-profile cases.

This is not a validated professional health service. A qualified exercise
professional and registered dietitian must assess the exercise choices,
session workload, progression, dietary adequacy and suitability before sales.
The PDF does not invent daily calories, protein grams or portion sizes from
the current questionnaire. One-price-one-plan protection, paid Razorpay
verification, private order records and checkout are still not implemented.
The demo is not a commercial-ready deliverable.

Reference: WHO adult activity guidance
(https://www.who.int/europe/news-room/fact-sheets/item/physical-activity)
and ICMR-NIN dietary guidance
(https://www.nin.res.in/dietaryguidelines/). These are educational
references, not endorsements or professional reviews of our plan content.
