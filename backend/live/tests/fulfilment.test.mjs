import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHmac,randomUUID} from 'node:crypto';
import vm from 'node:vm';
import {createLiveApp} from '../live-worker.mjs';
import {deliverPurchasedPdf} from '../email-delivery.mjs';
import Personalizer from '../../../dist/personalization-v1.js';
import Details from '../../../dist/plan-details.js';
import Pdf from '../../../dist/plan-pdf.js';
import {TestD1} from './sqlite-d1.mjs';

const testConfig=JSON.parse(readFileSync(new URL('../wrangler.payments-test.jsonc',import.meta.url)));
const template=readFileSync(new URL('../gmail-apps-script.gs',import.meta.url),'utf8');
const order='order_A1234567890123',pay='pay_B1234567890123';
const answers={age:'28',limitations:'none',goal:'muscle',height:'175',weight:'75',
  experience:'regular',days:'4',minutes:'45',equipment:'gym',equipmentOther:'',
  activity:'mixed',diet:'vegetarian',allergyStatus:'none',allergies:'',avoid:'',
  prep:'20',budget:'250',obstacle:'consistency'};
const hmac=(s,key)=>createHmac('sha256',key).update(s).digest('hex');

function setup(){
  const db=new TestD1();
  // Mock-only provider configuration: generate throwaway values in memory.
  // No real provider credentials or deployment URLs are needed to run this suite.
  const fake=()=>randomUUID()+randomUUID();
  const env={...testConfig.vars,PAYTEST_DB:db,TEST_RECIPIENT_EMAIL:'buyer@example.com',
    RAZORPAY_KEY_ID:'rzp_test_fixture',RAZORPAY_KEY_SECRET:fake(),RAZORPAY_WEBHOOK_SECRET:fake(),
    // Cloudflare's documented public always-pass testing secret (not a live credential).
    TURNSTILE_SECRET:'1x0000000000000000000000000000000AA',ORDER_RATE_LIMIT_SALT:fake(),
    EMAIL_WEBAPP_URL:new URL('/macros/s/'+fake()+'/exec','https://script.google.com').href,
    EMAIL_BRIDGE_SECRET:fake(),ADMIN_TOKEN:fake()};
  const state={now:1_800_000_000_000,quota:100,mail:[],providerCalls:[],payment:{
    id:pay,order_id:order,amount:9900,currency:'INR',status:'captured',captured:true,amount_refunded:0}};
  const props=new Map([['EMAIL_BRIDGE_SECRET',env.EMAIL_BRIDGE_SECRET]]);
  const script={PropertiesService:{getScriptProperties:()=>({
    getProperty:k=>props.get(k),setProperty:(k,v)=>props.set(k,v)})},
    ContentService:{MimeType:{JSON:'json'},createTextOutput:text=>({setMimeType:()=>JSON.parse(text)})},
    Utilities:{computeHmacSha256Signature:(s,k)=>Array.from(Buffer.from(hmac(s,k),'hex')),
      base64Decode:s=>Buffer.from(s,'base64'),newBlob:bytes=>bytes},
    LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},
    MailApp:{getRemainingDailyQuota:()=>state.quota,sendEmail:m=>state.mail.push(m)}};
  vm.runInNewContext(template,script);
  const fetcher=async(url,options)=>{
    state.providerCalls.push(url);
    if(url===env.EMAIL_WEBAPP_URL){
      state.lastMessage=options.body;
      return Response.json(script.doPost({postData:{contents:options.body}}));
    }
    assert.equal(options.redirect,'manual');
    if(url.endsWith('/siteverify'))return state.challengeResponse?.()??Response.json({success:true,hostname:'example.com'});
    if(url.endsWith('/v1/orders'))return state.orderResponse?.()??Response.json({id:order,...JSON.parse(options.body)});
    if(url.endsWith('/orders/'+order+'/payments'))return Response.json({items:[state.payment]});
    if(url.endsWith('/payments/'+pay))return Response.json(state.payment);
    throw Error('Unexpected provider URL');
  };
  const app=createLiveApp({fetcher,clock:()=>state.now});
  const request=(path,options={},config=env,hostname=config.EXPECTED_WORKER_HOSTNAME)=>app.fetch(new Request(
    'https://'+hostname+path,{...options,headers:{Origin:env.PUBLIC_ORIGIN,'content-type':'application/json',
      'cf-connecting-ip':'203.0.113.8',...options.headers}}),config);
  const post=(path,body,token)=>request(path,{method:'POST',body:JSON.stringify(body),headers:token?{Authorization:'Bearer '+token}:{}});
  const start=()=>post('/api/orders',{answers,consent:true,acknowledgement:'P02',email:env.TEST_RECIPIENT_EMAIL,turnstileToken:'XXXX.DUMMY.TOKEN.XXXX'});
  const verify=()=>post('/api/orders/verify',{razorpay_payment_id:pay,razorpay_order_id:order,
    razorpay_signature:hmac(order+'|'+pay,env.RAZORPAY_KEY_SECRET)});
  const finalize=token=>post('/api/plans/finalize',{answers},token);
  const webhook=(event='payment.captured',eventId='evt_capture00001',tamper=false)=>{
    const body=JSON.stringify({event,payload:{order:{entity:{id:order}},payment:{entity:{id:pay,order_id:order}},
      refund:{entity:{payment_id:pay}},dispute:{entity:{payment_id:pay}}}});
    return request('/api/webhooks/razorpay',{method:'POST',body:body+(tamper?' ':''),
      headers:{'x-razorpay-signature':hmac(body,env.RAZORPAY_WEBHOOK_SECRET),'x-razorpay-event-id':eventId}});
  };
  return {db,env,state,script,start,verify,finalize,webhook,post,request,tick:()=>app.scheduled({},env),
    plan:()=>db.prepare('SELECT plan_json FROM live_plans').first()?.plan_json};
}
test('the email bridge retrieves the Google acknowledgement once without sending the signed PDF again',async()=>{
  const {env}=setup(),email=env.TEST_RECIPIENT_EMAIL;
  const plan={...Details.enrich(Personalizer.build(answers)),testOrder:order};
  const result='https://script.googleusercontent.com/macros/echo?example=1';
  for(const [status,url,good] of [[302,result,true],[303,result,true],[307,result,false],[308,result,false],
    [302,'https://example.invalid/',false],[302,'http://script.googleusercontent.com/',false],
    [302,'https://script.googleusercontent.com:8080/',false]]){
    let requests=0;
    const send=()=>deliverPurchasedPdf({env,email,plan,orderId:order,fetcher:async(resource,options)=>{
      requests++;
      assert.equal(options.redirect,'manual');
      if(requests===1){
        assert.equal(resource,env.EMAIL_WEBAPP_URL);
        assert.equal(options.method,'POST');
        assert(JSON.parse(options.body).message.pdf_base64);
        return Response.redirect(url,status);
      }
      assert.equal(resource,result);
      assert.deepEqual(options,{method:'GET',redirect:'manual'});
      return Response.json({ok:true,order_id:order});
    }});
    if(good)await send();
    else await assert.rejects(send,/mail confirmation URL|Mail provider failed/);
    assert.equal(requests,good?2:1);
  }
});
test('checkout refuses redirects at verification and order creation without forwarding credentials',async()=>{
  for(const step of ['challengeResponse','orderResponse']){
    const t=setup();
    t.state[step]=()=>Response.redirect('https://unused.invalid/redirect',307);
    const result=await t.start();
    const verification=step==='challengeResponse';
    assert.equal(result.status,verification?403:503);
    assert.equal((await result.json()).error,verification?'challenge_failed':'razorpay_unavailable');
    assert.equal(t.state.providerCalls.length,verification?1:2);
    assert.equal(t.db.prepare('SELECT COUNT(*) AS total FROM live_orders').first().total,0);
    assert.equal(t.state.mail.length,0);
  }
});
test('test gates enforce isolated host, origin, DB binding, test key and configured test inbox',async()=>{
  const t=setup();
  const status=await (await t.request('/api/status')).json();
  assert.equal(status.mode,'test');assert.equal(status.checkoutReady,true);assert.deepEqual(status.missingGates,[]);
  for(const override of [{PAYTEST_DB:null,DB:t.db},{RAZORPAY_KEY_ID:'rzp_live_fixture'},{EMAIL_WEBAPP_URL:''}]){
    const cfg={...t.env,...override};
    assert.equal((await t.request('/api/orders',{method:'POST'},cfg)).status,503);
    const result=await (await t.request('/api/status',{},cfg)).json();
    assert(result.missingGates.length);assert(!JSON.stringify(result).includes('fixture'));
  }
  for(const override of [{EXPECTED_WORKER_HOSTNAME:'leanislaw-payments-live.therealaarkay.workers.dev'},
    {PAYMENT_MODE:'invalid'},{PUBLIC_ORIGIN:'https://leanislaw.therealaarkay.workers.dev'}]){
    assert.equal((await t.request('/api/orders',{method:'POST'},{...t.env,...override})).status,503);
  }
  const broken=setup();
  broken.db.db.exec('ALTER TABLE live_orders DROP COLUMN email_generation');
  assert((await (await broken.request('/api/status')).json()).missingGates.includes('DB_SCHEMA'));
  assert.equal((await broken.start()).status,503);
  assert.equal(broken.state.providerCalls.length,0);
  const email=setup();
  email.db.db.exec('DROP INDEX idx_live_orders_email_pending; ALTER TABLE live_orders DROP COLUMN email_sent_at');
  assert((await (await email.request('/api/status')).json()).missingGates.includes('DB_SCHEMA'));
  assert.equal((await email.start()).status,503);
  assert.equal(email.state.providerCalls.length,0);
  assert.equal((await t.post('/api/orders',{answers,email:'other@example.com',turnstileToken:'XXXX.DUMMY.TOKEN.XXXX'})).status,400);
  assert.equal((await t.post('/api/orders',{answers:{...answers,age:'14'},consent:true,acknowledgement:'P02',email:t.env.TEST_RECIPIENT_EMAIL,turnstileToken:'XXXX.DUMMY.TOKEN.XXXX'})).status,422);
});
test('order creation requires affirmative consent before provider calls or storage',async()=>{
  const t=setup();
  for(const consent of [undefined,false,'true',1,null]){
    const r=await t.post('/api/orders',{answers,consent,acknowledgement:'P02',email:t.env.TEST_RECIPIENT_EMAIL,turnstileToken:'XXXX.DUMMY.TOKEN.XXXX'});
    assert.equal(r.status,400);
    assert.equal((await r.json()).error,'consent_required');
  }
  assert.equal(t.state.providerCalls.length,0);
  assert.equal(t.db.prepare('SELECT count(*) AS n FROM live_orders').first().n,0);
});
test('both checkouts reject missing, stale and cross-product acknowledgements before reserving or contacting Razorpay',async()=>{
  const t=setup(),c=coaching();
  for(const invalid of [undefined,true,false,1,null,'','P00','C00','P01','C01','P02 ']){
    const body={answers,consent:true,acknowledgement:invalid,email:t.env.TEST_RECIPIENT_EMAIL,turnstileToken:'XXXX.DUMMY.TOKEN.XXXX'};
    for(const response of [await t.post('/api/orders',body),await c.book({acknowledgement:invalid})]){
      assert.equal(response.status,400);
      assert.equal((await response.json()).error,'consent_required');
    }
  }
  assert.equal((await c.book({acknowledgement:'P02'})).status,400);
  assert.equal((await t.post('/api/orders',{answers,consent:true,acknowledgement:'C02',email:t.env.TEST_RECIPIENT_EMAIL,turnstileToken:'XXXX.DUMMY.TOKEN.XXXX'})).status,400);
  for(const x of [t,c])assert.equal(x.state.providerCalls.length,0);
  assert.equal(t.db.prepare('SELECT count(*) n FROM live_orders').first().n,0);
  assert.equal(c.db.prepare('SELECT count(*) n FROM coaching_bookings').first().n,0);
  await t.start();await c.book();
  const pdf=t.db.prepare('SELECT receipt,created_at FROM live_orders').first();
  const session=c.db.prepare('SELECT receipt,created FROM coaching_bookings').first();
  assert.match(pdf.receipt,/^lil_P02_[a-f0-9]{32}$/);
  assert.match(session.receipt,/^lil_C02_[a-f0-9]{32}$/);
  assert(pdf.created_at&&session.created);
});
test('order failures in test mode identify the failed step without revealing provider or buyer data',async()=>{
  for(const [status,reason] of [[401,'razorpay_auth_failed'],[403,'razorpay_access_denied'],
    [400,'razorpay_order_rejected'],[422,'razorpay_order_rejected'],[429,'razorpay_busy'],
    [503,'razorpay_unavailable'],[200,'razorpay_order_mismatch']]){
    const t=setup();
    t.state.orderResponse=()=>Response.json({id:order,amount:1,description:'private fixture'}, {status});
    const response=await t.start();
    assert.equal(response.status,503);
    assert.deepEqual(await response.json(),{ok:false,error:reason});
    assert.equal(t.db.prepare('SELECT COUNT(*) AS total FROM live_orders').first().total,0);
    assert.equal(t.state.mail.length,0);
  }
  const offline=setup();
  offline.state.orderResponse=()=>{throw Error('private network error');};
  assert.deepEqual(await (await offline.start()).json(),{ok:false,error:'razorpay_unavailable'});
  const t=setup();
  t.db.db.exec("CREATE TRIGGER fail_order BEFORE INSERT ON live_orders BEGIN SELECT RAISE(ABORT,'write failed'); END");
  assert.deepEqual(await (await t.start()).json(),{ok:false,error:'order_save_failed'});
  t.db.db.exec("CREATE TRIGGER fail_limit BEFORE INSERT ON checkout_limits BEGIN SELECT RAISE(ABORT,'write failed'); END");
  assert.deepEqual(await (await t.start()).json(),{ok:false,error:'order_limit_unavailable'});
});
test('tab closed: signed webhook alone saves one checkout snapshot and mails identical watermarked bytes',async()=>{
  const t=setup();assert.equal((await t.start()).status,201);
  const snapshot=t.db.prepare('SELECT pending_plan_json FROM live_orders').first().pending_plan_json;
  assert(!Object.hasOwn(JSON.parse(snapshot).profile,'height'));assert(!Object.hasOwn(JSON.parse(snapshot).profile,'weight'));
  assert.equal((await t.webhook('payment.captured',undefined,true)).status,401);assert(!t.plan());
  assert.equal((await t.webhook()).status,200);assert.equal((await (await t.webhook()).json()).duplicate,true);
  assert.equal((await t.webhook('order.paid','evt_order_paid02')).status,200);
  assert.equal(t.plan(),snapshot);assert.equal(t.state.mail.length,1);
  assert.equal(t.db.prepare('SELECT pending_plan_json FROM live_orders').first().pending_plan_json,null);
  const email=t.state.mail[0];assert.match(email.subject,/^\[TEST\]/);assert.equal(email.to,'buyer@example.com');
  assert.match(email.subject,/Personalised Workout Plan & Preference-Based Meal Ideas/);
  assert.match(email.body,/automatically generates your PDF using predefined rules/);
  assert.doesNotMatch(email.body,/certificat|no independently qualified|no one reviews|qualifications/i);
  assert.match(email.body,/Preference-Based Meal Suggestions/);
  const bytes=email.attachments[0];assert.deepEqual(bytes,Buffer.from(Pdf.exportDocument(JSON.parse(snapshot))));
  const pdf=bytes.toString('latin1'),pages=(pdf.match(/\/Type \/Page /g)||[]).length;
  assert(pages>1);assert.equal(pdf.split('TEST - NOT FOR SALE').length-1,pages);
  assert.equal(pdf.split('Test order '+order).length-1,pages);
  const message=JSON.parse(t.state.lastMessage);
  assert(t.script.doPost({postData:{contents:t.state.lastMessage}}).duplicate);
  assert.equal(t.script.validate_({...message.message,unexpected:true}),false);
  message.message.mode='live';
  assert.equal(t.script.doPost({postData:{contents:JSON.stringify(message)}}).ok,false);
});
for(const sequence of ['browser-first','webhook-first','concurrent']){
  test(sequence+' yields one immutable plan, one email and working recovery',async()=>{
    const t=setup();await t.start();
    if(sequence==='webhook-first')await t.webhook();
    const proof=await (await t.verify()).json();assert.match(proof.access_token,/^[0-9a-f]{64}$/);
    if(sequence==='browser-first'){await t.finalize(proof.access_token);await t.webhook();}
    else await Promise.all([t.webhook(),t.finalize(proof.access_token)]);
    const restored=await (await t.request('/api/plans/me',{headers:{Authorization:'Bearer '+proof.access_token}})).json();
    assert.equal((await (await t.verify()).json()).access_token,proof.access_token);
    assert.equal(JSON.stringify(restored.plan),t.plan());assert.equal(t.state.mail.length,1);
    assert.equal(t.db.prepare('SELECT pending_plan_json FROM live_orders').first().pending_plan_json,null);
    assert(!t.state.mail[0].body.includes(proof.access_token));
  });
}
for(const mutation of [{amount:9800},{order_id:'order_different'},{currency:'USD'},{amount_refunded:9900},{id:'pay_different'}]){
  test('reject mismatched capture '+JSON.stringify(mutation),async()=>{
    const t=setup();await t.start();Object.assign(t.state.payment,mutation);
    assert.equal((await t.webhook()).status,409);assert(!t.plan());assert.equal(t.state.mail.length,0);
  });
}
test('refund policy and a pre-capture dispute govern access',async()=>{
  for(const [kind,refunded,partialOptIn,blocked] of [['payment.dispute.created',0,false,true],
    ['refund.processed',400,false,false],['refund.processed',400,true,true],['payment.refunded',9900,false,true]]){
    const t=setup();await t.start();t.state.payment.amount_refunded=refunded;
    t.env.REVOKE_ON_PARTIAL_REFUND=String(partialOptIn);await t.webhook(kind,'evt_reversal0001');
    const capture=await t.webhook();
    assert.equal(capture.status,blocked?409:200);assert.equal(Boolean(t.plan()),!blocked);
  }
});
test('an existing code survives a partial refund, then stops on a full refund without sending more mail',async()=>{
  const t=setup();await t.start();
  const {access_token}=await (await t.verify()).json();
  await t.finalize(access_token);
  const read=()=>t.request('/api/plans/me',{headers:{Authorization:'Bearer '+access_token}});
  assert.equal((await read()).status,200);
  const original=t.plan();
  t.state.payment.amount_refunded=2500;
  t.state.payment.refund_status='partial';
  assert.equal((await t.webhook('refund.processed','evt_partial_refund')).status,200);
  assert.equal(JSON.stringify((await (await read()).json()).plan),original);
  t.state.payment.amount_refunded=9900;
  t.state.payment.status='refunded';t.state.payment.refund_status='full';
  assert.equal((await t.webhook('refund.processed','evt_final_refund')).status,200);
  assert.equal((await t.webhook('payment.refunded','evt_payment_refund')).status,200);
  assert.equal((await read()).status,401);
  assert.equal((await t.post('/api/admin/resend-email',{order_id:order},t.env.ADMIN_TOKEN)).status,409);
  await t.webhook('order.paid','evt_late_confirmation');
  t.state.now+=15*60000;await t.tick();
  assert.equal((await read()).status,401);assert.equal(t.state.mail.length,1);
});
test('a full refund cancels queued email after closing the checkout tab',async()=>{
  const t=setup();await t.start();t.state.quota=0;
  assert.equal((await t.webhook()).status,200);
  assert(t.plan());assert.equal(t.state.mail.length,0);
  t.state.payment.amount_refunded=9900;
  assert.equal((await t.webhook('payment.refunded','evt_refunded_in_queue')).status,200);
  t.state.quota=10;t.state.now+=15*60000;await t.tick();
  assert.equal(t.state.mail.length,0);
});
test('cron reconciles missing webhook, finishes interrupted verify and purges expired unpaid data',async()=>{
  const t=setup();await t.start();await t.tick();assert(!t.plan());
  t.state.now+=11*60000;t.state.quota=0;await t.tick();assert(t.plan());assert.equal(t.state.mail.length,0);
  t.state.now+=15*60000;t.state.quota=10;await t.tick();await t.tick();assert.equal(t.state.mail.length,1);
  const interrupted=setup();await interrupted.start();await interrupted.verify();await interrupted.tick();
  assert(interrupted.plan());assert.equal(interrupted.state.mail.length,1);
  const old=setup();await old.start();old.state.now+=8*86400000;await old.tick();
  assert.equal(old.db.prepare('SELECT pending_plan_json FROM live_orders').first().pending_plan_json,null);
  assert(!old.plan());assert(!old.state.providerCalls.some(u=>u.endsWith('/payments')));
});
test('queued test deliveries respect a change of test inbox',async()=>{
  const t=setup();await t.start();t.state.quota=0;await t.webhook();
  assert.equal(t.state.mail.length,0);
  const original=t.env.TEST_RECIPIENT_EMAIL;
  t.env.TEST_RECIPIENT_EMAIL='new@example.com';t.state.quota=5;
  const calls=t.state.providerCalls.length;
  t.state.now+=15*60000;await t.tick();
  assert.equal(t.state.mail.length,0);
  assert.equal(t.state.providerCalls.length,calls);
  t.env.TEST_RECIPIENT_EMAIL=original;t.state.now+=15*60000;await t.tick();
  assert.equal(t.state.mail.length,1);
  assert.equal(t.state.mail[0].to,original);
});
test('seven-day cleanup runs during credential outages and preserves purchased plans',async()=>{
  const unpaid=setup(),paid=setup();
  await unpaid.start();await paid.start();await paid.webhook();
  const original=paid.plan();
  assert(original);
  for(const t of [unpaid,paid]){
    const snapshot=()=>t.db.prepare('SELECT pending_plan_json FROM live_orders').first().pending_plan_json;
    const calls=t.state.providerCalls.length;
    delete t.env.RAZORPAY_WEBHOOK_SECRET;
    t.state.now+=7*86400000-1;await t.tick();
    if(t===unpaid)assert(snapshot());
    else{assert.equal(snapshot(),null);assert.equal(t.plan(),original);}
    t.state.now++;await t.tick();await t.tick();
    assert.equal(t.state.providerCalls.length,calls);
    if(t===unpaid)assert.equal(snapshot(),null);
    else assert.equal(t.plan(),original);
  }
});
test('support resend requires bearer, is throttled, refuses revoked orders and uses a new signed delivery generation',async()=>{
  const t=setup();await t.start();await t.webhook();
  const send=(token,body={order_id:order})=>t.post('/api/admin/resend-email',body,token);
  assert.equal((await send('incorrect')).status,401);
  assert.equal((await send(t.env.ADMIN_TOKEN,{order_id:order,email:'bad'})).status,400);
  t.state.quota=0;assert.equal((await send(t.env.ADMIN_TOKEN)).status,202);
  t.state.now+=15*60000;t.state.quota=10;await t.tick();assert.equal(t.state.mail.length,2);
  assert.deepEqual(t.state.mail[0].attachments[0],t.state.mail[1].attachments[0]);
  t.env.TEST_RECIPIENT_EMAIL='corrected@example.com';
  assert.equal((await send(t.env.ADMIN_TOKEN,{order_id:order,email:'corrected@example.com'})).status,200);
  assert.equal(t.state.mail.at(-1).to,'corrected@example.com');
  await t.webhook('payment.dispute.created','evt_dispute00001');assert.equal((await send(t.env.ADMIN_TOKEN)).status,409);
  let result;for(let i=0;i<21;i++)result=await send('bad');
  assert.equal(result.status,429);
});

