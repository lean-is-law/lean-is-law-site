# Lean Is Law V2 — development and release checklist

This branch implements the approved ten-step questionnaire, a deterministic versioned
workout/meal planner and a version-aware PDF writer. It is a **development candidate
only**, not an approved fitness/dietetic product. No live deployment, existing database,
payment credentials, Google Apps Script, pricing or recovery codes were changed.

## Preview and code

- Open `dist/start-v2.html` in a browser (or serve `dist/` locally). Try a fictional home,
  gym or hostel example. Edit any answer, confirm, and download a preview PDF. No order,
  account or real payment can be started from this page.
- `dist/plan-v2-schema.js`: shared frontend/server validation, conditional fields,
  dependency clearing and nine-group profile summary.
- `dist/app-v2.js`, `dist/plan-v2.css`: ten-step questionnaire, multi-select options,
  conditional details and review. Standard site branding is reused.
- `dist/plan-v2-catalog.js`: candidate exercise and ingredient catalog, including
  structured compatibility metadata. All programming and recipes need professional review.
- `dist/plan-v2.js`: seven-day workout/recovery calendar, goal coverage, warm-up and
  cool-down inside the total time, selected equipment, exercise alternatives, seven days
  of meal ideas, prep and exclusions, budget preferences and practical guidance.
- `dist/plan-pdf.js`: dispatches by exact rules version and keeps V1 writer unchanged.
  The same V2 writer supports preview, mock checkout, email and recovery.

## Review requirements

Trainer: check suitability-screen wording; prerequisites and movements; experience
levels including returning after a break; safe coaching/technique requirements; movement
and equipment tagging; time blocks and warm-up/cool-down; weekly recovery, existing
sport and physical workload; 15-minute and seven-day availability cases; alternatives
and progression notes. Availability is not a commitment to intense exercise every day.
Specialist equipment (e.g. a barbell, rack, cable or pull-up bar) may be listed but is
not automatically used unless supported by the reviewed exercise catalog. No prescribed
lifting weights; no guarantee of avoiding injury or soreness.

Dietitian: check medically required dietary restriction gate; ingredient metadata and
compound/ready-prepared ingredients; diet-specific meal combinations, substitutions,
variety, adequacy and realistic cooking/preparation conditions; food safety and local
affordability. The generator supplies meal ideas, not calorie deficits, fixed serving
limits, target body weights or allergy clearance. No claim that a purchased dish uses
the template ingredients. Ready-prepared options must be checked against actual
availability and ingredients. Numeric budgets are preferences, not costed shopping lists.

Reference guidance for the professional review (not certification):
- American Heart Association: https://www.heart.org/en/healthy-living/exercise-and-physical-activity/fitness-basics/warm-up-cool-down
- CSEP pre-participation screening: https://csep.ca/2021/01/20/pre-screening-for-physical-activity/
- WHO India healthy diet: https://www.who.int/india/health-topics/healthy-diet

Owner: review the optional measurements privacy-policy change (V2 recordings appear in
saved PDFs and therefore persist for recovery); verify supported profiles and product
claims; confirm real deployed Worker versions and customer flow vs the Git repository.
Any paid customer with an unsupported/pre-migration unsnapshotted profile needs a
support-resolution path, not a new charge. Review live privacy, terms, refund information
and payment/recovery permissions before a staged rollout.

**Privacy policy update pending owner review.** The existing policy page is intentionally
unchanged in this branch. Once V2 is approved, review the following proposed wording
for insertion in its information-collected section, preserving the original V1 wording:
"In the original plan, height and weight are processed during checkout and left out of
the saved plan. If the revised V2 service is enabled after review, height and weight
are optional; measurements you choose to provide appear in the saved PDF profile for
reference and remain part of that saved plan for re-download. V2 also processes your
selected movement, scheduling, equipment, daily activity, food and cooking preferences.
Please do not enter diagnoses or detailed medical histories."
Do not publish V2 until this policy update has been reviewed and applied.

## Gates and release (do not turn them on yet)

- The existing Worker chooses V1 by default. V2 is opt-in in the isolated **test** Worker
  using `V2_TEST_ENABLED=true`; use only fake payment test credentials and the separate
  test database and inbox. Never change production secrets or database bindings.
- V2 has a hard-coded `PROFESSIONALLY_REVIEWED=false` gate and its own rules version.
  Environment variables alone cannot publish the unreviewed V2 product. Once content has
  been professionally reviewed, follow the existing launch approval process, version
  the reviewed catalog, update the exact version checks and approval status in code, run
  a full security and integration review and then configure the reviewed production
  `APPROVED_RULES_VERSION`. Don't enable the flag without completing those steps.
- Deploy the backward-compatible PDF writer and recovery assets to the public Worker
  before any paid V2 orders are accepted. Roll out with the API status version gate,
  constrained to the verified staging host first.
- Existing V1 paid snapshots are not regenerated. V2 test snapshots and stored profile
  summary are immutable; the same plan can be emailed or downloaded again. Finalisation
  still checks the original normalized profile digest for unsaved orders. Existing
  pre-migration plans without a frozen snapshot must be checked separately before a
  real rules-version switch.
- Run end-to-end staging checkout, real test-mode payment (never a live charge),
  email delivery, duplicate finalisation, recovery, refund and support tests;
  check actual mobile browser rendering and accessibility. Keep rollback to V1 and
  the version-aware recovery writer available.
- No migrations are required for this candidate: model snapshots use the existing JSON
  columns. Do not alter existing database records.

## Local tests

```sh
node --test backend/tests/*.test.mjs backend/live/tests/*.test.mjs tests/*.test.js
```

Tests cover the existing V1 path, mocked payment and email/recovery, V2 option validation,
editing dependencies, mandatory confirmation, compatibility, unsupported-profile holds,
seven-day calendars, exact session time accounting, equipment and food filters, and
216 varied fictional profiles. The UI event harness exercises all ten steps and PDF
download logic; a real-browser phone viewport still needs verification (local Chromium
binary unavailable). Neither tests nor draft previews replace professional approval.
