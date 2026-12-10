import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const fromDist=n=>readFileSync(new URL('../../../dist/'+n,import.meta.url),'utf8');
const paths=['live-checkout-loader.js','live-payment-flow.js','app.js'];
for(const path of paths){
  const code=fromDist(path);
  new Script(code,{filename:path});
}
const gate=fromDist('live-checkout.html');
const loader=fromDist('live-checkout-loader.js');
const paid=fromDist('live-payment-flow.js');
const intake=fromDist('start.html');
const recovery=fromDist('live-recover.html');
assert(gate.includes('id="live-checkout-gate"'));
assert(gate.includes('id="live-checkout-workspace" hidden'));
assert(!gate.includes('<script src="app.js"'));
assert(gate.includes('live-checkout-loader.js'));
assert(loader.includes("if(status.checkoutReady!==true"));
assert(loader.includes("window.LEAN_LIVE_CHECKOUT=true"));
assert(loader.indexOf("window.LEAN_LIVE_CHECKOUT=true")<
  loader.indexOf("await load('app.js')"));
assert(loader.includes('NO APPROVED')===false);
assert(paid.includes("order.razorpay_key_id?.startsWith('rzp_live_')"));
assert(paid.includes("order.amount!==9900"));
assert(paid.includes("'/api/orders/verify'"));
assert(paid.includes("'/api/plans/finalize'"));
assert(paid.includes("'/api/plans/me'"));
assert(paid.includes("action:'lean_checkout'"));
assert(paid.includes('data-pay-consent'));
assert(paid.includes('data-pay-email'));
assert(paid.includes('data-pay-email-confirm'));
assert(paid.includes("data.emailDelivery==='sent'"));
assert(paid.includes('PDF has been sent'));
assert(paid.includes('The two email addresses do not match'));
assert(paid.includes("prefill:{email:current.email}"));
assert(paid.includes("email:current.email,turnstileToken:token"));
assert(paid.includes('maxlength="254"'));
assert(paid.includes('No newsletters or marketing emails'));
assert(paid.includes('/terms.html'));
assert(paid.includes('/privacy.html'));
assert(paid.includes('/refund-policy.html'));
assert(paid.includes("window.LeanPlanPDF.download(current.plan"));
assert(!intake.includes('live-payment-flow'));
assert(!intake.includes('live-checkout-loader'));
assert(!intake.includes('LEAN_LIVE_CHECKOUT'));
assert(recovery.includes('method="')===false);
assert(recovery.includes("Authorization:'Bearer '+token"));
assert(!recovery.includes('localStorage'));
assert(!recovery.includes('sessionStorage'));
assert(!recovery.includes('?token='));
const inline=recovery.match(/<script>([\s\S]+?)<\/script>/);
assert(inline);new Script(inline[1]);

const engine=require('../../../dist/personalization-v1.js');
const details=require('../../../dist/plan-details.js');
const pdf=require('../../../dist/plan-pdf.js');
const sample={age:'28',limitations:'none',goal:'muscle',height:'175',weight:'75',
  experience:'regular',days:'6',minutes:'45',equipment:'gym',equipmentOther:'',
  activity:'mixed',diet:'mixed',allergyStatus:'none',allergies:'',avoid:'',
  prep:'40',budget:'350',obstacle:'consistency'};
const draft=details.enrich(engine.build(sample));
assert.equal(draft.details.suitableForSale,false);
assert.equal(pdf.eligible(draft),true);
const original=Buffer.from(pdf.exportDocument(draft)).toString('latin1');
assert(original.includes('NOT FOR SALE - UNREVIEWED PREVIEW'));
const approved=structuredClone(draft);
approved.details.suitableForSale=true;
assert.equal(pdf.eligible(approved),true);
const paidPdf=Buffer.from(pdf.exportDocument(approved)).toString('latin1');
assert(paidPdf.startsWith('%PDF-1.4'));
assert(paidPdf.includes('LEAN IS LAW - PERSONALISED PURCHASE'));
assert(!paidPdf.includes('NOT FOR SALE - UNREVIEWED PREVIEW'));
assert(paidPdf.includes('PERSONALISED PLAN'));
const xref=Number(paidPdf.match(/startxref\n(\d+)\n/)?.[1]);
assert.equal(paidPdf.slice(xref,xref+4),'xref');
console.log('PASS: checkout blocks early data intake, checkout is real-key-only, consent and recovery present, public preview preserved, draft/approved PDFs valid.');
