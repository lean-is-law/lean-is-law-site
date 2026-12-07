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
