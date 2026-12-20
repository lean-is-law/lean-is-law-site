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
const recovery=fromDist('live-recover.js');
assert(gate.includes('id="live-checkout-gate"'));
assert(gate.includes('id="live-checkout-workspace" hidden'));
assert(!gate.includes('<script src="app.js"'));
assert(gate.includes('live-checkout-loader.js'));
assert(loader.includes("if(status.checkoutReady!==true"));
assert(loader.includes("window.LEAN_LIVE_CHECKOUT=true"));
assert(loader.indexOf("window.LEAN_LIVE_CHECKOUT=true")<
  loader.indexOf("await load('app.js?v=coaching')"));
assert(loader.includes('NO APPROVED')===false);
assert(paid.includes("order.razorpay_key_id?.startsWith(cfg.mode==='test'?'rzp_test_':'rzp_live_')"));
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
assert(paid.includes('No marketing emails'));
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
assert(!/<script>/.test(fromDist('live-recover.html')));
new Script(recovery);

const engine=require('../../../dist/personalization-v1.js');
const details=require('../../../dist/plan-details.js');
const pdf=require('../../../dist/plan-pdf.js');
const sample={age:'28',limitations:'none',goal:'muscle',height:'175',weight:'75',
  experience:'regular',days:'6',minutes:'45',equipment:'gym',equipmentOther:'',
  activity:'mixed',diet:'mixed',allergyStatus:'none',allergies:'',avoid:'',
  prep:'40',budget:'350',obstacle:'consistency'};
const draft=details.enrich(engine.build(sample));
async function checkoutFailure(mode,error,fetch=async()=>Response.json({error},{status:503})){
  const status={},pay={addEventListener:(_,fn)=>{pay.click=fn;}};
  const address={value:'buyer@example.com'};
  const fields={'[data-pay-status]':status,'[data-pay-pay]':pay,'[data-pay-consent]':{checked:true},'[data-pay-ack]':{checked:true},
    '[data-pay-email]':address,'[data-pay-email-confirm]':address,'[data-pay-turnstile]':{}};
  const window={LEAN_LIVE_CONFIG:{mode,apiBase:'https://example.invalid'},LEAN_LIVE_CHECKOUT:true,
    LeanPlanDetails:{enrich:()=>({...draft,details:{suitableForSale:true}})},LeanPlanPersonalizer:engine,
    turnstile:{render:()=>1,getResponse:()=>'mock-only-token'},Razorpay:()=>assert.fail('Unexpected payment')};
  new Script(paid).runInNewContext({window,fetch});
  window.LeanPurchaseLive.start({querySelector:key=>fields[key]},sample);
  await pay.click();
  assert.equal(pay.disabled,false);
  return status.textContent;
}
assert.match(await checkoutFailure('test','razorpay_auth_failed'),/rejected the test login/);
assert.match(await checkoutFailure('test','order_save_failed'),/could not save/);
assert.match(await checkoutFailure('live','razorpay_auth_failed'),/^Checkout could not start/);
assert.match(await checkoutFailure('test','private fixture'),/^Checkout could not start/);
assert.match(await checkoutFailure('test',null,async()=>{throw Error('offline');}),/could not connect/);
assert.match(await checkoutFailure('test',null,async()=>new Response('private fixture')),/unreadable/);
assert.match(await checkoutFailure('test',null,async()=>Response.json({
  razorpay_key_id:'rzp_test_mock',amount:9900,currency:'INR',order_id:'order_fixture'
})),/could not open Razorpay/);
assert.equal(draft.details.suitableForSale,false);
assert.equal(pdf.eligible(draft),true);
const original=Buffer.from(pdf.exportDocument(draft)).toString('latin1');
assert(original.includes('NOT FOR SALE - PLAN PREVIEW'));
const approved=structuredClone(draft);
approved.details.suitableForSale=true;
assert.equal(pdf.eligible(approved),true);
const paidPdf=Buffer.from(pdf.exportDocument(approved)).toString('latin1');
assert(!paidPdf.includes('TEST - NOT FOR SALE'));
assert(paidPdf.startsWith('%PDF-1.4'));
assert(paidPdf.includes('LEAN IS LAW - PERSONALISED PURCHASE'));
assert(!paidPdf.includes('NOT FOR SALE'));
assert(paidPdf.includes('PERSONALISED PLAN'));
const xref=Number(paidPdf.match(/startxref\n(\d+)\n/)?.[1]);
assert.equal(paidPdf.slice(xref,xref+4),'xref');
console.log('PASS: checkout blocks early data intake, checkout is real-key-only, consent and recovery present, public preview preserved, draft/approved PDFs valid.');
