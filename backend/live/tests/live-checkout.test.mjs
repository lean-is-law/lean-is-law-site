import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {createLiveApp} from '../live-worker.mjs';
import {checkoutSignature} from '../../payment-core.mjs';

const site='https://leanislaw.therealaarkay.workers.dev';
const host='https://leanislaw-payments-live.therealaarkay.workers.dev';
const fixture={
  age:28,goal:'muscle',equipment:'gym',experience:'regular',days:4,minutes:45,
  activity:'mixed',diet:'vegetarian',prep:'20',budget:250,obstacle:'consistency',
  limitations:'none',allergyStatus:'none',allergies:'',avoid:''
};
function syntheticApprovedModel(answers){
  return {
    status:'draft',rulesVersion:'reviewed-1.0.0',
    profile:{...fixture,...answers},
    workout:{status:'example',schedule:[{day:'Monday',title:'TEST CONTENT',exercises:[]}]},
    food:{status:'example',days:[{day:'Monday',breakfast:'TEST',lunch:'TEST',dinner:'TEST'}]},
    habit:{actions:[]},details:{suitableForSale:true}
  };
}
class FakeDB{
  constructor(){this.orders=new Map();this.plans=new Map();this.events=new Map();this.blocked=new Map();this.limits=new Map();}
  prepare(sql){
    const db=this;
    return {bind(...a){return {
      async first(){
        if(sql.includes('FROM live_orders') && sql.includes('token_hash=?'))
          return [...db.orders.values()].find(o=>o.token_hash===a[0])||null;
        if(sql.includes('FROM live_orders')&&sql.includes('order_id=?'))
          return db.orders.get(a[0])||null;
        if(sql.includes('FROM live_plans'))
          return db.plans.has(a[0])?{plan_json:db.plans.get(a[0])}:null;
        if(sql.includes('FROM blocked_payments'))
          return db.blocked.has(a[0])?{payment_id:a[0]}:null;
        if(sql.includes('FROM razorpay_webhook_events'))
          return db.events.get(a[0])||null;
        throw Error('Unrecognized fake DB read '+sql);
      },
      async run(){
        if(sql.startsWith('INSERT OR IGNORE INTO checkout_limits')){
          if(!db.limits.has(a[0]))db.limits.set(a[0],{attempts:0,expires_at:a[1]});
          return {meta:{changes:1}};
        }
        if(sql.startsWith('UPDATE checkout_limits SET attempts')){
          const row=db.limits.get(a[0]);
          if(!row||row.attempts>=20)return {meta:{changes:0}};
          row.attempts++;return {meta:{changes:1}};
        }
        if(sql.startsWith('DELETE FROM checkout_limits')){
          for(const [key,v] of db.limits)if(v.expires_at<a[0])db.limits.delete(key);
          return {meta:{changes:1}};
        }
        if(sql.startsWith('INSERT INTO live_orders')){
          assert.equal(a[2],9900);assert.equal(a[3],'INR');
          db.orders.set(a[0],{order_id:a[0],receipt:a[1],amount_paise:a[2],
            currency:a[3],profile_digest:a[4],created_at:a[5],
            customer_email:a[6],email_attempted_at:null,email_sent_at:null,payment_id:null,
            paid_at:null,token_hash:null,revoked_at:null});
          return {meta:{changes:1}};
        }
        if(sql.startsWith('UPDATE live_orders SET email_attempted_at')){
          const o=db.orders.get(a[1]);
          if(!o||o.email_sent_at||
            (o.email_attempted_at!==null && o.email_attempted_at>=a[2]))
            return {meta:{changes:0}};
          o.email_attempted_at=a[0];return {meta:{changes:1}};
        }
        if(sql.startsWith('UPDATE live_orders SET email_sent_at')){
          const o=db.orders.get(a[1]);
          if(!o||o.email_sent_at)return {meta:{changes:0}};
          o.email_sent_at=a[0];return {meta:{changes:1}};
        }
        if(sql.startsWith('UPDATE live_orders SET payment_id')){
          const o=db.orders.get(a[3]);
          if(!o||o.revoked_at ||(o.payment_id&&o.payment_id!==a[4]))
            return {meta:{changes:0}};
          Object.assign(o,{payment_id:a[0],paid_at:a[1],token_hash:a[2]});
          return {meta:{changes:1}};
        }
        if(sql.startsWith('INSERT INTO live_plans')){
          const o=db.orders.get(a[2]);
          if(o&&o.paid_at&&!o.revoked_at&&o.token_hash===a[3]&&!db.plans.has(a[2])){
            db.plans.set(a[2],a[0]);return {meta:{changes:1}};
          }
          return {meta:{changes:0}};
        }
        if(sql.startsWith('INSERT OR IGNORE INTO razorpay_webhook_events')){
          if(!db.events.has(a[0]))db.events.set(a[0],{event_id:a[0],event_kind:a[1],received_at:a[2],processed_at:null});
          return {meta:{changes:1}};
        }
        if(sql.startsWith('INSERT OR IGNORE INTO blocked_payments')){
          if(!db.blocked.has(a[0]))db.blocked.set(a[0],{reason:a[1],created_at:a[2]});
          return {meta:{changes:1}};
        }
        if(sql.startsWith('UPDATE live_orders SET revoked_at')){
          const row=[...db.orders.values()].find(o=>o.payment_id===a[1]);
          if(row&&!row.revoked_at){row.revoked_at=a[0];return {meta:{changes:1}};}
          return {meta:{changes:0}};
        }
        if(sql.startsWith('UPDATE razorpay_webhook_events SET processed_at')){
          const row=db.events.get(a[1]);if(row&&!row.processed_at)row.processed_at=a[0];
          return {meta:{changes:1}};
        }
        throw Error('Unrecognized fake DB write '+sql);
      }
    }}};
  }
}