for(const drop of [null,'/api/orders/verify','/api/plans/finalize']){
test('browser recovers the same PDF and code with one charge and email, lost response '+drop,async()=>{
  const t=setup(),nodes=new Map();
  function element(key){
    if(!nodes.has(key))nodes.set(key,{
      querySelector:element,addEventListener(event,callback){this[event]=callback;}
    });
    return nodes.get(key);
  }
  let checkout,download,failed,challenge,dropped=false;
  const calls=[];
  const events={};
  let copied;
  const window={LEAN_LIVE_CHECKOUT:true,LEAN_LIVE_CONFIG:{mode:'test',apiBase:'https://'+t.env.EXPECTED_WORKER_HOSTNAME,
    turnstileSiteKey:t.env.TURNSTILE_SITE_KEY},LeanPlanPersonalizer:Personalizer,LeanPlanDetails:Details,
    addEventListener:(name,fn)=>{events[name]=fn;},
    document:{hidden:true,addEventListener:(name,fn)=>{events[name]=fn;}},
    turnstile:{render:(_,opts)=>{challenge=opts;return 0;},getResponse:()=>'XXXX.DUMMY.TOKEN.XXXX'},
    Razorpay:class {constructor(options){checkout=options;} on(_,f){failed=f;} open(){}},
    LeanPlanPDF:{download:plan=>{download=Buffer.from(Pdf.exportDocument(plan));}}};
  const flow=readFileSync(new URL('../../../dist/live-payment-flow.js',import.meta.url),'utf8');
  vm.runInNewContext(flow,{window,navigator:{clipboard:{writeText:async value=>{copied=value;}}},fetch:async(url,options)=>{
    assert.equal(options.redirect,'error');
    const path=new URL(url).pathname;calls.push(path);
    const result=await t.request(path,options);
    if(path===drop&&!dropped){dropped=true;throw Error('lost response');}
    return result;
  }});
  window.LeanPurchaseLive.start(element('result'),answers);
  assert(element('result').innerHTML.includes('data-pay-email'));
  element('[data-pay-email]').value=element('[data-pay-email-confirm]').value=t.env.TEST_RECIPIENT_EMAIL;
  await element('[data-pay-pay]').click();
  assert.equal(calls.length,0);
  element('[data-pay-consent]').checked=true;
  await element('[data-pay-pay]').click();
  assert.equal(calls.length,0);
  element('[data-pay-ack]').checked=true;
  await element('[data-pay-pay]').click();
  assert.equal(checkout.key,t.env.RAZORPAY_KEY_ID);assert.equal(checkout.amount,9900);
  await checkout.handler({razorpay_payment_id:pay,razorpay_order_id:order,
    razorpay_signature:hmac(order+'|'+pay,t.env.RAZORPAY_KEY_SECRET)});
  if(drop){
    assert(dropped);
    failed();checkout.modal.ondismiss();challenge['expired-callback']();
    assert.match(element('[data-pay-status]').textContent,/Do not pay again/);
    assert.equal(element('[data-pay-retry]').hidden,false);
    assert.equal(element('[data-pay-pay]').disabled,true);
    await element('[data-pay-pay]').click();
    await Promise.all([element('[data-pay-confirm]').click(),element('[data-pay-confirm]').click()]);
  }
  assert.equal(element('[data-pay-retry]').hidden,true);
  assert.equal(calls.filter(p=>p==='/api/orders').length,1);
  for(const path of ['/api/orders/verify','/api/plans/finalize'])
    assert.equal(calls.filter(p=>p===path).length,drop===path?2:1);
  assert.equal(t.state.mail.length,1);
  const field=element('[data-pay-code]'),toggle=element('[data-pay-show]');
  assert.equal(field.value,'');
  await element('[data-pay-copy]').click();
  assert.match(copied,/^[0-9a-f]{64}$/);
  assert.equal(field.value,'');
  toggle.click();assert.equal(field.value,copied);
  toggle.click();assert.equal(field.value,'');
  toggle.click();events.visibilitychange();assert.equal(field.value,'');
  toggle.click();
  await element('[data-pay-recheck]').click();
  assert.equal(field.value,'');
  await element('[data-pay-pdf]').click();
  assert.deepEqual(download,t.state.mail[0].attachments[0]);
  toggle.click();
  const pending=element('[data-pay-recheck]').click();
  if(drop)events.pagehide();
  else element('#back-to-profile').click();
  await pending;
  toggle.click();
  assert.equal(field.value,'');
  assert.equal(element('[data-pay-email]').value,'');
  assert.equal(element('result').innerHTML,'');
});
}
test('unrelated capture is acknowledged without fulfilment',async()=>{
  const t=setup();assert.equal((await t.webhook()).status,200);
  assert(!t.plan());assert(!t.state.providerCalls.length);
});
test('a failed save retains the temporary plan until the same order can be completed',async()=>{
  const t=setup();await t.start();
  const pending=()=>t.db.prepare('SELECT pending_plan_json FROM live_orders').first().pending_plan_json;
  const snapshot=pending();assert(snapshot);
  t.db.db.exec("CREATE TRIGGER fail_save BEFORE INSERT ON live_plans BEGIN SELECT RAISE(ABORT,'write failed'); END");
  assert.equal((await t.webhook()).status,503);
  assert.equal(pending(),snapshot);assert(!t.plan());assert.equal(t.state.mail.length,0);
  t.db.db.exec('DROP TRIGGER fail_save');
  assert.equal((await t.webhook()).status,200);
  assert.equal(t.plan(),snapshot);assert.equal(pending(),null);assert.equal(t.state.mail.length,1);
});
test('interrupted checkout releases its temporary copy during scheduled recovery',async()=>{
  const t=setup();await t.start();await t.verify();
  const snapshot=t.db.prepare('SELECT pending_plan_json FROM live_orders').first().pending_plan_json;
  assert(snapshot);await t.tick();
  assert.equal(t.plan(),snapshot);
  assert.equal(t.db.prepare('SELECT pending_plan_json FROM live_orders').first().pending_plan_json,null);
});
test('a pre-migration verified order can finalize against its original profile digest',async()=>{
  const t=setup();await t.start();
  t.db.prepare('UPDATE live_orders SET pending_plan_json=NULL').run();
  const {access_token}=await (await t.verify()).json();await t.finalize(access_token);
  assert(t.plan());assert.equal(t.state.mail.length,1);
});

