/*
 * PRE-LAUNCH PRODUCTION WORKER. Separate from current live leanislaw and
 * leanislaw-staging Workers. Do not deploy until public policy, content,
 * security, recovery, refund and chargeback reviews are complete.
 *
 * NEVER put test keys or dummy Turnstile credentials into this Worker.
 */
import Personalizer from '../../dist/personalization-v1.js';
import Details from '../../dist/plan-details.js';
import {mailReady,deliverPurchasedPdf} from './email-delivery.mjs';
import {
  AMOUNT_PAISE,CURRENCY,PRODUCT_CODE,apiId,safeSignature,
  checkoutSignature,constantTimeHexMatch,randomAccessToken,sha256Hex,
  verifyCheckoutSignature,capturedPaymentMatches,createCheckoutReceipt
} from '../payment-core.mjs';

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
function releaseReady(e){
  return Boolean(e && e.DB && /^rzp_live_/.test(e.RAZORPAY_KEY_ID||'') &&
    typeof e.RAZORPAY_KEY_SECRET==='string' && e.RAZORPAY_KEY_SECRET.length>0 &&
    typeof e.RAZORPAY_WEBHOOK_SECRET==='string' && e.RAZORPAY_WEBHOOK_SECRET.length>0 &&
    typeof e.TURNSTILE_SECRET==='string' && e.TURNSTILE_SECRET.length>0 &&
    typeof e.TURNSTILE_SITE_KEY==='string' && e.TURNSTILE_SITE_KEY.length>0 &&
    typeof e.ORDER_RATE_LIMIT_SALT==='string' && e.ORDER_RATE_LIMIT_SALT.length>=24 &&
    e.TURNSTILE_EXPECTED_ACTION==='lean_checkout' &&
    isHTTPSOrigin(e.PUBLIC_ORIGIN) &&
    new URL(e.PUBLIC_ORIGIN).hostname===e.TURNSTILE_EXPECTED_HOSTNAME &&
    typeof e.APPROVED_RULES_VERSION==='string' &&
    e.APPROVED_RULES_VERSION.length>0 &&
    e.APPROVED_RULES_VERSION!=='NO_APPROVED_MODEL_YET' &&
    mailReady(e) &&
    e.LIVE_PAYMENTS_ENABLED==='true' &&
    e.CONTENT_REVIEW_APPROVED==='true' &&
    e.POLICY_PAGES_PUBLISHED==='true' &&
    e.SECURITY_REVIEW_APPROVED==='true' &&
    e.FULFILMENT_READY==='true');
}
function webhookReady(e){
  return Boolean(e && e.DB && /^rzp_live_/.test(e.RAZORPAY_KEY_ID||'') &&
    typeof e.RAZORPAY_KEY_SECRET==='string'&& e.RAZORPAY_KEY_SECRET &&
    typeof e.RAZORPAY_WEBHOOK_SECRET==='string'&& e.RAZORPAY_WEBHOOK_SECRET);
}
function validCustomerEmail(value){
  return typeof value==='string' && value.length>=5 && value.length<=254 &&
    /^[A-Za-z0-9.!#$%&'*+\/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(value) &&
    !value.includes('..');
}
function validApprovedModel(model,env){
  const p=model?.profile;
  return Boolean(p &&
    model.status==='draft' &&
    model.workout?.status==='example' &&
    model.food?.status==='example' &&
    model.details?.suitableForSale===true &&
    model.rulesVersion===env.APPROVED_RULES_VERSION &&
    p.age>=18&&p.age<65&&p.limitations==='none'&&
    p.allergyStatus==='none'&&!p.allergies&&!p.avoid&&
    p.equipment!=='other');
}
function approvedModel(answers){
  if(!answers || Array.isArray(answers) || typeof answers!=='object')return null;
  return Details.enrich(Personalizer.build(answers));
}
function savedModel(model,env){
  if(!validApprovedModel(model,env))throw Error('Unapproved model');
  const {profile:p}=model;
  return {
    status:'draft',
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
  const response=await fetcher('https://challenges.cloudflare.com/turnstile/v0/siteverify',{
    method:'POST',body:form
  });
  if(!response.ok)return false;
  const result=await response.json();
  return result?.success===true &&
    result.hostname===env.TURNSTILE_EXPECTED_HOSTNAME &&
    result.action===env.TURNSTILE_EXPECTED_ACTION;
}
async function orderAllowed(request,env,cryptoAPI,clock){
  const ip=request.headers.get('cf-connecting-ip')||'';
  // A real Cloudflare request must carry a valid client IP.
  if(!/^[0-9a-fA-F:.]{3,70}$/.test(ip))return false;
  const bucket=Math.floor(clock()/3600000);
  const hash=await sha256Hex(env.ORDER_RATE_LIMIT_SALT+'|'+ip+'|'+bucket,cryptoAPI);
  await env.DB.prepare(
    'INSERT OR IGNORE INTO checkout_limits(bucket_key,attempts,expires_at) VALUES(?,0,?)'
  ).bind(hash,(bucket+2)*3600000).run();
  const increment=await env.DB.prepare(
    'UPDATE checkout_limits SET attempts=attempts+1 WHERE bucket_key=? AND attempts<20'
  ).bind(hash).run();
  return increment.meta?.changes===1;
}
async function razorpay(env,fetcher,method,resource,payload){
  const response=await fetcher('https://api.razorpay.com/v1/'+resource,{
    method,
    headers:{
      Authorization:'Basic '+btoa(env.RAZORPAY_KEY_ID+':'+env.RAZORPAY_KEY_SECRET),
      'Content-Type':'application/json',
      Accept:'application/json'
    },
    body:payload?JSON.stringify(payload):undefined
  });
  if(!response.ok)throw Error('Provider not ready');
  return response.json();
}
async function tokenOrder(request,env,cryptoAPI){
  const bearer=getBearer(request);
  if(!bearer)return null;
  const digest=await sha256Hex(bearer,cryptoAPI);
  const order=await env.DB.prepare(
    'SELECT order_id,profile_digest,paid_at,revoked_at FROM live_orders '+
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
    'SELECT customer_email,email_sent_at,email_attempted_at FROM live_orders WHERE order_id=? LIMIT 1'
  ).bind(orderId).first();
  if(!row||!row.customer_email)return 'pending';
  if(row.email_sent_at)return 'sent';
  const now=clock();
  // Allow retries after two minutes. Concurrent calls cannot both start a send.
  const claimed=await env.DB.prepare(
    'UPDATE live_orders SET email_attempted_at=? WHERE order_id=? AND email_sent_at IS NULL '+
    'AND (email_attempted_at IS NULL OR email_attempted_at<?)'
  ).bind(now,orderId,now-120000).run();
  if(claimed.meta?.changes!==1)return 'pending';
  try{
    await deliverPurchasedPdf({env,fetcher,cryptoAPI,orderId,email:row.customer_email,plan});
    await env.DB.prepare(
      'UPDATE live_orders SET email_sent_at=? WHERE order_id=? AND email_sent_at IS NULL'
    ).bind(clock(),orderId).run();
    return 'sent';
  }catch{
    // Do not fail the customer's already-captured purchase or leak provider info.
    // The saved plan remains downloadable; retry after the backoff interval.
    return 'pending';
  }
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
  if(kind==='payment.refunded')id=payload?.payload?.payment?.entity?.id;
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
  const recognized=['refund.processed','payment.refunded','payment.dispute.created'];
  // Ignore unrelated notifications, but never produce a plan from a webhook.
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
  // Confirm actual refund from Razorpay; not just the webhook claims.
  if(kind!=='payment.dispute.created'){
    const payment=await razorpay(env,fetcher,'GET',
      'payments/'+encodeURIComponent(paymentId));
    if(payment.id!==paymentId || !Number.isFinite(payment.amount_refunded) ||
        payment.amount_refunded<=0)return error(409,'refund_not_confirmed');
  }
  const reason=kind==='payment.dispute.created'?'dispute':'refund';
  // Save the block even if checkout verification has not yet associated
  // the payment with an order (race/late callback).
  await env.DB.prepare(
    'INSERT OR IGNORE INTO blocked_payments(payment_id,reason,created_at) VALUES(?,?,?)'
  ).bind(paymentId,reason,clock()).run();
  await env.DB.prepare(
    'UPDATE live_orders SET revoked_at=? WHERE payment_id=? AND revoked_at IS NULL'
  ).bind(clock(),paymentId).run();
  await env.DB.prepare(
    'UPDATE razorpay_webhook_events SET processed_at=? WHERE event_id=? AND processed_at IS NULL'
  ).bind(clock(),eventId).run();
  return respond({ok:true,processed:true});
}

export function createLiveApp({fetcher=fetch,cryptoAPI=globalThis.crypto,
  build=approvedModel,clock=()=>Date.now()}={}){
  return {async fetch(request,env){
    const url=new URL(request.url);
    // This service must never run in place of the existing public or test Workers.
    if(url.hostname!==env.EXPECTED_WORKER_HOSTNAME ||
      url.protocol!=='https:')return error(503,'wrong_worker_host');
    const path=url.pathname.replace(/\/+$/,'')||'/';
    const allowedOrigin=isHTTPSOrigin(env.PUBLIC_ORIGIN)?env.PUBLIC_ORIGIN:null;
    const incomingOrigin=request.headers.get('origin');
    const sameOrigin=incomingOrigin===allowedOrigin;
    const routeIsWebhook=path==='/api/webhooks/razorpay' && request.method==='POST';
    if(routeIsWebhook){
      try{return await webhook(request,env,fetcher,cryptoAPI,clock);}
      catch{return error(503,'webhook_unavailable');}
    }
    if(path==='/api/status'&&request.method==='GET')
      return respond({ok:true,checkoutReady:releaseReady(env),
        activeProduct:PRODUCT_CODE,amountPaise:AMOUNT_PAISE,currency:CURRENCY,
        turnstileSiteKey:releaseReady(env)?env.TURNSTILE_SITE_KEY:null},
        200,sameOrigin?allowedOrigin:null);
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
    // Checkout can be paused without taking away paid buyers' plan access.
    // Existing verified purchases may still be finalized while the content
    // remains approved and the fulfillment system remains operational.
    const isOrderVerify=path==='/api/orders/verify' && request.method==='POST';
    const isPlanRead=path==='/api/plans/me' && request.method==='GET';
    const isPlanFinalize=path==='/api/plans/finalize' && request.method==='POST';
    const readyForThisRoute=isPlanRead ? Boolean(env.DB) :
      isOrderVerify ? webhookReady(env) :
      isPlanFinalize ? Boolean(env.DB&&env.FULFILMENT_READY==='true' &&
        env.CONTENT_REVIEW_APPROVED==='true') :
      releaseReady(env);
    if(!readyForThisRoute)return error(503,'checkout_not_enabled',allowedOrigin);
    const ok=(x,status=200)=>respond(x,status,allowedOrigin);
    const no=(status,reason)=>error(status,reason,allowedOrigin);
    try{
      if(path==='/api/orders'&&request.method==='POST'){
        const input=await jsonBody(request);
        if(!input)return no(400,'invalid_request');
        const email=typeof input.email==='string'?input.email.trim().toLowerCase():'';
        if(!validCustomerEmail(email))return no(400,'invalid_customer_email');
        if(!await turnstileValid(request,env,fetcher,input.turnstileToken))
          return no(403,'challenge_failed');
        const model=build(input.answers);
        if(!validApprovedModel(model,env))return no(422,'profile_needs_review');
        if(!await orderAllowed(request,env,cryptoAPI,clock))
          return no(429,'too_many_checkout_attempts');
        const digest=await sha256Hex(JSON.stringify(model.profile),cryptoAPI);
        const receipt=createCheckoutReceipt(cryptoAPI);
        const order=await razorpay(env,fetcher,'POST','orders',{
          amount:AMOUNT_PAISE,currency:CURRENCY,receipt,partial_payment:false,
          notes:{product:PRODUCT_CODE}
        });
        if(!apiId(order.id,'order') || order.amount!==AMOUNT_PAISE ||
          order.currency!==CURRENCY||order.receipt!==receipt)
          throw Error('Bad order from payment provider');
        await env.DB.prepare(
          'INSERT INTO live_orders(order_id,receipt,amount_paise,currency,profile_digest,created_at,customer_email) VALUES(?,?,?,?,?,?,?)'
        ).bind(order.id,receipt,AMOUNT_PAISE,CURRENCY,digest,clock(),email).run();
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
        if(!capturedPaymentMatches(payment,order.order_id)||
          order.amount_paise!==AMOUNT_PAISE||order.currency!==CURRENCY)
          return no(409,'payment_not_captured');
        const blocked=await env.DB.prepare(
          'SELECT payment_id FROM blocked_payments WHERE payment_id=? LIMIT 1'
        ).bind(paymentId).first();
        if(blocked)return no(409,'payment_revoked');
        const token=randomAccessToken(cryptoAPI),tokenHash=await sha256Hex(token,cryptoAPI);
        const changed=await env.DB.prepare(
          'UPDATE live_orders SET payment_id=?,paid_at=?,token_hash=? '+
          'WHERE order_id=? AND revoked_at IS NULL AND (payment_id IS NULL OR payment_id=?)'
        ).bind(paymentId,clock(),tokenHash,order.order_id,paymentId).run();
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
        if(!validApprovedModel(model,env))return no(422,'profile_needs_review');
        const digest=await sha256Hex(JSON.stringify(model.profile),cryptoAPI);
        if(digest!==access.order.profile_digest)return no(409,'answers_changed');
        const plan=savedModel(model,env);
        await env.DB.prepare(
          'INSERT INTO live_plans(order_id,plan_json,created_at) SELECT order_id,?,? '+
          'FROM live_orders WHERE order_id=? AND token_hash=? '+
          'AND paid_at IS NOT NULL AND revoked_at IS NULL '+
          'ON CONFLICT(order_id) DO NOTHING'
        ).bind(JSON.stringify(plan),clock(),access.order.order_id,access.hash).run();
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
    }catch{
      return no(503,'temporarily_unavailable');
    }
  }};
}
const liveApp=createLiveApp();
export default {
  fetch(request,env){return liveApp.fetch(request,env);},
  // Daily maintenance: discard expired one-hour rate-limit counters.
  async scheduled(_controller,env){
    if(!env?.DB)return;
    await env.DB.prepare('DELETE FROM checkout_limits WHERE expires_at<?')
      .bind(Date.now()).run();
    // Retry successfully saved-but-not-yet-emailed purchases when provider
    // quotas, transient errors or lost connections prevented first delivery.
    if(!mailReady(env))return;
    const due=await env.DB.prepare(
      'SELECT o.order_id,p.plan_json FROM live_orders o JOIN live_plans p '+
      'ON p.order_id=o.order_id WHERE o.paid_at IS NOT NULL '+
      'AND o.revoked_at IS NULL AND o.email_sent_at IS NULL '+
      'AND (o.email_attempted_at IS NULL OR o.email_attempted_at<?) '+
      'ORDER BY o.created_at LIMIT 20'
    ).bind(Date.now()-120000).all();
    for(const row of due?.results||[]){
      try{
        await emailSavedOrder(env,fetch,globalThis.crypto,()=>Date.now(),
          row.order_id,JSON.parse(row.plan_json));
      }catch{/* Next scheduled retry, or customer support. */}
    }
  }
};