const env={
  EXPECTED_WORKER_HOSTNAME:'leanislaw-payments-live.therealaarkay.workers.dev',
  PUBLIC_ORIGIN:site,
  TURNSTILE_EXPECTED_HOSTNAME:'leanislaw.therealaarkay.workers.dev',
  TURNSTILE_EXPECTED_ACTION:'lean_checkout',
  TURNSTILE_SECRET:'real-secret-mocked-for-test',
  TURNSTILE_SITE_KEY:'0x4AAAAA_MOCKED_PUBLIC_SITE_KEY',
  ORDER_RATE_LIMIT_SALT:'mock-only-checkout-rate-limiter-secret-not-real',
  RAZORPAY_KEY_ID:'rzp_live_mocked_key',
  RAZORPAY_KEY_SECRET:'mock-only-razorpay-private-secret',
  RAZORPAY_WEBHOOK_SECRET:'mock-only-webhook-secret',
  EMAIL_WEBAPP_URL:'https://script.google.com/macros/s/mockwebapp123456789/exec',
  EMAIL_BRIDGE_SECRET:'mock-only-gmail-bridge-secret-never-use-in-production',
  EMAIL_DELIVERY_READY:'true',
  DB:new FakeDB(),APPROVED_RULES_VERSION:'reviewed-1.0.0',
  LIVE_PAYMENTS_ENABLED:'true',
  CONTENT_REVIEW_APPROVED:'true',
  POLICY_PAGES_PUBLISHED:'true',
  SECURITY_REVIEW_APPROVED:'true',
  FULFILMENT_READY:'true'
};
const state={captured:false,refundAmount:0,providerRequests:0,mailSentCount:0,turnstileAction:'lean_checkout'};
let sequence=0,createdOrder=null;
const paymentId='pay_mock432109876543';
async function fakeFetch(resource,options={}){
  state.providerRequests++;
  if(resource.startsWith('https://script.google.com/macros/s/')){
    assert.equal(options.method,'POST');
    const {message,signature}=JSON.parse(options.body);
    assert.equal(message.email,'buyer@example.com');
    assert.equal(message.filename,'lean-is-law-purchased-plan.pdf');
    assert.match(message.order_id,/^order_[A-Za-z0-9]{12,}$/);
    assert.match(signature,/^[a-f0-9]{64}$/);
    assert(Buffer.from(message.pdf_base64,'base64').toString('latin1').startsWith('%PDF-1.4'));
    const key=await webcrypto.subtle.importKey('raw',new TextEncoder().encode(env.EMAIL_BRIDGE_SECRET),
      {name:'HMAC',hash:'SHA-256'},false,['sign']);
    const expected=Buffer.from(await webcrypto.subtle.sign('HMAC',key,
      new TextEncoder().encode(JSON.stringify(message)))).toString('hex');
    assert.equal(signature,expected);
    state.mailSentCount++;
    return Response.json({ok:true,order_id:message.order_id});
  }
  if(resource.includes('turnstile/v0/siteverify')){
    return Response.json({success:true,
      hostname:'leanislaw.therealaarkay.workers.dev',action:state.turnstileAction});
  }
  if(resource.endsWith('/v1/orders')&&options.method==='POST'){
    const obj=JSON.parse(options.body);
    assert.equal(obj.amount,9900);
    assert.equal(obj.currency,'INR');
    createdOrder='order_mock'+String(++sequence).padStart(14,'0');
    return Response.json({id:createdOrder,receipt:obj.receipt,amount:9900,currency:'INR'});
  }
  if(resource.includes('/v1/payments/')){
    return Response.json({
      id:paymentId,order_id:createdOrder,amount:9900,currency:'INR',
      status:state.captured?'captured':'authorized',captured:state.captured,
      amount_refunded:state.refundAmount
    });
  }
  throw Error('Unexpected fake provider URL '+resource);
}
const app=createLiveApp({
  fetcher:fakeFetch,cryptoAPI:webcrypto,build:syntheticApprovedModel,clock:()=>123456
});
function req(method,path,body,origin=site,options={}){
  const h={...(origin?{Origin:origin}:{}),
    'cf-connecting-ip':'203.0.113.77',...options};
  if(body!==undefined)h['Content-Type']='application/json';
  return new Request(host+path,{method,headers:h,
    body:body===undefined?undefined:JSON.stringify(body)});
}
async function call(method,path,body,origin=site,envOverride=env,headers={}){
  const response=await app.fetch(req(method,path,body,origin,headers),envOverride);
  let data={};if(response.status!==204)data=await response.json();
  return {status:response.status,headers:response.headers,...data};
}
const body={answers:fixture,email:'buyer@example.com',turnstileToken:'legitimate-turnstile-token'};

