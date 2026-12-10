import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const file=(path)=>readFileSync(new URL('../../../dist/'+path,import.meta.url),'utf8');
const support='therealaarkay@gmail.com';
const pages=['contact.html','pricing.html','privacy.html','terms.html','refund-policy.html'];

for(const path of pages){
  const html=file(path);
  assert(html.startsWith('<!doctype html>'),path+' must be a complete webpage');
  assert(html.includes('<main'),path+' needs a semantic main section');
  assert(html.includes('href="mailto:'+support+'"'),path+' missing support email');
  assert(html.includes('https://')===false || !html.includes('checkout.razorpay.com'),path+' must not start payments');
  for(const target of pages)assert(html.includes('href="'+target+'"'),
    path+' does not link to '+target);
}

for(const path of ['privacy.html','terms.html','refund-policy.html']){
  const html=file(path);
  assert(html.includes('Draft — not final customer terms'),
    path+' must prominently identify itself as an unfinished draft');
  assert(html.includes('content="noindex,nofollow"'),
    path+' must not be indexed as an approved customer policy');
  assert(html.includes('10 December 2026'),path+' needs its draft date');
}
const contact=file('contact.html');
assert(contact.includes('Email support'));
assert(contact.includes(support));
assert(contact.includes('No real customer payments')||
  contact.includes('not currently collecting real customer payments'));
const price=file('pricing.html');
assert(price.includes('₹99 once'));
assert(price.includes('not a recurring subscription'));
assert(price.includes('No physical item is shipped'));
const refunds=file('refund-policy.html');
assert(refunds.includes('No change-of-mind refunds after digital delivery'));
assert(refunds.includes('voluntary refunds for a change of mind'));
assert(refunds.includes('This policy does not exclude rights or remedies'));
assert(refunds.includes('Duplicate charges, non-delivery and defective service'));
assert(refunds.includes('Refund handling and timelines — to be finalised'));
assert(refunds.includes('partial refunds'));
assert(refunds.includes('no-change-of-mind') || refunds.includes('no change-of-mind'));
assert(file('terms.html').includes('voluntary change-of-mind refund'));
assert(file('terms.html').includes('legally required remedy'));
assert(file('pricing.html').includes('not be eligible for a change-of-mind refund'));
assert(file('pricing.html').includes('does not affect applicable consumer rights'));

for(const path of ['index.html','about-preview.html','sample-plan.html','start.html','live-checkout.html']){
  const html=file(path);
  for(const target of ['contact.html','privacy.html','terms.html','refund-policy.html']){
    assert(html.includes('href="'+target+'"'),path+' missing '+target+' footer');
  }
}
assert(file('index.html').includes('data-edit="footer_tagline"'),
  'Keep Pages CMS footer editing available');
assert(file('start.html').includes('src="app.js"'),
  'Original public questionnaire must remain functional');
assert(file('live-payment-flow.js').includes('href="/privacy.html"'));
assert(file('live-payment-flow.js').includes('href="/terms.html"'));
assert(file('live-payment-flow.js').includes('href="/refund-policy.html"'));
assert(file('live-recover.html').includes('mailto:'+support));
const config=JSON.parse(readFileSync(
  new URL('../wrangler.production.jsonc',import.meta.url),'utf8'));
for(const flag of ['LIVE_PAYMENTS_ENABLED','CONTENT_REVIEW_APPROVED',
  'POLICY_PAGES_PUBLISHED','SECURITY_REVIEW_APPROVED','FULFILMENT_READY']){
  assert.equal(config.vars[flag],'false','Unreviewed policy change must not enable '+flag);
}
assert.equal(config.vars.APPROVED_RULES_VERSION,'NO_APPROVED_MODEL_YET');
console.log('PASS: customer support, pricing, draft policies, footer and checkout links; real payments remain off.');
