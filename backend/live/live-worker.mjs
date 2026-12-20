/*
 * PRE-LAUNCH PRODUCTION WORKER. Separate from current live leanislaw and
 * leanislaw-staging Workers. Do not deploy until public policy, content,
 * security, recovery, refund and chargeback reviews are complete.
 *
 * Test mode uses a dedicated hostname, database binding and test key pair.
 */
import Personalizer from '../../dist/personalization-v1.js';
import Details from '../../dist/plan-details.js';
import V2 from '../../dist/plan-v2.js';
import {validCustomerEmail,mailGates,mailReady,deliverPurchasedPdf} from './email-delivery.mjs';
import {
  PDF_ACK,AMOUNT_PAISE,CURRENCY,PRODUCT_CODE,apiId,safeSignature,
  checkoutSignature,constantTimeHexMatch,sha256Hex,
  verifyCheckoutSignature,capturedPaymentMatches,createCheckoutReceipt
} from '../payment-core.mjs';

import {coachingRequest,confirm,cancel,maintainCoaching} from './coaching.mjs';
const hasCoaching=env=>['true','paused'].includes(env.COACHING_ENABLED);
function sessionContext(env,fetcher,cryptoAPI,clock){
  return {env,fetcher,cryptoAPI,clock,provider:(...args)=>razorpay(env,fetcher,...args)};
}
const headers={
  'Cache-Control':'private, no-store',
  'X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'no-referrer'
};
function respond(body,status=200,origin=null){
  const h={...headers,'Content-Type':'application/json; charset=utf-8'};
  if(origin){h['Access-Control-Allow-Origin']=origin;h['Vary']='Origin';}
  return new Response(JSON.stringify(body),{status,headers:h});
}
function error(status,code,origin){return respond({ok:false,error:code},status,origin);}
const isHTTPSOrigin=origin=>{
  try{const u=new URL(origin);return u.protocol==='https:' && u.origin===origin;}
  catch{return false;}
};
const domain='.therealaarkay.workers.dev';
const isTest=env=>env.PAYMENT_MODE==='test';
const mode=env=>env.PAYMENT_MODE??'live';
const publicOrigin=env=>'https://leanislaw'+(isTest(env)?'-staging':'')+domain;
function deploymentMatches(env){
  return ['live','test'].includes(mode(env))&&
    env.EXPECTED_WORKER_HOSTNAME==='leanislaw-payments-'+mode(env)+domain&&env.PUBLIC_ORIGIN===publicOrigin(env);
}
function deploymentEnv(env){
  // The test deployment has a different binding name. Never fall back to the live DB.
  return isTest(env)?{...env,DB:env.PAYTEST_DB}:env;
}
const keyMatches=e=>typeof e.RAZORPAY_KEY_ID==='string'&&e.RAZORPAY_KEY_ID.startsWith(isTest(e)?'rzp_test_':'rzp_live_');
const dummySecret=value=>/^[123]x0{31}AA$/.test(value);
const dummySite=value=>/^[123]x0{20}(AA|AB|BB|FF)$/.test(value);
function gates(e){
  const result={
    DB:Boolean(e.DB),PAYMENT_MODE:deploymentMatches(e),RAZORPAY_KEY_ID:keyMatches(e),
    RAZORPAY_KEY_SECRET:Boolean(e.RAZORPAY_KEY_SECRET),RAZORPAY_WEBHOOK_SECRET:Boolean(e.RAZORPAY_WEBHOOK_SECRET),
    TURNSTILE_SECRET:Boolean(e.TURNSTILE_SECRET)&&(isTest(e)||!dummySecret(e.TURNSTILE_SECRET)),
    TURNSTILE_SITE_KEY:Boolean(e.TURNSTILE_SITE_KEY)&&!e.TURNSTILE_SITE_KEY.startsWith('CREATE_')&&
      (isTest(e)||!dummySite(e.TURNSTILE_SITE_KEY)),
    TURNSTILE_EXPECTED_ACTION:e.TURNSTILE_EXPECTED_ACTION==='lean_checkout',
    TURNSTILE_EXPECTED_HOSTNAME:e.PUBLIC_ORIGIN==='https://'+e.TURNSTILE_EXPECTED_HOSTNAME,
    ORDER_RATE_LIMIT_SALT:typeof e.ORDER_RATE_LIMIT_SALT==='string'&&e.ORDER_RATE_LIMIT_SALT.length>=24,
    ...(isTest(e)?{TEST_RECIPIENT_EMAIL:validCustomerEmail(e.TEST_RECIPIENT_EMAIL)}:{}),
    ...mailGates(e)
  };
  if(!isTest(e)){
    result.APPROVED_RULES_VERSION=Boolean(e.APPROVED_RULES_VERSION)&&e.APPROVED_RULES_VERSION!=='NO_APPROVED_MODEL_YET';
    for(const flag of ['LIVE_PAYMENTS_ENABLED','CONTENT_REVIEW_APPROVED','POLICY_PAGES_PUBLISHED',
      'SECURITY_REVIEW_APPROVED','FULFILMENT_READY'])result[flag]=e[flag]==='true';
  }
  return result;
}
function releaseReady(e){return Object.values(gates(e)).every(Boolean);}
async function orderStorageReady(db){
  try{
    // Check the columns used by checkout and delivery without reading any buyer data.
    await db.prepare('SELECT o.order_id,o.receipt,o.amount_paise,o.currency,o.profile_digest,o.created_at,'+
      'o.payment_id,o.paid_at,o.token_hash,o.revoked_at,o.pending_plan_json,o.email_generation,'+
      'o.payment_checked_at,o.customer_email,o.email_attempted_at,o.email_sent_at,'+
      'p.order_id,p.plan_json,p.created_at,b.payment_id,b.reason,b.created_at,'+
      'w.event_id,w.event_kind,w.received_at,w.processed_at,c.bucket_key,c.attempts,c.expires_at '+
      'FROM live_orders o,live_plans p,blocked_payments b,razorpay_webhook_events w,checkout_limits c LIMIT 0').all();
    return true;
  }catch{return false;}
}
function webhookReady(e){
  return deploymentMatches(e)&&e.DB&&keyMatches(e)&&e.RAZORPAY_KEY_SECRET&&e.RAZORPAY_WEBHOOK_SECRET;
}
const activeV2=env=>isTest(env)?env.V2_TEST_ENABLED==='true':env.APPROVED_RULES_VERSION===V2.version;
function validApprovedModel(model,env){
  if(model?.rulesVersion===V2.version)return activeV2(env)&&V2.eligible(model)&&(isTest(env)||(V2.PROFESSIONALLY_REVIEWED&&model.details?.suitableForSale===true&&env.APPROVED_RULES_VERSION===V2.version));
  if(activeV2(env))return false;
  const p=model?.profile;
  return Boolean(p &&
    model.status==='draft' &&
    model.workout?.status==='example' &&
    model.food?.status==='example' &&
    (isTest(env)?typeof model.details?.suitableForSale==='boolean':
      model.details?.suitableForSale===true && model.rulesVersion===env.APPROVED_RULES_VERSION) &&
    p.age>=18&&p.age<65&&p.limitations==='none'&&
    p.allergyStatus==='none'&&!p.allergies&&!p.avoid&&
    p.equipment!=='other');
}
function approvedModel(answers){
  if(!answers || Array.isArray(answers) || typeof answers!=='object')return null;
  if(answers.version===V2.version)return V2.build(answers);
  if(answers.version!=null)return null;
  return Details.enrich(Personalizer.build(answers));
}
function savedModel(model,env,orderId){
  if(!validApprovedModel(model,env))throw Error('Unapproved model');
  const {profile:p}=model;
  if(model.rulesVersion===V2.version)return {
    status:'draft',...(isTest(env)?{testOrder:orderId}:{}),rulesVersion:model.rulesVersion,
    profile:{age:p.age,limitations:p.limitations,allergyStatus:p.allergyStatus},
    profileSummary:model.profileSummary,workout:model.workout,food:model.food,habit:model.habit,details:model.details,reviewReasons:[]
  };
  return {
    status:'draft',
    ...(isTest(env)?{testOrder:orderId}:{}),
    rulesVersion:model.rulesVersion,
    profile:{
      age:p.age,goal:p.goal,equipment:p.equipment,experience:p.experience,
      days:p.days,minutes:p.minutes,activity:p.activity,diet:p.diet,
      prep:p.prep,budget:p.budget,obstacle:p.obstacle,
      limitations:'none',allergyStatus:'none',allergies:'',avoid:''
    },
    workout:model.workout,food:model.food,habit:model.habit,details:model.details
  };
}
async function jsonBody(request,limit=16000){
  if(!(request.headers.get('content-type')||'').toLowerCase().startsWith('application/json'))
    return null;
  const len=Number(request.headers.get('content-length')||0);
  if(len>limit)return null;
  const s=await request.text();
  if(s.length>limit)return null;
  try{
    const b=JSON.parse(s);
    return b && !Array.isArray(b) && typeof b==='object'?b:null;
  }catch{return null;}
}
function getBearer(request){
  return /^Bearer ([a-f0-9]{64})$/i.exec(request.headers.get('authorization')||'')?.[1]?.toLowerCase()||null;
}
async function turnstileValid(request,env,fetcher,token){
  if(typeof token!=='string'||token.length<12||token.length>2048)return false;
  const form=new FormData();
  form.set('secret',env.TURNSTILE_SECRET);
  form.set('response',token);
  const ip=request.headers.get('cf-connecting-ip');
  if(ip)form.set('remoteip',ip);
  // Workers at our compatibility date reject redirect:'error' before sending.
  // In manual mode no redirect is followed, and the ok check rejects all 3xx.
  const response=await fetcher('https://challenges.cloudflare.com/turnstile/v0/siteverify',{
    method:'POST',body:form,redirect:'manual'
  });
  if(!response.ok)return false;
  const result=await response.json();
  if(isTest(env)&&dummySecret(env.TURNSTILE_SECRET)&&dummySite(env.TURNSTILE_SITE_KEY))
    return result?.success===true&&result.hostname==='example.com'&&!result.action;
  return result?.success===true &&
    result.hostname===env.TURNSTILE_EXPECTED_HOSTNAME &&
    result.action===env.TURNSTILE_EXPECTED_ACTION;
}
async function orderAllowed(request,env,cryptoAPI,clock,scope='checkout'){
  const ip=request.headers.get('cf-connecting-ip')||'';
  // A real Cloudflare request must carry a valid client IP.
  if(!/^[0-9a-fA-F:.]{3,70}$/.test(ip))return false;
  const bucket=Math.floor(clock()/3600000);
  const hash=await sha256Hex(env.ORDER_RATE_LIMIT_SALT+'|'+scope+'|'+ip+'|'+bucket,cryptoAPI);
  await env.DB.prepare(
    'INSERT OR IGNORE INTO checkout_limits(bucket_key,attempts,expires_at) VALUES(?,0,?)'
  ).bind(hash,(bucket+2)*3600000).run();
  const increment=await env.DB.prepare(
    'UPDATE checkout_limits SET attempts=attempts+1 WHERE bucket_key=? AND attempts<20'
  ).bind(hash).run();
  return increment.meta?.changes===1;
}
class RazorpayError extends Error {
  constructor(status){
    super('Provider not ready');
    this.status=status;
  }
}
function orderFailure(stage,err){
  // Never include provider response bodies, submitted answers or database errors.
  if(stage!=='razorpay_unavailable'||!(err instanceof RazorpayError))return stage;
  switch(err.status){
    case 401:return 'razorpay_auth_failed';
    case 403:return 'razorpay_access_denied';
    case 400:case 422:return 'razorpay_order_rejected';
    case 429:return 'razorpay_busy';
    default:return 'razorpay_unavailable';
  }
}
async function razorpay(env,fetcher,method,resource,payload){
  const response=await fetcher('https://api.razorpay.com/v1/'+resource,{
    method,redirect:'manual',
    headers:{
      Authorization:'Basic '+btoa(env.RAZORPAY_KEY_ID+':'+env.RAZORPAY_KEY_SECRET),
      'Content-Type':'application/json',
      Accept:'application/json'
    },
    body:payload?JSON.stringify(payload):undefined
  });
  if(!response.ok)throw new RazorpayError(response.status);
  return response.json();
}
async function tokenOrder(request,env,cryptoAPI){
  const bearer=getBearer(request);
  if(!bearer)return null;
  const digest=await sha256Hex(bearer,cryptoAPI);
  const order=await env.DB.prepare(
    'SELECT order_id,profile_digest,payment_id,pending_plan_json,paid_at,revoked_at FROM live_orders '+
    'WHERE token_hash=? LIMIT 1'
  ).bind(digest).first();
  return order?.paid_at&&!order.revoked_at ? {order,hash:digest}:null;
}
async function readPlan(env,id){
  const row=await env.DB.prepare('SELECT plan_json FROM live_plans WHERE order_id=? LIMIT 1')
    .bind(id).first();
  return row?JSON.parse(row.plan_json):null;
}
async function emailSavedOrder(env,fetcher,cryptoAPI,clock,orderId,plan){
  if(!mailReady(env))return 'not_configured';
  const row=await env.DB.prepare(
    'SELECT customer_email,email_generation,email_sent_at,email_attempted_at FROM live_orders WHERE order_id=? LIMIT 1'
  ).bind(orderId).first();
  if(!row||!row.customer_email)return 'pending';
  if(row.email_sent_at)return 'sent';
  const now=clock();
  // Allow retries after two minutes. Concurrent calls cannot both start a send.
  const claimed=await env.DB.prepare(
    'UPDATE live_orders SET email_attempted_at=? WHERE order_id=? AND revoked_at IS NULL AND email_generation=? AND email_sent_at IS NULL '+
    'AND (email_attempted_at IS NULL OR email_attempted_at<?)'
  ).bind(now,orderId,row.email_generation,now-120000).run();
  if(claimed.meta?.changes!==1)return 'pending';
  try{
    await deliverPurchasedPdf({env,fetcher,cryptoAPI,orderId,email:row.customer_email,generation:row.email_generation,plan});
    await env.DB.prepare(
      'UPDATE live_orders SET email_sent_at=? WHERE order_id=? AND email_generation=? AND email_sent_at IS NULL'
    ).bind(clock(),orderId,row.email_generation).run();
    return 'sent';
  }catch{
    // Do not fail the customer's already-captured purchase or leak provider info.
    // The saved plan remains downloadable; retry after the backoff interval.
    return 'pending';
  }
}
function eligibleCapture(payment,orderId,env){
  if(capturedPaymentMatches(payment,orderId))return true;
  return env.REVOKE_ON_PARTIAL_REFUND!=='true' && Number.isSafeInteger(payment?.amount_refunded) &&
    payment.amount_refunded>0 && payment.amount_refunded<AMOUNT_PAISE &&
    (payment.refund_status==='partial'||!payment.refund_status) &&
    capturedPaymentMatches({...payment,amount_refunded:0,refund_status:null},orderId);
}
// Check the block list in the write so a racing refund wins.
function markPaid(env,orderId,paymentId,now,tokenHash=null){
  return env.DB.prepare(
    'UPDATE live_orders SET payment_id=?,paid_at=COALESCE(paid_at,?),token_hash=COALESCE(?,token_hash) '+
    'WHERE order_id=? AND (payment_id IS NULL OR payment_id=?) AND revoked_at IS NULL '+
    'AND (? IS NULL OR token_hash IS NULL OR token_hash=?) '+
    'AND amount_paise=? AND currency=? AND NOT EXISTS (SELECT 1 FROM blocked_payments WHERE payment_id=?)'
  ).bind(paymentId,now,tokenHash,orderId,paymentId,tokenHash,tokenHash,AMOUNT_PAISE,CURRENCY,paymentId);
}
function planWrites(env,orderId,paymentId,now){
  const save=env.DB.prepare(
    'INSERT INTO live_plans(order_id,plan_json,created_at) SELECT order_id,pending_plan_json,? '+
    'FROM live_orders WHERE order_id=? AND payment_id=? AND pending_plan_json IS NOT NULL '+
    'AND paid_at IS NOT NULL AND revoked_at IS NULL '+
    'AND NOT EXISTS (SELECT 1 FROM blocked_payments WHERE payment_id=?) ON CONFLICT(order_id) DO NOTHING'
  ).bind(now,orderId,paymentId,paymentId);
  // Both statements run in one batch. Release the checkout copy only when
  // the immutable plan for this paid order contains the identical snapshot.
  const release=env.DB.prepare(
    'UPDATE live_orders SET pending_plan_json=NULL WHERE order_id=? AND payment_id=? '+
    'AND paid_at IS NOT NULL AND revoked_at IS NULL AND pending_plan_json IS NOT NULL '+
    'AND EXISTS (SELECT 1 FROM live_plans p WHERE p.order_id=live_orders.order_id '+
    'AND p.plan_json=live_orders.pending_plan_json)'
  ).bind(orderId,paymentId);
  return [save,release];
}
async function fulfil(env,fetcher,cryptoAPI,clock,orderId,paymentId){
  const payment=await razorpay(env,fetcher,'GET','payments/'+encodeURIComponent(paymentId));
  if(payment.id!==paymentId||!eligibleCapture(payment,orderId,env))return false;
  const now=clock();
  const [paid]=await env.DB.batch([markPaid(env,orderId,paymentId,now),...planWrites(env,orderId,paymentId,now)]);
  if(!paid.meta.changes)return false;
  const plan=await readPlan(env,orderId);
  if(!plan)return false;
  await emailSavedOrder(env,fetcher,cryptoAPI,clock,orderId,plan);
  return true;
}
async function adminResend(request,env,fetcher,cryptoAPI,clock){
  if(!env.DB||!mailReady(env)||!env.ORDER_RATE_LIMIT_SALT||!env.ADMIN_TOKEN||env.ADMIN_TOKEN.length<32)
    return error(503,'support_unavailable');
  if(!await orderAllowed(request,env,cryptoAPI,clock,'support'))return error(429,'too_many_attempts');
  const bearer=/^Bearer ([^\s]{1,512})$/.exec(request.headers.get('authorization')||'')?.[1]||'';
  const supplied=await sha256Hex(bearer,cryptoAPI);
  if(!constantTimeHexMatch(await sha256Hex(env.ADMIN_TOKEN,cryptoAPI),supplied))return error(401,'unauthorized');
  const body=await jsonBody(request,1500);
  if(!apiId(body?.order_id,'order'))return error(400,'invalid_order_id');
  const address=body.email===undefined?null:String(body.email).trim().toLowerCase();
  if(address!==null&&!validCustomerEmail(address))return error(400,'invalid_customer_email');
  if(isTest(env)&&address!==null&&address!==env.TEST_RECIPIENT_EMAIL?.toLowerCase())return error(400,'use_configured_test_inbox');
  const orderId=body.order_id;
  const plan=await readPlan(env,orderId);
  if(!plan)return error(404,'saved_purchase_required');
  // A failed or interrupted resend keeps its generation for idempotent retries.
  // A corrected address needs a new bridge deduplication key.
  const updated=await env.DB.prepare('UPDATE live_orders SET email_generation=email_generation+'+
    'CASE WHEN email_sent_at IS NOT NULL OR ( ? IS NOT NULL AND customer_email<>?) THEN 1 ELSE 0 END, '+
    'customer_email=COALESCE(?,customer_email),email_sent_at=NULL,email_attempted_at=NULL '+
    'WHERE order_id=? AND paid_at IS NOT NULL AND revoked_at IS NULL '+
    'AND (email_sent_at IS NOT NULL OR email_attempted_at IS NULL OR email_attempted_at<?)')
    .bind(address,address,address,orderId,clock()-120000).run();
  if(!updated.meta.changes)return error(409,'order_revoked_or_delivery_in_progress');
  console.info(orderId);
  const delivery=await emailSavedOrder(env,fetcher,cryptoAPI,clock,orderId,plan);
  return respond({ok:true,emailDelivery:delivery},delivery==='sent'?200:202);
}
async function verifyWebhook(raw,signature,secret,cryptoAPI){
  if(!safeSignature(signature))return false;
  const key=await cryptoAPI.subtle.importKey('raw',new TextEncoder().encode(secret),
    {name:'HMAC',hash:'SHA-256'},false,['sign']);
  const expected=new Uint8Array(await cryptoAPI.subtle.sign('HMAC',key,raw));
  const hex=Array.from(expected,x=>x.toString(16).padStart(2,'0')).join('');
  return constantTimeHexMatch(hex,signature);
}
function eventPaymentId(kind,payload){
  let id=null;
  if(kind==='refund.processed')id=payload?.payload?.refund?.entity?.payment_id;
  if(['order.paid','payment.captured','payment.refunded'].includes(kind))id=payload?.payload?.payment?.entity?.id;
  // A dispute may arrive after the seller's checkout has already completed.
  if(kind==='payment.dispute.created')id=payload?.payload?.dispute?.entity?.payment_id;
  return apiId(id,'payment')?id:null;
}
async function webhook(request,env,fetcher,cryptoAPI,clock){
  if(!webhookReady(env))return error(503,'webhook_unavailable');
  const signature=request.headers.get('x-razorpay-signature')||'';
  const eventId=request.headers.get('x-razorpay-event-id')||'';
  if(!/^[a-zA-Z0-9_-]{8,128}$/.test(eventId)||!safeSignature(signature))
    return error(401,'invalid_signature');
  const length=Number(request.headers.get('content-length')||0);
  if(length>150000)return error(413,'payload_too_large');
  const raw=await request.arrayBuffer();
  if(raw.byteLength===0||raw.byteLength>150000)return error(413,'payload_too_large');
  if(!await verifyWebhook(raw,signature,env.RAZORPAY_WEBHOOK_SECRET,cryptoAPI))
    return error(401,'invalid_signature');
  let event;
  try{event=JSON.parse(new TextDecoder().decode(raw));}
  catch{return error(400,'bad_event');}
  const kind=event?.event;
  if(typeof kind!=='string'||kind.length>80)return error(400,'bad_event');
  const capture=kind==='order.paid'||kind==='payment.captured';
  const recognized=['order.paid','payment.captured','refund.processed','payment.refunded','payment.dispute.created'];
  if(!recognized.includes(kind))return respond({ok:true,ignored:true});
  const paymentId=eventPaymentId(kind,event);
  if(!paymentId)return error(400,'missing_payment_id');
  const done=await env.DB.prepare(
    'SELECT processed_at FROM razorpay_webhook_events WHERE event_id=? LIMIT 1'
  ).bind(eventId).first();
  if(done?.processed_at)return respond({ok:true,duplicate:true});
  await env.DB.prepare(
    'INSERT OR IGNORE INTO razorpay_webhook_events(event_id,event_kind,received_at) VALUES(?,?,?)'
  ).bind(eventId,kind,clock()).run();
  if(capture){
    const orderId=kind==='order.paid'?event.payload?.order?.entity?.id:event.payload?.payment?.entity?.order_id;
    if(!apiId(orderId,'order'))return error(400,'missing_order_id');
    const known=await env.DB.prepare('SELECT order_id,revoked_at FROM live_orders WHERE order_id=?').bind(orderId).first();
    if(!known&&hasCoaching(env)){
      const result=await confirm(sessionContext(env,fetcher,cryptoAPI,clock),orderId,paymentId);
      if(result?.state==='pending')return error(409,'payment_not_fulfilled');
    }
    // Razorpay accounts may also have orders created by other products.
    if(known&&!known.revoked_at&&!await fulfil(env,fetcher,cryptoAPI,clock,orderId,paymentId))
      return error(409,'payment_not_fulfilled');
  }else{
    let revoke=true;
    if(kind!=='payment.dispute.created'){
      const payment=await razorpay(env,fetcher,'GET','payments/'+encodeURIComponent(paymentId));
      if(payment.id!==paymentId||!Number.isSafeInteger(payment.amount)||payment.amount<=0||
         !Number.isSafeInteger(payment.amount_refunded)||payment.amount_refunded<=0)
        return error(409,'refund_not_confirmed');
      revoke=payment.amount_refunded>=payment.amount||env.REVOKE_ON_PARTIAL_REFUND==='true';
    }
    if(revoke){
      const reason=kind==='payment.dispute.created'?'dispute':'refund';
      await env.DB.batch([
        env.DB.prepare('INSERT OR IGNORE INTO blocked_payments(payment_id,reason,created_at) VALUES(?,?,?)')
          .bind(paymentId,reason,clock()),
        env.DB.prepare('UPDATE live_orders SET revoked_at=? WHERE payment_id=? AND revoked_at IS NULL')
          .bind(clock(),paymentId)
      ]);
      if(hasCoaching(env))await cancel(sessionContext(env,fetcher,cryptoAPI,clock),paymentId);
    }
  }
  await env.DB.prepare(
    'UPDATE razorpay_webhook_events SET processed_at=? WHERE event_id=? AND processed_at IS NULL'
  ).bind(clock(),eventId).run();
  return respond({ok:true,processed:true});
}

