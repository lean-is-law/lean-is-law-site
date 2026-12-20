import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {readFileSync} from 'node:fs';

const file=path=>readFileSync(new URL('../../../dist/'+path,import.meta.url),'utf8');
const support='therealaarkay@gmail.com';
const pages=['contact.html','pricing.html','privacy.html','terms.html','refund-policy.html'];
for(const path of pages) {
  const html=file(path);
  assert(html.startsWith('<!doctype html>'),path+' needs complete HTML');
  assert(html.includes('<main'),path+' needs main');
  assert(html.includes('href="mailto:'+support+'"'),path+' missing support address');
  assert(html.includes('Rhythm Kumar'),path+' missing merchant legal identity');
  const revision=path==='contact.html'?17:20;
  assert(html.includes('Updated '+revision+' December 2026'),path+' missing revision date');
  assert(html.includes('content="index,follow"'),path+' should be public-facing');
  assert(!html.includes('Draft — not final customer terms'),path+' still called draft');
  assert(html.includes('href="/live-recover.html"'),path+' missing recovery link');
  assert(!html.includes('Real sales are not open.'),path+' hardcoded sales status');
  for(const link of pages)assert(html.includes('href="'+link+'"'),path+' missing link '+link);
}
for(const path of ['index.html','start.html','coaching.html','live-checkout.html','live-recover.html']) {
  const html=file(path);
  assert(!html.includes('Privacy (draft)'));
  assert(!html.includes('Terms (draft)'));
  assert(!html.includes('Refunds (draft)'));
}
for(const path of [...pages,'index.html','coaching.html','live-checkout.html','start.html','live-payment-flow.js','app-v2.js','live-checkout-loader.js','plan-output-v1.js','staging-checkout.js']){
  assert.doesNotMatch(file(path),/certifications?|founder.{0,3} qualifications|founder disclosure|lack of independent review|no independently qualified|no one reviews|awaiting review|reviewed exercise library|unreviewed free|needs professional review|holds no formal/i,path);
}
for(const path of ['terms.html','pricing.html','index.html']){
  const copy=file(path);
  assert(copy.includes('6.5 years of personal fitness experience'),path);
  assert(copy.includes('predefined rules')&&copy.includes('clinical nutrition therapy'),path);
}
assert(file('terms.html').includes('Version 2'));
assert(file('privacy.html').includes('version of the service acknowledgement'));
assert(file('coaching.html').includes('I understand what this one-hour educational session covers and its limits.'));
assert(file('live-payment-flow.js').includes('I understand how my PDF is generated'));
const contact=file('contact.html');
assert(contact.includes(support));
assert(contact.includes('tel:+918168532312'));
assert(contact.includes('48 hours'));
assert(contact.includes('seven calendar days'));
assert(contact.includes('Grievance Officer')&&contact.includes('ticket number'));
assert(contact.includes('id="business-address"'));
assert(contact.includes('Business address:</strong> Balaji Symphony, Sukapur, New Panvel, Maharashtra, India.<br>'));
assert(contact.includes('no customer walk-in service'));
for(const path of ['privacy.html','terms.html','refund-policy.html']){
  assert(file(path).includes('href="contact.html#business-address"'),path+' should link to the merchant address');
  assert(!file(path).includes('Balaji Symphony'),path+' should use the shared address');
}
assert(contact.includes('src="/complaint-reference.js"'));
const tools={hidden:true},email={},label={};
const fields={'complaint-tools':tools,'complaint-email':email,'complaint-id':label};
const document={getElementById:id=>fields[id]};
runInNewContext(file('complaint-reference.js'),{document});
assert.equal(tools.hidden,true);
runInNewContext(file('complaint-reference.js'),{document,crypto:{getRandomValues:a=>a.fill(171)}});
assert.equal(tools.hidden,false);
assert.equal(label.textContent,'LL-ABAB-ABAB-ABAB-ABAB');
assert.equal(email.href,'mailto:'+support+'?subject=Lean%20is%20Law%20complaint%20'+label.textContent);
const privacy=file('privacy.html');
assert(privacy.includes('draft plan is scheduled for deletion seven days after the order is created'));
const retention=privacy.split('6. Storage and retention')[1].split('</section>')[0];
assert(retention.includes('every 15 minutes')&&retention.includes('remain in the order record'));
assert(retention.includes('first successful cleanup')&&retention.includes('no automatic expiry'));
assert(!privacy.includes('up to seven days'));
assert(privacy.includes('withdraw consent in writing'));
assert(contact.includes('within one month of receipt')&&contact.includes('another way to provide your copy'));
const checkout=file('live-payment-flow.js');
for(const notice of ['No change-of-mind refunds','draft is scheduled for deletion','I consent','in India']){
  assert(checkout.includes(notice)&&checkout.indexOf(notice)<checkout.indexOf('>Pay ₹99 securely'));
}
assert(!checkout.includes('generated after verified payment'));
assert(file('live-checkout.html').includes('how we use your answers'));
const home=file('index.html');
assert(home.includes('data-checkout-availability'));
assert(home.includes('When you start a paid order, the website sends your answers and email to our server'));
const faq=JSON.parse(file('content/site.json')).faq_subscription_answer;
assert(faq.includes('A new plan requires another purchase.')&&home.includes(faq));
assert(privacy.includes('Google Apps Script'));
assert(privacy.includes('PDF attachment'));
assert(privacy.includes('uncertainty about restrictions or allergies'));
assert(privacy.includes('left out of the saved plan'));
assert(privacy.includes('deletion'));
assert(privacy.includes('no automatic expiry'));
const terms=file('terms.html');
assert(terms.includes('email the purchased PDF as an attachment'));
assert(terms.includes('no voluntary change-of-mind refunds'));
assert(terms.includes('Nothing in these terms excludes or limits liability'));
assert(terms.includes('18–64 years old'));
assert(terms.includes('close the tab before confirmation'));
assert(terms.includes('₹99'));
const price=file('pricing.html');
assert(price.includes('₹99'));
assert(price.includes('no additional checkout processing charge'));
assert(price.includes('email the same PDF attachment'));
assert(price.includes('does not calculate your calorie needs or portion sizes'));
assert(price.includes('https://razorpay.com/dispute-guide/'));
const refunds=file('refund-policy.html');
assert(refunds.includes('No voluntary change-of-mind refunds after delivery'));
assert(refunds.includes('duplicate charge')&&refunds.includes('missing or late delivery'));
assert(refunds.includes('A partial refund leaves your download access in place'));
assert(refunds.includes('full refund or a payment dispute stops'));
assert(refunds.includes('contact.html#complaints'));
assert(refunds.includes('3–5 working days')&&refunds.includes('5–7 working days'));
assert(refunds.includes('48 hours'));
assert(refunds.includes('7 calendar days'));
assert(refunds.includes('original payment method'));
assert(refunds.includes('applicable statutory deadlines'));
assert(file('index.html').includes('data-edit="footer_tagline"'));
assert(file('start.html').includes('url=/live-checkout.html'));
assert(file('live-payment-flow.js').includes('href="/privacy.html"'));
assert(file('live-payment-flow.js').includes('href="/terms.html"'));
assert(file('live-payment-flow.js').includes('href="/refund-policy.html"'));
assert(file('live-recover.html').includes('mailto:'+support));
const cfg=JSON.parse(readFileSync(new URL('../wrangler.production.jsonc',import.meta.url),'utf8'));
for(const flag of ['LIVE_PAYMENTS_ENABLED','CONTENT_REVIEW_APPROVED',
  'POLICY_PAGES_PUBLISHED','SECURITY_REVIEW_APPROVED','FULFILMENT_READY',
  'EMAIL_DELIVERY_READY']) {
  assert.equal(cfg.vars[flag],'false','Unreviewed product must keep '+flag+' false');
}
assert.equal(cfg.vars.APPROVED_RULES_VERSION,'NO_APPROVED_MODEL_YET');
console.log('PASS: completed customer pages and email delivery terms, protected launch flags, old start links redirect to checkout.');
