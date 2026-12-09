import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
import {webcrypto} from 'node:crypto';
import {createRequire} from 'node:module';
import {createApp} from '../worker.mjs';
import {DUMMY_TOKEN} from '../sandbox-page.mjs';
import {
  AMOUNT_PAISE,checkoutSignature,sha256Hex,randomAccessToken,
  capturedPaymentMatches,isReadyForPaidOrder
} from '../payment-core.mjs';
const require=createRequire(import.meta.url);
const personalizer=require('../../dist/personalization-v1.js');
const details=require('../../dist/plan-details.js');

const person={
  age:'27',limitations:'none',goal:'muscle',height:'172',weight:'70',
  experience:'regular',days:'4',minutes:'45',equipment:'gym',equipmentOther:'',
  activity:'mixed',diet:'vegetarian',allergyStatus:'none',allergies:'',avoid:'',
  prep:'20',budget:'200',obstacle:'consistency'
};
const build=answers=>{
  const model=details.enrich(personalizer.build(answers));
  return isReadyForPaidOrder(model)?model:null;
};
class FakeDB{
  orders=new Map();
  plans=new Map();
  prepare(sql){
    const db=this;
    return {bind(...a){
      return {
        async first(){
          if(sql.includes('FROM paid_orders WHERE token_hash=?'))
            return [...db.orders.values()].find(x=>x.token_hash===a[0])||null;
          if(sql.includes('FROM paid_orders WHERE order_id=?'))
            return db.orders.get(a[0])||null;
          if(sql.includes('FROM final_plans WHERE order_id=?'))
            return db.plans.has(a[0])?{model_json:db.plans.get(a[0])}:null;
          throw Error('Unknown SQL read: '+sql);
        },
        async run(){
          if(sql.startsWith('INSERT INTO paid_orders')){
            assert.equal(a[2],9900);
            assert(!db.orders.has(a[0]));
            db.orders.set(a[0],{
              order_id:a[0],receipt:a[1],amount_paise:a[2],currency:a[3],
              profile_digest:a[4],created_at:a[5],payment_id:null,
              paid_at:null,token_hash:null,revoked_at:null
            });
            return {meta:{changes:1}};
          }
          if(sql.startsWith('UPDATE paid_orders')){
            const row=db.orders.get(a[3]);
            if(!row||row.revoked_at||(row.payment_id && row.payment_id!==a[4]))
              return {meta:{changes:0}};
            Object.assign(row,{payment_id:a[0],paid_at:a[1],token_hash:a[2]});
            return {meta:{changes:1}};
          }
          if(sql.startsWith('INSERT INTO final_plans')){
            const row=db.orders.get(a[2]);
            if(row?.paid_at&&!row.revoked_at&&row.token_hash===a[3]&&!db.plans.has(a[2])){
              db.plans.set(a[2],a[0]);return {meta:{changes:1}};
            }
            return {meta:{changes:0}};
          }
          throw Error('Unknown SQL write: '+sql);
        }
      };
    }};
  }
}
const state={paymentCaptured:false,currency:'INR',amount:AMOUNT_PAISE};
let latestOrder='';
const paymentId='pay_test12345678901234';
const providerFetch=async (url,options={})=>{
  if(url.includes('turnstile/v0/siteverify'))
    return Response.json({success:true,hostname:'example.com'});
  if(url.endsWith('/orders')){
    const body=JSON.parse(options.body);
    assert.equal(body.amount,AMOUNT_PAISE);
    assert.equal(body.currency,'INR');
    latestOrder='order_test12345678901234';
    return Response.json({id:latestOrder,receipt:body.receipt,
      amount:body.amount,currency:body.currency});
  }
  if(url.includes('/payments/'))
    return Response.json({
      id:paymentId,order_id:latestOrder,status:state.paymentCaptured?'captured':'authorized',
      captured:state.paymentCaptured,amount:state.amount,currency:state.currency,amount_refunded:0
    });
  throw Error('Unexpected provider request '+url);
};
const env={
  DB:new FakeDB(),RAZORPAY_KEY_ID:'rzp_test_mock',
  RAZORPAY_KEY_SECRET:'mock-secret-not-real',
  TURNSTILE_SECRET:'mock-captcha-not-real',
  PAYMENTS_ENABLED:'false',CONTENT_REVIEW_APPROVED:'false',SANDBOX_CHECKOUT:'true',
  ASSETS:{fetch:async()=>new Response('Unchanged website')}
};
const app=createApp({fetcher:providerFetch,cryptoAPI:webcrypto,build,clock:()=>1000,sandboxHostname:'staging.example'});
function make(method,path,body,token=null){
  const headers={'origin':'https://staging.example'};
  if(body)headers['content-type']='application/json';
  if(token)headers.authorization='Bearer '+token;
  return new Request('https://staging.example'+path,{
    method,headers,body:body?JSON.stringify(body):undefined
  });
}
const send=async(method,path,body,token,environment=env)=>{
  const response=await app.fetch(make(method,path,body,token),environment);
  return {status:response.status,...(await response.json())};
};