export function createLiveApp({fetcher=fetch,cryptoAPI=globalThis.crypto,
  build=approvedModel,clock=()=>Date.now()}={}){
  return {async fetch(request,env){
    env=deploymentEnv(env);
    const url=new URL(request.url);
    // This service must never run in place of the existing public or test Workers.
    if(!deploymentMatches(env)||url.hostname!==env.EXPECTED_WORKER_HOSTNAME ||
      url.protocol!=='https:')return error(503,'wrong_worker_host');
    const path=url.pathname.replace(/\/+$/,'')||'/';
    const allowedOrigin=isHTTPSOrigin(env.PUBLIC_ORIGIN)?env.PUBLIC_ORIGIN:null;
    const incomingOrigin=request.headers.get('origin');
    const sameOrigin=incomingOrigin===allowedOrigin;
    const routeIsWebhook=path==='/api/webhooks/razorpay' && request.method==='POST';
    if(path==='/api/admin/resend-email' && request.method==='POST'){
      try{return await adminResend(request,env,fetcher,cryptoAPI,clock);}
      catch{return error(503,'support_unavailable');}
    }
    if(routeIsWebhook){
      try{return await webhook(request,env,fetcher,cryptoAPI,clock);}
      catch{return error(503,'webhook_unavailable');}
    }
    if(path==='/api/status'&&request.method==='GET'){
      const checks=gates(env);
      // Confirm the deployed generator agrees with the release settings before
      // inviting buyers into checkout. A fictional profile stays in memory.
      if(!isTest(env)&&checks.APPROVED_RULES_VERSION){
        try{
          const sample=build(activeV2(env)?{...V2.sample('home'),confirmed:true}:{age:30,limitations:'none',height:170,weight:70,goal:'muscle',
            experience:'some',days:3,minutes:30,equipment:'dumbbells',equipmentOther:'',
            activity:'mixed',diet:'vegetarian',allergyStatus:'none',allergies:'',avoid:'',
            prep:'20',budget:250,obstacle:'consistency'});
          checks.APPROVED_RULES_VERSION=validApprovedModel(sample,env);
        }catch{checks.APPROVED_RULES_VERSION=false;}
      }
      checks.DB_SCHEMA=await orderStorageReady(env.DB);
      const missingGates=Object.keys(checks).filter(name=>!checks[name]);
      return respond({ok:true,mode:mode(env),checkoutReady:missingGates.length===0,gates:checks,missingGates,
        activeProduct:PRODUCT_CODE,activeRulesVersion:activeV2(env)?V2.version:(isTest(env)?null:env.APPROVED_RULES_VERSION),amountPaise:AMOUNT_PAISE,currency:CURRENCY,
        turnstileSiteKey:missingGates.length===0?env.TURNSTILE_SITE_KEY:null},200,sameOrigin?allowedOrigin:null);
    }
    if(!path.startsWith('/api/'))
      return env.ASSETS?env.ASSETS.fetch(request):error(404,'not_found');
    if(request.method==='OPTIONS'){
      if(!sameOrigin)return error(403,'origin_not_allowed');
      return new Response(null,{status:204,headers:{
        ...headers,'Access-Control-Allow-Origin':allowedOrigin,
        'Access-Control-Allow-Methods':'GET,POST,OPTIONS',
        'Access-Control-Allow-Headers':'Authorization,Content-Type',
        'Access-Control-Max-Age':'300',
        Vary:'Origin'
      }});
    }
    // Refuse browser mutations without the exact approved website Origin.
    if(!sameOrigin)return error(403,'origin_not_allowed');
    if(path.startsWith('/api/coaching/')){
      const no=(status,reason)=>error(status,reason,allowedOrigin);
      if(!hasCoaching(env)||!webhookReady(env))return no(503,'coaching_paused');
      try{
        return await coachingRequest(sessionContext(env,fetcher,cryptoAPI,clock),path,request,{
          no,ok:(body,status)=>respond(body,status,allowedOrigin),ready:releaseReady(env),
          body:()=>jsonBody(request,4000),allow:()=>orderAllowed(request,env,cryptoAPI,clock,'coaching'),
          challenge:t=>turnstileValid(request,env,fetcher,t)
        });
      }catch{return no(503,'booking_unavailable');}
    }
    // Checkout can be paused without taking away paid buyers' plan access.
    // Existing verified purchases may still be finalized while the content
    // remains approved and the fulfillment system remains operational.
    const isOrderVerify=path==='/api/orders/verify' && request.method==='POST';
    const isPlanRead=path==='/api/plans/me' && request.method==='GET';
    const isPlanFinalize=path==='/api/plans/finalize' && request.method==='POST';
    const readyForThisRoute=isPlanRead ? Boolean(env.DB) :
      isOrderVerify ? webhookReady(env) :
      isPlanFinalize ? Boolean(env.DB&&(isTest(env)||(env.FULFILMENT_READY==='true' &&
        env.CONTENT_REVIEW_APPROVED==='true'))) :
      releaseReady(env);
    if(!readyForThisRoute)return error(503,'checkout_not_enabled',allowedOrigin);
    const ok=(x,status=200)=>respond(x,status,allowedOrigin);
    const no=(status,reason)=>error(status,reason,allowedOrigin);
    let orderStage;
    try{
      if(path==='/api/orders'&&request.method==='POST'){
        if(!await orderStorageReady(env.DB))return no(503,'checkout_not_enabled');
        const input=await jsonBody(request);
        if(!input)return no(400,'invalid_request');
        const email=typeof input.email==='string'?input.email.trim().toLowerCase():'';
        if(isTest(env)&&email!==env.TEST_RECIPIENT_EMAIL?.toLowerCase())return no(400,'use_configured_test_inbox');
        if(!validCustomerEmail(email))return no(400,'invalid_customer_email');
        if(input.consent!==true||input.acknowledgement!==PDF_ACK)return no(400,'consent_required');
        orderStage='challenge_unavailable';
        if(!await turnstileValid(request,env,fetcher,input.turnstileToken))
          return no(403,'challenge_failed');
        orderStage='plan_build_failed';
        const model=build(input.answers);
        if(!validApprovedModel(model,env))return no(422,'profile_needs_review');
        orderStage='order_limit_unavailable';
        if(!await orderAllowed(request,env,cryptoAPI,clock))
          return no(429,'too_many_checkout_attempts');
        orderStage='order_preparation_failed';
        const digest=await sha256Hex(JSON.stringify(model.profile),cryptoAPI);
        const receipt=createCheckoutReceipt(cryptoAPI,PDF_ACK);
        orderStage='razorpay_unavailable';
        const order=await razorpay(env,fetcher,'POST','orders',{
          amount:AMOUNT_PAISE,currency:CURRENCY,receipt,partial_payment:false,
          notes:{product:PRODUCT_CODE}
        });
        orderStage='razorpay_order_mismatch';
        if(!apiId(order.id,'order') || order.amount!==AMOUNT_PAISE ||
          order.currency!==CURRENCY||order.receipt!==receipt)
          throw Error('Bad order from payment provider');
        orderStage='plan_snapshot_failed';
        const snapshot=JSON.stringify(savedModel(model,env,order.id));
        orderStage='order_save_failed';
        await env.DB.prepare(
          'INSERT INTO live_orders(order_id,receipt,amount_paise,currency,profile_digest,created_at,customer_email,pending_plan_json) VALUES(?,?,?,?,?,?,?,?)'
        ).bind(order.id,receipt,AMOUNT_PAISE,CURRENCY,digest,clock(),email,snapshot).run();
        return ok({ok:true,order_id:order.id,
          amount:AMOUNT_PAISE,currency:CURRENCY,
          razorpay_key_id:env.RAZORPAY_KEY_ID},201);
      }
      if(path==='/api/orders/verify'&&request.method==='POST'){
        const input=await jsonBody(request,3000);
        const id=input?.razorpay_order_id,paymentId=input?.razorpay_payment_id;
        if(!apiId(id,'order')||!apiId(paymentId,'payment')||
          !safeSignature(input?.razorpay_signature))return no(400,'invalid_result');
        const order=await env.DB.prepare(
          'SELECT order_id,amount_paise,currency,revoked_at,payment_id FROM live_orders WHERE order_id=? LIMIT 1'
        ).bind(id).first();
        if(!order||order.revoked_at)return no(404,'order_not_found');
        if(!await verifyCheckoutSignature(order.order_id,paymentId,
          input.razorpay_signature,env.RAZORPAY_KEY_SECRET,cryptoAPI))
          return no(403,'signature_invalid');
        const payment=await razorpay(env,fetcher,'GET',
          'payments/'+encodeURIComponent(paymentId));
        if(payment.id!==paymentId||!eligibleCapture(payment,order.order_id,env)||
          order.amount_paise!==AMOUNT_PAISE||order.currency!==CURRENCY)
          return no(409,'payment_not_captured');
        const blocked=await env.DB.prepare(
          'SELECT payment_id FROM blocked_payments WHERE payment_id=? LIMIT 1'
        ).bind(paymentId).first();
        if(blocked)return no(409,'payment_revoked');
        // Replayed provider callbacks must preserve the buyer's original code.
        const token=await checkoutSignature('recovery-v1:'+id,paymentId,env.RAZORPAY_KEY_SECRET,cryptoAPI);
        const tokenHash=await sha256Hex(token,cryptoAPI);
        const changed=await markPaid(env,id,paymentId,clock(),tokenHash).run();
        if(changed.meta?.changes!==1)return no(409,'payment_conflict');
        return ok({ok:true,access_token:token});
      }
      if(path==='/api/plans/finalize'&&request.method==='POST'){
        const access=await tokenOrder(request,env,cryptoAPI);
        if(!access)return no(401,'access_required');
        const previous=await readPlan(env,access.order.order_id);
        if(previous)return ok({ok:true,already_finalized:true,plan:previous,
          emailDelivery:await emailSavedOrder(env,fetcher,cryptoAPI,clock,access.order.order_id,previous)});
        const input=await jsonBody(request);
        if(!input)return no(400,'invalid_request');
        const model=build(input.answers);
        if(!model?.profile)return no(422,'profile_needs_review');
        if(access.order.pending_plan_json){
          // The paid order's original immutable snapshot, not a regenerated model,
          // is authoritative. A rule-version switch cannot replace its content.
          const frozen=JSON.parse(access.order.pending_plan_json);
          if(frozen.rulesVersion!==model.rulesVersion||frozen.status!=='draft'||
             (isTest(env)?frozen.testOrder!==access.order.order_id:frozen.details?.suitableForSale!==true||frozen.testOrder))
            return no(422,'profile_needs_review');
        }else if(!validApprovedModel(model,env))return no(422,'profile_needs_review');
        const digest=await sha256Hex(JSON.stringify(model.profile),cryptoAPI);
        if(digest!==access.order.profile_digest)return no(409,'answers_changed');
        // Pre-migration purchases have a digest but no checkout snapshot.
        if(!access.order.pending_plan_json){
          await env.DB.prepare('UPDATE live_orders SET pending_plan_json=? WHERE order_id=? '+
            'AND pending_plan_json IS NULL AND token_hash=? AND revoked_at IS NULL')
            .bind(JSON.stringify(savedModel(model,env,access.order.order_id)),access.order.order_id,access.hash).run();
        }
        await env.DB.batch(planWrites(env,access.order.order_id,access.order.payment_id,clock()));
        const persisted=await readPlan(env,access.order.order_id);
        return persisted?ok({ok:true,plan:persisted,
          emailDelivery:await emailSavedOrder(env,fetcher,cryptoAPI,clock,access.order.order_id,persisted)
        }):no(409,'plan_not_saved');
      }
      if(path==='/api/plans/me'&&request.method==='GET'){
        const access=await tokenOrder(request,env,cryptoAPI);
        if(!access)return no(401,'access_required');
        const plan=await readPlan(env,access.order.order_id);
        return plan?ok({ok:true,plan}):no(404,'plan_not_ready');
      }
      return no(404,'not_found');
    }catch(err){
      if(isTest(env)&&orderStage)return no(503,orderFailure(orderStage,err));
      return no(503,'temporarily_unavailable');
    }
  },async scheduled(_controller,env){
    env=deploymentEnv(env);
    if(!deploymentMatches(env)||!env.DB)return;
    const now=clock(),minute=60000;
    await env.DB.prepare('DELETE FROM checkout_limits WHERE expires_at<?').bind(now).run();
    // Keep the privacy cleanup independent of payment credentials and sales settings.
    await env.DB.prepare('UPDATE live_orders SET pending_plan_json=NULL WHERE paid_at IS NULL '+
      'AND pending_plan_json IS NOT NULL AND created_at<=?')
      .bind(now-7*24*60*minute).run();
    if(!webhookReady(env))return;
    const due=await env.DB.prepare('SELECT order_id FROM live_orders WHERE paid_at IS NULL AND revoked_at IS NULL '+
      'AND pending_plan_json IS NOT NULL AND created_at BETWEEN ? AND ? '+
      'ORDER BY COALESCE(payment_checked_at,0),created_at LIMIT 20').bind(now-48*60*minute,now-10*minute).all();
    for(const {order_id} of due.results){
      await env.DB.prepare('UPDATE live_orders SET payment_checked_at=? WHERE order_id=?').bind(now,order_id).run();
      try{
        const list=await razorpay(env,fetcher,'GET','orders/'+encodeURIComponent(order_id)+'/payments');
        const payment=list.items.find(p=>eligibleCapture(p,order_id,env));
        if(payment)await fulfil(env,fetcher,cryptoAPI,clock,order_id,payment.id);
      }catch{/* Rotate to the next order; retry within the reconciliation window. */}
    }
    // Verify can complete immediately before a tab closes, even if the webhook is lost.
    const unfinished=await env.DB.prepare('SELECT order_id,payment_id FROM live_orders o WHERE paid_at IS NOT NULL '+
      'AND revoked_at IS NULL AND pending_plan_json IS NOT NULL AND NOT EXISTS '+
      '(SELECT 1 FROM live_plans p WHERE p.order_id=o.order_id) LIMIT 20').all();
    for(const row of unfinished.results)await env.DB.batch(planWrites(env,row.order_id,row.payment_id,now));
    if(hasCoaching(env))await maintainCoaching(sessionContext(env,fetcher,cryptoAPI,clock))
      .catch(()=>console.error('Coaching maintenance unavailable'));
    if(!mailReady(env))return;
    const pending=await env.DB.prepare('SELECT o.order_id,p.plan_json FROM live_orders o JOIN live_plans p '+
      'ON p.order_id=o.order_id WHERE o.revoked_at IS NULL AND o.email_sent_at IS NULL '+
      'AND (o.email_attempted_at IS NULL OR o.email_attempted_at<?) '+
      'ORDER BY COALESCE(o.email_attempted_at,0),o.created_at LIMIT 20').bind(now-120000).all();
    for(const row of pending.results){
      await emailSavedOrder(env,fetcher,cryptoAPI,clock,row.order_id,JSON.parse(row.plan_json));
    }
  }};
}
export default createLiveApp();