const disabledEmail=await call('GET','/api/status',undefined,site,
  {...env,EMAIL_DELIVERY_READY:'false'});
assert.equal(disabledEmail.checkoutReady,false);
const status=await call('GET','/api/status');
assert.equal(status.status,200);assert.equal(status.checkoutReady,true);
assert.equal(status.amountPaise,9900);
assert.equal(status.headers.get('access-control-allow-origin'),site);
assert.equal((await call('GET','/api/status',undefined,site,
  {...env,LIVE_PAYMENTS_ENABLED:'false'})).checkoutReady,false);
let bad=await call('POST','/api/orders',body,site,
  {...env,RAZORPAY_KEY_ID:'rzp_test_fake'});
assert.equal(bad.status,503);
bad=await call('POST','/api/orders',body,site,
  {...env,CONTENT_REVIEW_APPROVED:'false'});
assert.equal(bad.status,503);
bad=await call('POST','/api/orders',body,site,
  {...env,POLICY_PAGES_PUBLISHED:'false'});
assert.equal(bad.status,503);
bad=await call('POST','/api/orders',body,site,
  {...env,FULFILMENT_READY:'false'});
assert.equal(bad.status,503);
bad=await call('POST','/api/orders',body,site,
  {...env,APPROVED_RULES_VERSION:'NO_APPROVED_MODEL_YET'});
