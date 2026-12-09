/* STAGING ONLY. Never referenced by the current live wrangler.jsonc. */
import LeanPlanPersonalizer from '../dist/personalization-v1.js';
import LeanPlanDetails from '../dist/plan-details.js';
import {sandboxPage,DUMMY_SECRET,DUMMY_TOKEN} from './sandbox-page.mjs';
import {stagingIntakeHTML} from './staging-intake-page.mjs';
import {recoveryPage} from './recovery-page.mjs';
import {
  AMOUNT_PAISE,CURRENCY,PRODUCT_CODE,apiId,safeSignature,
  randomAccessToken,sha256Hex,verifyCheckoutSignature,
  capturedPaymentMatches,isReadyForPaidOrder,minimalSavedPlan,createCheckoutReceipt
} from './payment-core.mjs';

const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const reply=(o,s=200)=>Response.json(o,{status:s,headers});
const fail=(s,e)=>reply({ok:false,error:e},s);
// No live payment code path exists. Test payments are possible ONLY in the
// explicitly named staging hostname and ONLY with Razorpay test credentials.
const enabled=(e,url,hostname)=>Boolean(e.DB && typeof e.RAZORPAY_KEY_ID==='string' &&
  e.RAZORPAY_KEY_ID.startsWith('rzp_test_') && typeof e.RAZORPAY_KEY_SECRET==='string' &&
  e.RAZORPAY_KEY_SECRET.length>0 && e.SANDBOX_CHECKOUT==='true' &&
  e.PAYMENTS_ENABLED==='false' && e.CONTENT_REVIEW_APPROVED==='false' &&
  url.protocol==='https:' && url.hostname===hostname);

async function readJSON(req,max=14000){
  if(!req.headers.get('content-type')?.includes('application/json')||
    Number(req.headers.get('content-length')||0)>max)return null;
  const txt=await req.text();
  if(txt.length>max)return null;
  try{const b=JSON.parse(txt);return b&&!Array.isArray(b)&&typeof b==='object'?b:null;}
  catch{return null;}
}
function planForAnswers(answers){
  if(!answers||typeof answers!=='object'||Array.isArray(answers))return null;
  // CommonJS-style plan modules must be used via imports, not window/globalThis.
  // Wrangler bundles their module.exports; it does not populate the browser globals.
  const model=LeanPlanDetails.enrich(LeanPlanPersonalizer.build(answers));
  return isReadyForPaidOrder(model)?model:null;
}
const bearer=req=>/^Bearer ([a-f0-9]{64})$/i.exec(req.headers.get('authorization')||'')?.[1]?.toLowerCase();
async function checkTurnstile(token,req,env,fetcher){
  if(typeof token!=='string'||token.length<12||token.length>2048)return false;
  const form=new FormData();
  if(token!==DUMMY_TOKEN)return false;
  form.set('secret',DUMMY_SECRET);form.set('response',token);
  const ip=req.headers.get('cf-connecting-ip');if(ip)form.set('remoteip',ip);
  const response=await fetcher('https://challenges.cloudflare.com/turnstile/v0/siteverify',
    {method:'POST',body:form});
  if(!response.ok)return false;
  const result=await response.json();
  // Cloudflare's official dummy keys always report example.com.
  return result.success===true && result.hostname==='example.com';
}
async function provider(env,fetcher,method,resource,payload){
  const response=await fetcher('https://api.razorpay.com/v1/'+resource,{
    method,headers:{
      Authorization:'Basic '+btoa(env.RAZORPAY_KEY_ID+':'+env.RAZORPAY_KEY_SECRET),
      'Content-Type':'application/json',
      Accept:'application/json'
    },body:payload?JSON.stringify(payload):undefined
  });
  if(!response.ok)throw Error('Provider request failed');
  return response.json();
}
async function authorizedOrder(req,env,cryptoAPI){
  const token=bearer(req);if(!token)return null;
  const digest=await sha256Hex(token,cryptoAPI);
  const row=await env.DB.prepare(
    'SELECT order_id,profile_digest,paid_at,revoked_at FROM paid_orders WHERE token_hash=? LIMIT 1'
  ).bind(digest).first();
  return row?.paid_at&&!row.revoked_at?{row,digest}:null;
}
async function readSavedPlan(env,id){
  const row=await env.DB.prepare('SELECT model_json FROM final_plans WHERE order_id=? LIMIT 1')
    .bind(id).first();
  return row?JSON.parse(row.model_json):null;
}