import {times,questions,followUps,coachBrief,bookingOpen} from '../coaching.mjs';
function coaching(){
  const f=setup(),{env,state,script,request,post}=f;
  const events=new Map();
  env.TEST_RECIPIENT_EMAIL=testConfig.vars.TEST_RECIPIENT_EMAIL;
  state.now=Date.parse('2026-12-18T00:00:00+05:30');
  state.payment.amount=49900;
  script.Utilities.computeDigest=(_,id)=>Array.from(Buffer.from(hmac(id,'session'),'hex'));
  script.Utilities.DigestAlgorithm={SHA_256:'sha'};
  script.Utilities.formatDate=()=> 'Fri, 18 Dec 2026, 6:00 AM';
  script.Calendar={Events:{
    insert:(data,calendar,opts)=>{
      if(events.has(data.id))throw Error('duplicate');
      if(calendar!=='primary'||opts.conferenceDataVersion!==1)throw Error('calendar');
      events.set(data.id,{...data,hangoutLink:'https://meet.google.com/abc-mock-xyz'});
      return events.get(data.id);
    },get:(_,id)=>events.get(id),remove:(_,id)=>events.delete(id)
  }};
  const slots=()=>request('/api/coaching/slots');
  const input={email:env.TEST_RECIPIENT_EMAIL,slot:times(state.now)[0],answers:questions.map(q=>q[1]),
    consent:true,acknowledgement:'C02',turnstileToken:'XXXX.DUMMY.TOKEN.XXXX'};
  return {...f,events,slots,input,book:(changes={})=>post('/api/coaching/orders',{...input,...changes}),
    check:(sig=hmac(order+'|'+pay,env.RAZORPAY_KEY_SECRET))=>post('/api/coaching/verify',{
      razorpay_payment_id:pay,razorpay_order_id:order,razorpay_signature:sig})};
}
test('coaching lists eight IST hours every day, respects notice, exclusions, origin and the pause switch',async()=>{
  const {slots,db,input,state,env,request,book}=coaching();
  const list=await (await slots()).json();
  assert.equal(list.slots.length,112);
  assert.equal(list.questions.length,10);
  assert.deepEqual(list.followUps,followUps);
  assert.equal(list.serverNow,state.now);
  assert.equal(list.noticeMs,86400000);
  for(let i=0;i<14;i++)assert.deepEqual(list.slots.slice(i*8,i*8+8).map(ms=>(ms-state.now)/3600000-24*(i+1)),[6,7,10,11,15,16,19,20]);
  db.prepare('INSERT INTO coaching_blackouts(slot) VALUES (?)').bind(input.slot).run();
  assert(!(await (await slots()).json()).slots.includes(input.slot));
  assert.equal((await book()).status,409);
  state.now=input.slot+1;
  assert.equal((await (await slots()).json()).slots[0],input.slot+25*3600000);
  assert.equal((await request('/api/coaching/slots',{headers:{Origin:'https://example.com'}})).status,403);
  env.COACHING_ENABLED='paused';
  assert.equal((await slots()).status,503);
  assert.equal((await book()).status,503);
});
test('exactly 24 hours closes the slot, including across midnight, month and year boundaries',async()=>{
  const cutoff=Date.parse('2026-12-31T17:00:00+05:30'),day=86400000;
  assert(bookingOpen(cutoff+day,cutoff-300000));
  assert(bookingOpen(cutoff+day,cutoff-1));
  assert(!bookingOpen(cutoff+day,cutoff));
  assert(!bookingOpen(cutoff+day,cutoff+1));
  const {state,slots,book,db}=coaching();
  for(const hour of [6,7,10,11,15,16,19,20]){
    const slot=cutoff+day+(hour-17)*3600000;
    state.now=slot-day-1;
    assert((await (await slots()).json()).slots.includes(slot));
    state.now++;
    assert(!(await (await slots()).json()).slots.includes(slot));
    assert.equal((await book({slot})).status,400);
    state.now++;
    assert.equal((await book({slot})).status,400);
  }
  assert.equal(db.prepare('SELECT count(*) n FROM coaching_bookings').first().n,0);
});
test('the hold ends at cutoff, and late captured payments go to support without a meeting',async()=>{
  const {book,input,db,state,check,events,tick}=coaching();
  const deadline=input.slot-86400000;
  state.now=deadline-300000;
  const order=await (await book()).json();
  assert.equal(order.expires,deadline);
  assert.equal(order.serverNow,state.now);
  assert.equal(db.prepare('SELECT expires FROM coaching_bookings').first().expires,deadline);
  state.now=deadline;
  assert.equal((await (await check()).json()).state,'review');
  assert.equal(events.size,0);
  assert(!state.mail[0].body.includes('meet.google.com'));
  await tick();
  assert.equal(events.size,0);
});
test('verification just before the deadline stays confirmed, late scheduled verification needs review',async()=>{
  for(const early of [true,false]){
    const {book,input,state,check,events,tick}=coaching();
    await book();
    state.now=input.slot-86400000-1;
    if(early)assert.equal((await (await check()).json()).state,'confirmed');
    state.now+=60000;
    await tick();
    assert.equal((await (await check()).json()).state,early?'confirmed':'review');
    assert.equal(events.size,early?1:0);
  }
});
test('a cutoff reached during verification or order creation never opens checkout',async()=>{
  for(const step of ['challengeResponse','orderResponse']){
    const {book,state,input,db}=coaching();
    state.now=input.slot-86400000-1000;
    state[step]=()=>{
      state.now+=1000;
      return Response.json(step==='challengeResponse'?{success:true,hostname:'example.com'}:
        {id:order,amount:49900,currency:'INR',receipt:db.prepare('SELECT receipt FROM coaching_bookings').first().receipt});
    };
    const response=await book();
    assert.equal(response.status,409);
    assert.equal((await response.json()).error,'booking_closed');
    assert.equal(db.prepare('SELECT count(*) n FROM coaching_bookings').first().n,0);
  }
});
test('invalid answers, date, consent, email and challenge cannot reserve an hour',async()=>{
  const {book,input,db}=coaching();
  for(const invalid of [{answers:[]},{answers:[...input.answers.slice(1),'custom']},{consent:false},
      {slot:input.slot+500},{email:'other@example.com'},{turnstileToken:''}]){
    assert([400,403].includes((await book(invalid)).status));
  }
  assert.equal(db.prepare('SELECT COUNT(*) n FROM coaching_bookings').first().n,0);
});
test('one reservation wins, server sets ₹499 and failed order creation releases the hold',async()=>{
  const {book,state,slots,input}=coaching();
  state.orderResponse=()=>Response.json({error:true},{status:500});
  assert.equal((await book()).status,503);
  state.orderResponse=null;
  const responses=await Promise.all([book({amount:9900}),book()]);
  assert.deepEqual(responses.map(r=>r.status).sort(),[201,409]);
  assert.equal((await responses.find(r=>r.ok).json()).amount,49900);
  assert(!(await (await slots()).json()).slots.includes(input.slot));
  state.now+=12*60000;
  assert((await (await slots()).json()).slots.includes(input.slot));
});
test('signed capture after closing checkout sends one Meet link and one private coach brief, refund releases slot',async()=>{
  const {book,check,events,webhook,slots,state,input,plan}=coaching();
  assert.equal((await book()).status,201);
  assert.equal((await check('0'.repeat(64))).status,403);
  state.payment.amount=9900;
  assert.equal((await (await check()).json()).state,'pending');
  assert.equal(events.size,0);
  state.payment.amount=49900;
  assert.equal((await webhook()).status,200);
  assert.equal((await (await check()).json()).delivered,true);
  assert.equal((await webhook()).status,200);
  assert.equal(events.size,1);
  const event=[...events.values()][0];
  assert.equal(Date.parse(event.start.dateTime),input.slot);
  assert.equal(Date.parse(event.end.dateTime)-input.slot,3600000);
  assert(!JSON.stringify(event).includes(input.answers[0]));
  assert.equal(state.mail.length,2);
  assert.match(state.mail[0].body,/meet\.google\.com/);
  assert.match(state.mail[0].body,/60-minute educational session/);
  assert.doesNotMatch(state.mail[0].body,/certificat|no independently qualified|qualifications/i);
  assert(!state.mail[0].body.includes(input.answers[0]));
  assert(input.answers.every(a=>state.mail[1].body.includes(a)));
  assert(!plan());
  state.payment.amount_refunded=49900;
  assert.equal((await webhook('refund.processed','evt_refund000001')).status,200);
  assert.equal(events.size,0);
  assert.equal((await (await check()).json()).state,'cancelled');
  assert((await (await slots()).json()).slots.includes(input.slot));
});
test('missed webhook reconciles, retries mail with same event, then removes old answers',async()=>{
  const {book,events,tick,state,db,script}=coaching();
  await book();state.now+=15*60000;
  const send=script.MailApp.sendEmail;
  script.MailApp.sendEmail=m=>{if(state.mail.length)throw Error('quota');send(m);};
  await tick();
  assert.equal(state.mail.length,1);
  script.MailApp.sendEmail=send;
  state.now+=15*60000;await tick();
  assert.equal(events.size,1);
  assert.equal(state.mail.length,2);
  state.now+=32*86400000;await tick();
  assert.equal(db.prepare('SELECT answers FROM coaching_bookings').first().answers,null);
});
test('new bookings require ten answers and a follow-up matching the selected goal',async()=>{
  const {book,input,db}=coaching();
  for(const answers of [input.answers.slice(0,5),input.answers.slice(0,9),[...input.answers,'extra'],
    ['Improve endurance',...input.answers.slice(1)],['__proto__',...input.answers.slice(1)]]){
    assert.equal((await book({answers})).status,400);
  }
  assert.equal(db.prepare('SELECT count(*) n FROM coaching_bookings').first().n,0);
});
test('every goal delivers the ten selections only to the coach using the existing signed format',async()=>{
  for(const [goal,follow] of Object.entries(followUps)){
    for(const priority of follow.slice(1)){
      const {book,check,db,state,events}=coaching();
      const longest=q=>q.slice(1).sort((a,b)=>b.length-a.length)[0];
      const answers=[goal,priority,...questions.slice(2).map(longest)];
      const lines=coachBrief(answers);
      assert.equal(lines.length,5);
      assert(lines.every(line=>line.length<80&&/^[\x20-\x7E]+$/.test(line)));
      assert.equal((await book({answers})).status,201);
      assert.deepEqual(JSON.parse(db.prepare('SELECT answers FROM coaching_bookings').first().answers),answers);
      assert.equal((await (await check()).json()).delivered,true);
      assert.equal(state.mail.length,2);
      assert(lines.every(line=>state.mail[1].body.includes(line)));
      assert(answers.every(a=>state.mail[1].body.includes(a)));
      assert(answers.every(a=>!state.mail[0].body.includes(a)&&!JSON.stringify([...events.values()]).includes(a)));
    }
  }
});
test('existing five-answer bookings still send on retry, including old frequency ranges',async()=>{
  const {book,check,state,db,script,input}=coaching();
  const values=['Build muscle','Just starting','1\u20132 days a week','At a gym','Planning my week'];
  const post=script.doPost;
  script.doPost=e=>post({postData:{contents:Buffer.from(e.postData.contents).toString('latin1')}});
  await book();
  db.prepare('UPDATE coaching_bookings SET answers=? WHERE slot=?').bind(JSON.stringify(values),input.slot).run();
  assert.equal((await (await check()).json()).delivered,true);
  assert.match(state.mail[1].body,/1-2 days a week/);
  assert.deepEqual(JSON.parse(db.prepare('SELECT answers FROM coaching_bookings').first().answers),values);
});
test('pending Meet retries the same event and can use a Google video entry point only',async()=>{
  const {book,check,events,tick,state,db,script}=coaching();
  const api=script.Calendar.Events,insert=api.insert;
  api.insert=(...args)=>{
    const event=insert(...args);
    delete event.hangoutLink;
    event.conferenceData.entryPoints=[{entryPointType:'video',uri:'https://example.invalid/bad'},
      {entryPointType:'phone',uri:'https://meet.google.com/abc-badd-abc'}];
    return event;
  };
  script.Utilities.sleep=()=>{};
  await book();
  assert.equal((await (await check()).json()).delivered,false);
  assert.equal(db.prepare('SELECT notified FROM coaching_bookings').first().notified,'pending:meeting_pending');
  assert.equal(state.mail.length,0);
  const event=[...events.values()][0];
  event.conferenceData.entryPoints.push({entryPointType:'video',uri:'https://meet.google.com/abc-good-xyz'});
  state.now+=900000;await tick();
  assert.equal(events.size,1);
  assert.equal(state.mail.length,2);
  assert.match(state.mail[0].body,/abc-good-xyz/);
  assert.equal(db.prepare('SELECT notified FROM coaching_bookings').first().notified,'confirmed');
});
test('only fixed pending codes are retained and the customer sees no provider data',async()=>{
  for(const reason of ['calendar_error','meeting_failed','mail_daily_limit','buyer_mail','coach_mail','unauthorized','unconfirmed']){
    const {script,book,db,check,state}=coaching();
    const fail=()=>{throw Error('private data');};
    if(reason==='calendar_error')script.Calendar.Events.insert=fail;
    if(reason==='meeting_failed')script.Calendar.Events.insert=()=>({conferenceData:{createRequest:{status:{statusCode:'failure'}}}});
    if(reason==='mail_daily_limit')state.quota=0;
    if(reason==='buyer_mail')script.MailApp.sendEmail=fail;
    if(reason==='coach_mail')script.MailApp.sendEmail=()=>{if(state.mail.length)fail();state.mail.push(1);};
    if(reason==='unauthorized')script.validate_=()=>false;
    if(reason==='unconfirmed')script.doPost=()=>({ok:false,error:'private data'});
    await book();
    const result=await (await check()).json();
    assert.deepEqual(Object.keys(result).sort(),['delivered','slot','state']);
    assert.equal(result.delivered,false);
    assert.equal(db.prepare('SELECT notified FROM coaching_bookings').first().notified,'pending:'+reason);
  }
});
test('late payment is flagged for help without double-booking a new customer',async()=>{
  const {book,db,state,check,events,input}=coaching();
  await book();state.now+=13*60000;
  db.prepare("UPDATE coaching_bookings SET state='expired'").run();
  db.prepare("INSERT INTO coaching_bookings(receipt,slot,created,expires,state) VALUES('other',?,?,?,'confirmed')")
    .bind(input.slot,state.now,state.now).run();
  assert.equal((await (await check()).json()).state,'review');
  assert.equal(events.size,0);
  assert.equal(state.mail.length,2);
});
test('V2 stays gated unless explicitly selected in isolated test mode; frozen V2 plan emails and re-downloads unchanged',async()=>{
  const V2=(await import('../../../dist/plan-v2.js')).default;
  const t=setup(),v2={...V2.sample('home'),confirmed:true};
  const body={answers:v2,consent:true,acknowledgement:'P02',email:t.env.TEST_RECIPIENT_EMAIL,turnstileToken:'XXXX.DUMMY.TOKEN.XXXX'};
  assert.equal((await t.post('/api/orders',body)).status,422);
  t.env.V2_TEST_ENABLED='true';
  const status=await (await t.request('/api/status')).json();
  assert.equal(status.activeRulesVersion,V2.version);assert.equal(status.checkoutReady,true);
  assert.equal((await t.post('/api/orders',{...body,answers:{...v2,allergyStatus:'yes'}})).status,422);
  assert.equal((await t.post('/api/orders',{...body,answers})).status,422);
  assert.equal((await t.post('/api/orders',body)).status,201);
  const {access_token}=await (await t.verify()).json();
  // Version gate can be turned off without destroying a frozen, verified test order.
  t.env.V2_TEST_ENABLED='false';
  assert.equal((await t.post('/api/plans/finalize',{answers:{...v2,priority:'cardio'}},access_token)).status,409);
  const response=await t.post('/api/plans/finalize',{answers:v2},access_token);assert.equal(response.status,200);
  const data=await response.json();assert.equal(data.plan.rulesVersion,V2.version);
  assert.equal(data.plan.workout.schedule.length,7);assert.equal(data.plan.food.days.length,7);
  assert.equal(data.plan.details.suitableForSale,false);assert.equal(data.plan.testOrder,order);
  assert.equal(t.state.mail.length,1);assert.equal(data.emailDelivery,'sent');
  const read=await (await t.request('/api/plans/me',{headers:{Authorization:'Bearer '+access_token}})).json();
  assert.deepEqual(read.plan,data.plan);assert.deepEqual(Pdf.exportDocument(read.plan),Pdf.exportDocument(data.plan));
  const again=await (await t.post('/api/plans/finalize',{answers:{...v2,priority:'cardio'}},access_token)).json();
  assert.equal(again.already_finalized,true);assert.deepEqual(again.plan,data.plan);assert.equal(t.state.mail.length,1);
});