assert.equal(bad.status,503);
bad=await call('POST','/api/orders',body,'https://attacker.example');
assert.equal(bad.status,403);
bad=await call('POST','/api/orders',body,null);
assert.equal(bad.status,403);
const wrongHost=await app.fetch(new Request(site+'/api/orders',{
  method:'POST',headers:{Origin:site,'Content-Type':'application/json'},
  body:JSON.stringify(body)
}),env);
assert.equal(wrongHost.status,503);
const cors=await call('OPTIONS','/api/orders');
assert.equal(cors.status,204);
assert.equal(cors.headers.get('access-control-allow-origin'),site);
assert(cors.headers.get('access-control-allow-headers').includes('Authorization'));
state.turnstileAction='wrong-action';
bad=await call('POST','/api/orders',body);
assert.equal(bad.status,403);
state.turnstileAction='lean_checkout';
bad=await call('POST','/api/orders',{answers:fixture,turnstileToken:body.turnstileToken},site,env,{});
assert.equal(bad.status,400);
assert.equal(bad.error,'invalid_customer_email');
bad=await call('POST','/api/orders',{...body,email:'invalid@@example.com'},site,env,{});
assert.equal(bad.status,400);
bad=await call('POST','/api/orders',{...body,email:'test@example.com\nBcc:someone@example.com'},site,env,{});
assert.equal(bad.status,400);
bad=await call('POST','/api/orders',body,site,env,{});
assert.equal(bad.status,201);
assert.equal(bad.amount,9900);
assert(bad.razorpay_key_id.startsWith('rzp_live_'));
const orderId=bad.order_id;
assert.equal(env.DB.orders.size,1);
assert.equal(env.DB.orders.get(orderId).customer_email,'buyer@example.com');
const model=syntheticApprovedModel(fixture);
const fakeSign='0'.repeat(64);
let payment=await call('POST','/api/orders/verify',{
  razorpay_order_id:orderId,razorpay_payment_id:paymentId,
  razorpay_signature:fakeSign
});
assert.equal(payment.status,403);
const signed=await checkoutSignature(orderId,paymentId,
  env.RAZORPAY_KEY_SECRET,webcrypto);
payment=await call('POST','/api/orders/verify',{
  razorpay_order_id:orderId,razorpay_payment_id:paymentId,
  razorpay_signature:signed
});
assert.equal(payment.status,409);
state.captured=true;
payment=await call('POST','/api/orders/verify',{
  razorpay_order_id:orderId,razorpay_payment_id:paymentId,
  razorpay_signature:signed
});
assert.equal(payment.status,200);
const access=payment.access_token;assert.match(access,/^[a-f0-9]{64}$/);
assert.notEqual(env.DB.orders.get(orderId).token_hash,access);
const auth={Authorization:'Bearer '+access};
const attempt=await call('POST','/api/plans/finalize',
  {answers:{...fixture,diet:'vegan'}},site,env,auth);
assert.equal(attempt.status,409);
assert.equal(env.DB.plans.size,0);
const first=await call('POST','/api/plans/finalize',
  {answers:fixture},site,env,auth);
assert.equal(first.status,200);assert.equal(env.DB.plans.size,1);
assert.equal(first.emailDelivery,'sent');
assert.equal(state.mailSentCount,1);
assert(env.DB.orders.get(orderId).email_sent_at);
const duplicate=await call('POST','/api/plans/finalize',
  {answers:{...fixture,diet:'vegan'}},site,env,auth);
assert.equal(duplicate.status,200);
assert.equal(duplicate.already_finalized,true);
assert.equal(duplicate.emailDelivery,'sent');
assert.equal(state.mailSentCount,1,'duplicate finalisation must not resend PDF');
assert.deepEqual(duplicate.plan,first.plan);
const read=await call('GET','/api/plans/me',undefined,site,env,auth);
assert.equal(read.status,200);assert.deepEqual(read.plan,first.plan);
assert(!JSON.stringify(read.plan).includes('height'));
assert(!JSON.stringify(read.plan).includes('weight'));
// Disabling new charges must NOT take access away from existing buyers.
const salesPaused={...env,LIVE_PAYMENTS_ENABLED:'false'};
assert.equal((await call('POST','/api/orders',body,site,salesPaused)).status,503);
assert.equal((await call('GET','/api/plans/me',undefined,site,salesPaused,auth)).status,200);
assert.equal((await call('POST','/api/plans/finalize',
  {answers:fixture},site,salesPaused,auth)).status,200);
