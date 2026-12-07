# Lean is Law - how to turn on free visual content editing

You already have a working website at:
https://leanislaw.therealaarkay.workers.dev/

Our aim is to preserve the **same red and black design**, make selected content
editable without coding, and keep ownership in your accounts.

## What this pack changes

- Original website images, pages, questionnaire and plan engine are retained.
- `dist/content/site.json` holds the words, price and main picture shown on the
  home page. The initial values match the original design.
- Pages CMS is a free online form for editing those values, not a drag-and-drop
  page designer.
- Nothing in this package creates a paying customer or connects Razorpay.

## Step 1 - GitHub

1. Connect the GitHub app in ChatGPT if you would like help creating the
   repository directly, OR create your own free account at github.com.
2. Create a new repository called `lean-is-law-site` in YOUR GitHub account.
   Choose **Private** if your account and Cloudflare integration support it.
3. Put all the contents of this unzipped folder in the GitHub repo ROOT,
   including the special `.pages.yml` and `wrangler.jsonc` files, plus the
   full `dist` directory. Do NOT upload the ZIP as a single file.
   GitHub web upload can accept dragged files/folders, or you can use GitHub
   Desktop if the web upload does not preserve the folder structure.

## Step 2 - Connect your existing Cloudflare Worker to GitHub

1. Open dash.cloudflare.com > Workers & Pages > your `leanislaw` Worker.
2. Open **Settings > Builds > Connect**, then choose GitHub.
3. Approve access to the GitHub repository you made in Step 1.
4. Use the `main` branch and leave the root directory as the repository root.
5. Ensure the Cloudflare build deployment command is `npx wrangler deploy`
   (or use its automatic Wrangler configuration if Cloudflare finds it).
6. Confirm your Worker is really called `leanislaw`. If it is named differently,
   change the `name` value in `wrangler.jsonc` to match BEFORE deployment.
7. Perform one initial build/deploy. The existing workers.dev address should
   continue to serve the site. Check the homepage, questionnaire, sample plans,
   and the main image after the first deployment.

Cloudflare's official guide for CONNECTING AN EXISTING Worker to GitHub:
https://developers.cloudflare.com/workers/ci-cd/builds/#connect-an-existing-worker

## Step 3 - Connect Pages CMS

1. Open https://app.pagescms.org/ and sign in with GitHub.
2. Allow the Pages CMS GitHub App access to `lean-is-law-site`.
3. Open `lean-is-law-site` in Pages CMS.
4. Choose **Lean is Law - Homepage & settings**. All editable settings are
   named in plain English. You can also upload/select an image.
5. Change ONE simple text value, e.g. "Small text above homepage title".
6. Click Save. Pages CMS commits the edited JSON file into your repo.
7. Cloudflare automatically rebuilds/deploys the updated Worker. Refresh
   your public website and confirm that the change is showing.

Pages CMS's official guide:
https://pagescms.org/docs/quick-start/

## Step 4 - Everyday editing

- Open https://app.pagescms.org/, choose your repo and then
  **Lean is Law - Homepage & settings**.
- Change a heading, paragraph, FAQ, price, photo or accent colour, then Save.
- Don't use Pages CMS's CODE editor to change workout logic unless a developer
  has reviewed the impact.

## Important limits

- This is structured content editing, not Wix-style drag/drop.
- Changing `price_rupees` updates the public **displayed price only**. When
  checkout is built, its server must also verify and use a single canonical
  price. Never trust the price sent from a customer's browser.
- The 12-110 form remains. The younger/older safety/review logic stays in place.
- The current website remains a demo. Real payments and one-use enforcement
  need a secure server and database before launch.
- Hosted Pages CMS currently offers a free plan but can change terms; Cloudflare
  free tier has usage limits. Razorpay transaction fees still apply after payment
  integration.
- Keeping this repo private is preferable before publication. Don't put API
  keys or payment secrets in GitHub files or in Pages CMS fields.
- If the GitHub/Cloudflare/Pages CMS integrations are not yet connected, edits
  will not automatically appear at the existing URL. Don't delete your existing
  live Worker until the new deployment works.

## NEW - Design controls (no code needed)

1. Open https://app.pagescms.org/ and choose the `lean-is-law-site` project on branch `main`.
2. Open **Lean is Law - Homepage & settings**.
3. Scroll to **Design controls: photos, layout and sections** and expand it.
4. Choose a layout for the first section (photo right, photo left, wider photo or wider heading).
5. To replace the existing large gym picture, use **Large gym photo** higher up in the same form.
6. For extra pictures, use the three optional benefit-card photos or optional photo for the final dark banner. Leave them empty to keep the current appearance.
7. To hide a section, turn its **Show** switch off.
8. To move sections, drag the rows in **Homepage sections: drag these rows to reorder**, keeping each of the eight choices once.
9. Click **Save**. GitHub records the change, then Cloudflare deploys it. Refresh the public website after the deployment finishes.

**This is not a free-form Wix editor.** It offers safe choices for the homepage, and the questionnaire, plan engine, and future payment security remain separate. The homepage's original design remains the default.

If your editor does not show the new design controls after the update, reload Pages CMS and reopen the item. Never paste a Razorpay secret, password or customer medical information into CMS.

