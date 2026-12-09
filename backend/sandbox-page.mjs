// Official Cloudflare test values: never acceptable for real payments.
// This page and its checkout route are isolated to the staging Worker.
export const DUMMY_SITEKEY='1x00000000000000000000AA';
export const DUMMY_SECRET='1x0000000000000000000000000000000AA';
export const DUMMY_TOKEN='XXXX.DUMMY.TOKEN.XXXX';

export function sandboxPage(){
return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>Lean is Law | Razorpay Sandbox</title>
<style>
*{box-sizing:border-box}body{background:#151112;color:white;font:16px/1.6 Arial,sans-serif;margin:0}
main{max-width:830px;margin:auto;padding:35px 20px}h1{font-size:clamp(34px,6vw,54px);line-height:1.05}h2{font-size:23px}
p{color:#d1c5c7}.red{color:#fc506a}.card{border:1px solid #483137;border-radius:12px;background:#21181b;margin:24px 0;padding:23px}
.notice{border-left:5px solid #f4475e;background:#361d25;padding:14px 18px}
label{display:block;font-weight:bold;margin-bottom:9px}select{font:inherit;background:#151112;color:#fff;padding:14px;width:100%;border:1px solid #77616a;border-radius:6px}
button{cursor:pointer;border:0;border-radius:7px;padding:14px 17px;background:#e52f47;color:white;font-weight:bold;font-size:15px}
button:disabled{opacity:.5}button.alt{background:#443a3d}button:hover:not(:disabled){filter:brightness(1.15)}
#status{border:1px dashed #73535c;padding:12px;border-radius:6px;min-height:42px}
.row{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:18px}
small{color:#bfb0b6}a{color:#ffb4c2}
</style>
<script src="https://checkout.razorpay.com/v1/checkout.js" defer></script>
<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>
<script src="/plan-pdf.js?v=1" defer></script>
</head>
<body><main>
<strong>LEAN <span class="red">IS LAW.</span></strong>
<h1>Test ₹99 checkout.<br><span class="red">No real charge.</span></h1>
<p>This page uses only fictional fitness profiles and Razorpay Test Mode. It checks that each simulated payment creates exactly one saved plan.</p>
<div class="notice"><strong>DEVELOPMENT SANDBOX:</strong> Do not enter real card or bank information. Real payments and the main website remain disabled and unchanged. Exercise and meal content is not professionally reviewed.</div>
<div class="card">
<h2>1. Select a fictional profile</h2>
<label for="profile">Test customer</label>
<select id="profile"><option value="gym">Experienced / 6-day gym / mixed diet</option>
<option value="beginner">Beginner / 3-day dumbbells / vegetarian</option>
<option value="vegan">Regular / 4-day gym / vegan diet</option></select>
<p><small>Fixed server price: ₹99 (9,900 paise). These are simulated payments only.</small></p>
<div class="cf-turnstile" data-sitekey="1x00000000000000000000AA"></div>
<div class="row"><button id="buy">Run ₹99 TEST checkout</button><button class="alt" id="reset">Reset test</button></div>
<p id="status" role="status" aria-live="polite">Ready once the Cloudflare test challenge is loaded.</p>
</div>
<div class="card" id="saved" hidden>
<h2>2. Payment verified. One plan saved.</h2><p id="summary"></p>
<div class="row"><button id="pdf">Download stored test PDF</button><button id="again" class="alt">Re-check saved plan</button></div>
<p><strong>Private TEST recovery code</strong> — copy before closing this page.</p>
<input type="text" id="recovery-code" readonly autocomplete="off" spellcheck="false" style="background:#100b0d;color:white;border:1px solid #72535c;border-radius:7px;width:100%;padding:12px;font:13px monospace">
<button id="copy-code" class="alt" type="button">Copy recovery code</button>
<p><small>Keep the code private: it grants access to this single stored draft. You can use it after refreshing at <a href="/sandbox-recover">Recover saved test PDF</a>. No new payment is required.</small></p>
</div>
<p><small>Live sales additionally require professional review, refunds/webhooks, customer data safeguards, abuse controls and secure account recovery.</small></p>
</main>
<script>
(function(){
'use strict';
const node=id=>document.getElementById(id);
const samples={
gym:{age:'28',limitations:'none',goal:'muscle',height:'175',weight:'75',experience:'regular',days:'6',minutes:'45',equipment:'gym',equipmentOther:'',activity:'mixed',diet:'mixed',allergyStatus:'none',allergies:'',avoid:'',prep:'40',budget:'350',obstacle:'consistency'},
beginner:{age:'26',limitations:'none',goal:'muscle',height:'172',weight:'70',experience:'new',days:'3',minutes:'30',equipment:'dumbbells',equipmentOther:'',activity:'sitting',diet:'vegetarian',allergyStatus:'none',allergies:'',avoid:'',prep:'20',budget:'200',obstacle:'consistency'},
vegan:{age:'31',limitations:'none',goal:'fitness',height:'168',weight:'68',experience:'regular',days:'4',minutes:'45',equipment:'gym',equipmentOther:'',activity:'mixed',diet:'vegan',allergyStatus:'none',allergies:'',avoid:'',prep:'20',budget:'250',obstacle:'time'}
};
let busy=false,approved=null,token=null,stored=null;
const show=text=>node('status').textContent=text;
const lock=value=>{busy=value;node('buy').disabled=value;node('profile').disabled=value;};
async function api(path,body,access){
const r=await fetch(path,{method:body?'POST':'GET',
headers:{...(body?{'Content-Type':'application/json'}:{}),...(access?{Authorization:'Bearer '+access}:{})},
...(body?{body:JSON.stringify(body)}:{})});
const x=await r.json();
if(!r.ok)throw Error((x.error||('HTTP '+r.status))+(x.stage?' [step: '+x.stage+']':''));
return x;
}
function showPlan(plan){
stored=plan;node('saved').hidden=false;node('recovery-code').value=token||'';
node('summary').textContent='Stored result: '+plan.workout.schedule.length+' selected activity days, '+plan.food.days.length+' meal-example days. Your next download retrieves this exact saved plan.';
show('SUCCESS: test payment captured and one plan saved.');
}
async function paid(data){
try{
show('Checking test payment signature and captured status…');
const proof=await api('/api/orders/verify',{razorpay_order_id:data.razorpay_order_id,razorpay_payment_id:data.razorpay_payment_id,razorpay_signature:data.razorpay_signature});
token=proof.access_token;
show('Payment validated. Finalizing the one-time plan…');
const outcome=await api('/api/plans/finalize',{answers:approved},token);
showPlan(outcome.plan);
}catch(e){show('Payment verification incomplete: '+e.message+'. If payment is only authorized, automatic capture may need enabling.');}finally{lock(false);}
}
node('buy').addEventListener('click',async()=>{
if(busy)return;
if(!window.Razorpay){show('Razorpay script did not load; check your browser blockers.');return;}
const challenge=window.turnstile?.getResponse?.();
if(!challenge){show('Cloudflare test challenge is not ready yet.');return;}
approved={...samples[node('profile').value]};lock(true);
try{
show('Creating a Razorpay TEST order for ₹99…');
const order=await api('/api/orders',{answers:approved,turnstileToken:challenge});
if(!order.razorpay_key_id?.startsWith('rzp_test_'))throw Error('Non-test key rejected');
show('Test checkout opening. Complete the simulated payment.');
const rz=new Razorpay({key:order.razorpay_key_id,amount:order.amount,currency:order.currency,
order_id:order.order_id,name:'Lean is Law',description:'SANDBOX ONLY - no real money',
theme:{color:'#e52f47'},handler:paid,
modal:{ondismiss:()=>{lock(false);show('Checkout closed. No plan issued.');}}});
rz.on('payment.failed',e=>{lock(false);show('Test payment failed: '+(e.error?.description||'Retry'));});
rz.open();
}catch(e){lock(false);show('Could not start test: '+e.message);}
});
node('pdf').addEventListener('click',()=>{
try{if(!stored)throw Error('No saved plan');window.LeanPlanPDF.download(stored,'lean-is-law-saved-test-plan.pdf');
show('Saved plan PDF downloaded.');}catch(e){show('PDF unavailable: '+e.message);}
});
node('copy-code').addEventListener('click',async()=>{
  if(!token){show('No saved recovery code available.');return;}
  try{
    await navigator.clipboard.writeText(token);
    show('Private recovery code copied. Save it somewhere safe.');
  }catch{
    const field=node('recovery-code');field.focus();field.select();
    show('Recovery code selected. Copy it manually.');
  }
});
node('again').addEventListener('click',async()=>{
try{if(!token)throw Error('No entitlement token in this tab');
showPlan((await api('/api/plans/me',null,token)).plan);}catch(e){show('Saved plan not available: '+e.message);}
});
node('reset').addEventListener('click',()=>{lock(false);approved=null;token=null;stored=null;node('saved').hidden=true;try{window.turnstile?.reset?.();}catch{};show('Ready for another fictional test profile.');});
})();
</script></body></html>`;
}