const disabled=await send('POST','/api/orders',
  {answers:person,turnstileToken:DUMMY_TOKEN},
  null,{...env,SANDBOX_CHECKOUT:'false'});
assert.equal(disabled.status,503);
assert.equal(env.DB.orders.size,0);
const refusedLiveKey=await send('POST','/api/orders',
  {answers:person,turnstileToken:DUMMY_TOKEN},null,
  {...env,RAZORPAY_KEY_ID:'rzp_live_mock'});
assert.equal(refusedLiveKey.status,503);
const refusedLiveFlag=await send('POST','/api/orders',
  {answers:person,turnstileToken:DUMMY_TOKEN},null,
  {...env,PAYMENTS_ENABLED:'true'});
assert.equal(refusedLiveFlag.status,503);
const refusedProdReview=await send('POST','/api/orders',
  {answers:person,turnstileToken:DUMMY_TOKEN},null,
  {...env,CONTENT_REVIEW_APPROVED:'true'});
assert.equal(refusedProdReview.status,503);
const refusedWrongHostname=await app.fetch(
  new Request('https://not-staging.example/api/orders',{method:'POST',
    headers:{'content-type':'application/json'},body:JSON.stringify({answers:person,turnstileToken:DUMMY_TOKEN})}),env);
assert.equal(refusedWrongHostname.status,503);
assert.equal(env.DB.orders.size,0);
const sandbox=await app.fetch(new Request('https://staging.example/sandbox'),env);
assert.equal(sandbox.status,200);
assert((await sandbox.text()).includes('Run ₹99 TEST checkout'));
const sandboxSlash=await app.fetch(new Request('https://staging.example/sandbox/'),env);
assert.equal(sandboxSlash.status,200);
assert((await sandboxSlash.text()).includes('Run ₹99 TEST checkout'));
const intake=await app.fetch(new Request('https://staging.example/sandbox-intake'),env);
assert.equal(intake.status,200);
const intakeHTML=await intake.text();
assert(intakeHTML.includes('id=\"intake-form\"'));
assert(intakeHTML.includes('window.LEAN_STAGING_ONLY=true'));
assert(intakeHTML.includes('src=\"/app.js\"'));
assert(intakeHTML.includes('src=\"/staging-checkout.js?v=1\"'));
assert(!intakeHTML.includes('plan-output-v1.js'),
  'The staging form must not load the ungated full-plan renderer');
const intakeSlash=await app.fetch(new Request('https://staging.example/sandbox-intake/'),env);
assert.equal(intakeSlash.status,200);
const refusedIntake=await app.fetch(
  new Request('https://staging.example/sandbox-intake'),
  {...env,SANDBOX_CHECKOUT:'false'}
);
assert.equal(refusedIntake.status,503);
const refusedExternalIntake=await app.fetch(
  new Request('https://wrong-host.example/sandbox-intake'),env
);
assert.equal(refusedExternalIntake.status,503);
const liveStart=readFileSync(new URL('../../dist/start.html',import.meta.url),'utf8');
const appClient=readFileSync(new URL('../../dist/app.js',import.meta.url),'utf8');
const stagedClient=readFileSync(new URL('../../dist/staging-checkout.js',import.meta.url),'utf8');
assert(!liveStart.includes('staging-checkout.js'));
assert(!liveStart.includes('LEAN_STAGING_ONLY'));
assert(appClient.includes('window.LeanPurchaseTest.start(target,{...answers})'));
assert(stagedClient.includes("'/api/plans/finalize'"));
assert(stagedClient.includes("window.LeanPlanPDF.download(session.saved"));
new Script(stagedClient);