export function createApp({fetcher=fetch,cryptoAPI=globalThis.crypto,
  build=planForAnswers,clock=()=>Date.now(),
  sandboxHostname='leanislaw-staging.therealaarkay.workers.dev'}={}){
  return {async fetch(request,env){
    const url=new URL(request.url);
    const route=url.pathname.replace(/\/+$/,'') || '/';
    const testReady=enabled(env,url,sandboxHostname);
    if(route==='/sandbox-recover' && request.method==='GET'){
      if(!testReady)return fail(503,'sandbox_not_ready');
      return new Response(recoveryPage(),{status:200,headers:{
        ...headers,'Content-Type':'text/html; charset=utf-8',
        'X-Frame-Options':'DENY',
        'Referrer-Policy':'no-referrer'
      }});
    }
    if(route==='/sandbox-intake' && request.method==='GET'){
      if(!testReady)return fail(503,'sandbox_not_ready');
      return new Response(stagingIntakeHTML(),{status:200,headers:{
        ...headers,'Content-Type':'text/html; charset=utf-8',
        'X-Frame-Options':'DENY'
      }});
    }
    if(route==='/sandbox' && request.method==='GET'){
      if(!testReady)return fail(503,'sandbox_not_ready');
      return new Response(sandboxPage(),{status:200,headers:{
        ...headers,'Content-Type':'text/html; charset=utf-8',
        'X-Frame-Options':'DENY'
      }});
    }
    if(route==='/api/health' && request.method==='GET')
      return reply({ok:true,service:'leanislaw-staging',revision:'recovery-sandbox-v5',
        testCheckoutReady:testReady,realPaymentsEnabled:false});
    if(!route.startsWith('/api/'))
      return env.ASSETS?env.ASSETS.fetch(request):fail(404,'not_found');
    // The real checkout flags MUST stay off. Only the dummy-test sandbox runs.
    if(!testReady)return fail(503,'checkout_disabled');
    const origin=request.headers.get('origin');
    if(origin&&origin!==url.origin)return fail(403,'cross_origin');
    let phase='request';
    try{
      if(route==='/api/orders'&&request.method==='POST'){
        const data=await readJSON(request);
        if(!data)return fail(400,'invalid_request');
        if(!await checkTurnstile(data.turnstileToken,request,env,fetcher))
          return fail(403,'challenge_failed');
        phase='plan_build';
        phase='plan_finalize_build';
        const model=build(data.answers);
        if(!model||!isReadyForPaidOrder(model))
          return fail(422,'profile_needs_review');
        const digest=await sha256Hex(JSON.stringify(model.profile),cryptoAPI);
        const receipt=createCheckoutReceipt(cryptoAPI);
        phase='razorpay_order_create';
        const order=await provider(env,fetcher,'POST','orders',{
          amount:AMOUNT_PAISE,currency:CURRENCY,receipt,partial_payment:false,
          notes:{product:PRODUCT_CODE}
        });
        if(!apiId(order.id,'order')||order.receipt!==receipt||
          order.amount!==AMOUNT_PAISE||order.currency!==CURRENCY)
          throw Error('Provider order mismatch');
        phase='d1_order_save';
        await env.DB.prepare(
          'INSERT INTO paid_orders(order_id,receipt,amount_paise,currency,profile_digest,created_at) VALUES(?,?,?,?,?,?)'
        ).bind(order.id,receipt,AMOUNT_PAISE,CURRENCY,digest,clock()).run();
        return reply({ok:true,razorpay_key_id:env.RAZORPAY_KEY_ID,
          order_id:order.id,amount:AMOUNT_PAISE,currency:CURRENCY},201);
      }
      if(route==='/api/orders/verify'&&request.method==='POST'){
        const data=await readJSON(request,3000);
        const id=data?.razorpay_order_id,paymentId=data?.razorpay_payment_id;
        const signature=data?.razorpay_signature;
        if(!apiId(id,'order')||!apiId(paymentId,'payment')||!safeSignature(signature))
          return fail(400,'invalid_payment_result');
        phase='d1_order_lookup';
        const order=await env.DB.prepare(
          'SELECT order_id,amount_paise,currency,revoked_at FROM paid_orders WHERE order_id=? LIMIT 1'
        ).bind(id).first();
        if(!order||order.revoked_at)return fail(404,'order_not_found');
        // Check the signature against our DATABASE order ID.
        if(!await verifyCheckoutSignature(order.order_id,paymentId,signature,
          env.RAZORPAY_KEY_SECRET,cryptoAPI))return fail(403,'signature_invalid');
        phase='razorpay_payment_lookup';
        const payment=await provider(env,fetcher,'GET',
          'payments/'+encodeURIComponent(paymentId));
        if(!capturedPaymentMatches(payment,order.order_id)||
          order.amount_paise!==AMOUNT_PAISE||order.currency!==CURRENCY)
          return fail(409,'payment_not_captured');
        const token=randomAccessToken(cryptoAPI);
        const hash=await sha256Hex(token,cryptoAPI);
        phase='d1_payment_verify';
        const result=await env.DB.prepare(
          'UPDATE paid_orders SET payment_id=?,paid_at=?,token_hash=? WHERE order_id=? '+
          'AND revoked_at IS NULL AND (payment_id IS NULL OR payment_id=?)'
        ).bind(paymentId,clock(),hash,order.order_id,paymentId).run();
        if(result.meta?.changes!==1)return fail(409,'payment_conflict');
        return reply({ok:true,access_token:token});
      }
      if(route==='/api/plans/finalize'&&request.method==='POST'){
        phase='d1_entitlement_lookup';
        const access=await authorizedOrder(request,env,cryptoAPI);
        if(!access)return fail(401,'access_required');
        const existing=await readSavedPlan(env,access.row.order_id);
        if(existing)return reply({ok:true,already_finalized:true,plan:existing});
        const data=await readJSON(request);
        if(!data)return fail(400,'invalid_request');
        const model=build(data.answers);
        if(!model||!isReadyForPaidOrder(model))
          return fail(422,'profile_needs_review');
        const digest=await sha256Hex(JSON.stringify(model.profile),cryptoAPI);
        if(digest!==access.row.profile_digest)
          return fail(409,'answers_changed_after_payment');
        const final=minimalSavedPlan(model);
        // Unique order_id: first finalized plan wins, including simultaneous requests.
        phase='d1_plan_finalize';
        await env.DB.prepare(
          'INSERT INTO final_plans(order_id,model_json,created_at) SELECT order_id,?,? '+
          'FROM paid_orders WHERE order_id=? AND token_hash=? '+
          'AND paid_at IS NOT NULL AND revoked_at IS NULL '+
          'ON CONFLICT(order_id) DO NOTHING'
        ).bind(JSON.stringify(final),clock(),access.row.order_id,access.digest).run();
        const saved=await readSavedPlan(env,access.row.order_id);
        return saved?reply({ok:true,plan:saved}):fail(409,'finalization_failed');
      }
      if(route==='/api/plans/me'&&request.method==='GET'){
        const access=await authorizedOrder(request,env,cryptoAPI);
        if(!access)return fail(401,'access_required');
        const plan=await readSavedPlan(env,access.row.order_id);
        return plan?reply({ok:true,plan}):fail(404,'plan_not_ready');
      }
      return fail(404,'not_found');
    }catch(err){
      // Staging diagnostic: deliberately include only a fixed phase label.
      // Do not put raw Razorpay responses, request bodies, errors, or secrets
      // in the response or logs.
      const safePhases=new Set([
        'request','plan_build','razorpay_order_create','d1_order_save',
        'd1_order_lookup','razorpay_payment_lookup','d1_payment_verify',
        'd1_entitlement_lookup','plan_finalize_build','d1_plan_finalize'
      ]);
      const stage=safePhases.has(phase)?phase:'request';
      return reply({ok:false,error:'temporarily_unavailable',stage},503);
    }
  }};
}
export default createApp();