// A confirmed refund blocks future retrieval, even when new sales are stopped.
state.refundAmount=9900;
const webhook={
  event:'refund.processed',payload:{refund:{entity:{payment_id:paymentId}}}
};
const raw=JSON.stringify(webhook);
async function webhookReq(rawBody,signature,eventId='evt_2026_12345678'){
  const r=await app.fetch(new Request(host+'/api/webhooks/razorpay',{
    method:'POST',headers:{
      'Content-Type':'application/json',
      'X-Razorpay-Signature':signature,
      'X-Razorpay-Event-Id':eventId
    },body:rawBody
  }),salesPaused);
  return {status:r.status,...(await r.json())};
}
async function signWebhook(raw,secret=env.RAZORPAY_WEBHOOK_SECRET){
  const key=await webcrypto.subtle.importKey('raw',new TextEncoder().encode(secret),
    {name:'HMAC',hash:'SHA-256'},false,['sign']);
  const bytes=await webcrypto.subtle.sign('HMAC',key,new TextEncoder().encode(raw));
  return Buffer.from(bytes).toString('hex');
}
bad=await webhookReq(raw,'0'.repeat(64));
assert.equal(bad.status,401);
assert.equal(env.DB.blocked.size,0);
const signature=await signWebhook(raw);
const success=await webhookReq(raw,signature);
assert.equal(success.status,200);assert.equal(success.processed,true);
assert.equal(env.DB.blocked.size,1);
assert.equal(env.DB.events.size,1);
assert(env.DB.orders.get(orderId).revoked_at);
const repeat=await webhookReq(raw,signature);
assert.equal(repeat.status,200);assert.equal(repeat.duplicate,true);
assert.equal(env.DB.events.size,1);
assert.equal((await call('GET','/api/plans/me',undefined,site,salesPaused,auth)).status,401);
assert.equal((await call('POST','/api/orders/verify',{
  razorpay_order_id:orderId,razorpay_payment_id:paymentId,
  razorpay_signature:signed
},site,salesPaused)).status,404);

const actualApp=createLiveApp({fetcher:fakeFetch,cryptoAPI:webcrypto,clock:()=>123456});
const realInput={age:'28',limitations:'none',goal:'muscle',height:'175',
  weight:'75',experience:'regular',days:'4',minutes:'45',equipment:'gym',
  equipmentOther:'',activity:'mixed',diet:'vegetarian',allergyStatus:'none',
  allergies:'',avoid:'',prep:'20',budget:'250',obstacle:'consistency'};
const realResponse=await actualApp.fetch(req('POST','/api/orders',
  {answers:realInput,email:'buyer@example.com',turnstileToken:'legitimate-turnstile-token'}),env);
assert.equal(realResponse.status,422,
  'Current experimental fitness engine must not be allowed to charge real money');
const limitEnv={...env,DB:new FakeDB()};
for(let i=0;i<20;i++){
  const accepted=await call('POST','/api/orders',body,site,limitEnv);
  assert.equal(accepted.status,201);
}
const throttled=await call('POST','/api/orders',body,site,limitEnv);
assert.equal(throttled.status,429);
assert.equal(throttled.error,'too_many_checkout_attempts');
assert.equal(limitEnv.DB.limits.size,1);

console.log('PASS: real-key-only gates, exact-origin CORS, real Turnstile action, fixed INR99, verified capture, one immutable plan, post-pause recovery, signed refund revocation and rate-limited checkout and no-sales with unreviewed content.');