const recoverPage=await app.fetch(
  new Request('https://staging.example/sandbox-recover'),env
);
assert.equal(recoverPage.status,200);
const recoverHTML=await recoverPage.text();
assert(recoverHTML.includes('Recover your test PDF'));
assert(recoverHTML.includes('/api/plans/me'));
assert(recoverHTML.includes('/plan-pdf.js?v=1'));
assert(!recoverHTML.includes('localStorage'));
assert(!recoverHTML.includes('sessionStorage'));
assert.equal(recoverPage.headers.get('cache-control'),'private, no-store');
assert.equal(recoverPage.headers.get('x-frame-options'),'DENY');
const recoverSlash=await app.fetch(
  new Request('https://staging.example/sandbox-recover/'),env
);
assert.equal(recoverSlash.status,200);
const recoverNoFlags=await app.fetch(
  new Request('https://staging.example/sandbox-recover'),
  {...env,SANDBOX_CHECKOUT:'false'}
);
assert.equal(recoverNoFlags.status,503);
const recoverWrongHost=await app.fetch(
  new Request('https://not-staging.example/sandbox-recover'),env
);
assert.equal(recoverWrongHost.status,503);
const recoverySource=readFileSync(new URL('../recovery-page.mjs',import.meta.url),'utf8');
assert(recoverySource.includes("Authorization:'Bearer '+token"));
assert(recoverySource.includes("window.LeanPlanPDF.download(saved"));
const stagingCode=readFileSync(new URL('../../dist/staging-checkout.js',import.meta.url),'utf8');
assert(stagingCode.includes('data-stage-recovery-code'));
assert(stagingCode.includes("window.LeanPlanPDF.download(session.saved"));
assert(stagingCode.includes('/sandbox-recover'));
const sandboxSource=readFileSync(new URL('../sandbox-page.mjs',import.meta.url),'utf8');
assert(sandboxSource.includes('id="recovery-code"'));
assert(sandboxSource.includes('/sandbox-recover'));
const publicEntry=readFileSync(new URL('../../dist/start.html',import.meta.url),'utf8');
assert(!publicEntry.includes('staging-checkout.js'));
assert(!publicEntry.includes('sandbox-recover'));

const health=await send('GET','/api/health');
assert.equal(health.status,200);
assert.equal(health.service,'leanislaw-staging');
assert.equal(health.revision,'recovery-sandbox-v5');
assert.equal(health.realPaymentsEnabled,false);
assert.equal(health.testCheckoutReady,true);
const disabledHealth=await send('GET','/api/health',null,null,{...env,SANDBOX_CHECKOUT:'false'});
assert.equal(disabledHealth.status,200);
assert.equal(disabledHealth.testCheckoutReady,false);
const badToken=await send('POST','/api/orders',
  {answers:person,turnstileToken:'not-a-real-test-token'});
assert.equal(badToken.status,403);
const ineligible=await send('POST','/api/orders',
  {answers:{...person,age:'16',goal:'active'},turnstileToken:DUMMY_TOKEN});
assert.equal(ineligible.status,422);
assert.equal(env.DB.orders.size,0);
const order=await send('POST','/api/orders',
  {answers:person,turnstileToken:DUMMY_TOKEN,amount:1});
assert.equal(order.status,201);
assert.equal(order.amount,9900);
assert.equal(env.DB.orders.size,1);
assert.equal(env.DB.orders.get(order.order_id).profile_digest,
  await sha256Hex(JSON.stringify(build(person).profile),webcrypto));

const signature=await checkoutSignature(order.order_id,paymentId,env.RAZORPAY_KEY_SECRET,webcrypto);
let payment=await send('POST','/api/orders/verify',{
  razorpay_order_id:order.order_id,razorpay_payment_id:paymentId,razorpay_signature:'0'.repeat(64)
});
assert.equal(payment.status,403);
state.paymentCaptured=false;
payment=await send('POST','/api/orders/verify',{
  razorpay_order_id:order.order_id,razorpay_payment_id:paymentId,razorpay_signature:signature
});
assert.equal(payment.status,409);
state.paymentCaptured=true;
state.amount=100;
payment=await send('POST','/api/orders/verify',{
  razorpay_order_id:order.order_id,razorpay_payment_id:paymentId,razorpay_signature:signature
});
assert.equal(payment.status,409);
state.amount=AMOUNT_PAISE;
state.currency='USD';
payment=await send('POST','/api/orders/verify',{
  razorpay_order_id:order.order_id,razorpay_payment_id:paymentId,razorpay_signature:signature
});
assert.equal(payment.status,409);
state.currency='INR';
payment=await send('POST','/api/orders/verify',{
  razorpay_order_id:order.order_id,razorpay_payment_id:paymentId,razorpay_signature:signature
});
assert.equal(payment.status,200);
const token=payment.access_token;
assert.match(token,/^[a-f0-9]{64}$/);
assert.notEqual(env.DB.orders.get(order.order_id).token_hash,token);
assert.equal(await send('POST','/api/plans/finalize',{answers:person}).then(r=>r.status),401);
assert.equal(await send('POST','/api/plans/finalize',
  {answers:{...person,diet:'vegan'}},token).then(r=>r.status),409);
assert.equal(env.DB.plans.size,0);
const first=await send('POST','/api/plans/finalize',{answers:person},token);
assert.equal(first.status,200);
assert.equal(first.plan.workout.schedule.length,4);
assert.equal(env.DB.plans.size,1);
assert(!JSON.stringify(first.plan).includes('"legacy"'));
assert(!JSON.stringify(first.plan).includes('"height"'));
assert(!JSON.stringify(first.plan).includes('"weight"'));
const replay=await send('POST','/api/plans/finalize',
  {answers:{...person,diet:'vegan'}},token);
assert.equal(replay.status,200);
assert.equal(replay.already_finalized,true);
assert.deepEqual(replay.plan,first.plan);
assert.equal(env.DB.plans.size,1);
const retrieve=await send('GET','/api/plans/me',null,token);
assert.equal(retrieve.status,200);
assert.deepEqual(retrieve.plan,first.plan);
// Re-entering the original bearer code in a different tab/session fetches
// the SAME existing plan, not a second plan or a new charge.
const recoveredInNewSession=await send('GET','/api/plans/me',null,token);
assert.equal(recoveredInNewSession.status,200);
assert.deepEqual(recoveredInNewSession.plan,first.plan);
assert.equal(env.DB.plans.size,1);
const guessedToken=await send('GET','/api/plans/me',null,'a'.repeat(64));
assert.equal(guessedToken.status,401);
assert.equal(env.DB.plans.size,1);
assert.equal(await send('GET','/api/plans/me').then(r=>r.status),401);
assert.equal(capturedPaymentMatches({id:paymentId,order_id:order.order_id,
  amount:9900,currency:'INR',captured:true,status:'captured',amount_refunded:100},order.order_id),false);
// Critical regression: test the ACTUAL Worker plan-builder imports, not only
// the injected test build. Browser scripts use globals; bundled modules do not.
const actualEnv={...env,DB:new FakeDB()};
const actualApp=createApp({fetcher:providerFetch,cryptoAPI:webcrypto,
  clock:()=>1000,sandboxHostname:'staging.example'});
async function actualCall(method,path,body,auth) {
  const response=await actualApp.fetch(make(method,path,body,auth),actualEnv);
  const payload=await response.json();
  return {status:response.status,...payload};
}
const realOrder=await actualCall('POST','/api/orders',
  {answers:person,turnstileToken:DUMMY_TOKEN});
assert.equal(realOrder.status,201,
  'Bundled Worker must build a real plan without test dependency injection');
assert.equal(realOrder.amount,AMOUNT_PAISE);
assert.equal(actualEnv.DB.orders.size,1);
const realSignature=await checkoutSignature(realOrder.order_id,paymentId,
  actualEnv.RAZORPAY_KEY_SECRET,webcrypto);
const realVerified=await actualCall('POST','/api/orders/verify',{
  razorpay_order_id:realOrder.order_id,razorpay_payment_id:paymentId,
  razorpay_signature:realSignature
});
assert.equal(realVerified.status,200);
const realPlan=await actualCall('POST','/api/plans/finalize',
  {answers:person},realVerified.access_token);
assert.equal(realPlan.status,200);
assert.equal(realPlan.plan.workout.schedule.length,4);
assert.equal(actualEnv.DB.plans.size,1);
const realAgain=await actualCall('POST','/api/plans/finalize',
  {answers:{...person,diet:'vegan'}},realVerified.access_token);
assert.equal(realAgain.status,200);
assert.equal(realAgain.already_finalized,true);
assert.equal(actualEnv.DB.plans.size,1);

// A staging provider failure should expose only a safe phase identifier.
const failingApp=createApp({
  fetcher:async(url,options)=>{
    if(String(url).includes('/v1/orders'))return new Response('',{status:503});
    return providerFetch(url,options);
  },
  cryptoAPI:webcrypto,
  clock:()=>1000,
  sandboxHostname:'staging.example'
});
const failureResp=await failingApp.fetch(
  make('POST','/api/orders',{answers:person,turnstileToken:DUMMY_TOKEN}),
  {...env,DB:new FakeDB()}
);
const failureBody=await failureResp.json();
assert.equal(failureResp.status,503);
assert.equal(failureBody.error,'temporarily_unavailable');
assert.equal(failureBody.stage,'razorpay_order_create');
assert(!JSON.stringify(failureBody).includes('mock-secret-not-real'));

console.log('PASS: real Worker imports produce purchase order and one immutable saved plan.');

console.log('PASS: staging-only guard, no live key/flags, Turnstile token validation, server-set price, fake payment, wrong amount/currency, altered answers, duplicate finalization, authenticated re-download.');
