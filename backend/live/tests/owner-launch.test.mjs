import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {launch,pause,validStatus,releaseCopy} from '../../../scripts/owner-launch.mjs';
import {createLiveApp} from '../live-worker.mjs';
import Personalizer from '../../../dist/personalization-v1.js';
import {TestD1} from './sqlite-d1.mjs';

const cfg='backend/live/wrangler.production.jsonc';
const details='dist/plan-details.js';
const source=new Map([cfg,details,'dist/live-checkout-loader.js','dist/live-checkout.html','dist/start.html']
  .map(name=>[name,readFileSync(new URL('../../../'+name,import.meta.url))]));
const vars=map=>JSON.parse(map.get(cfg)).vars;
function fixture(answers=['YES','YES','YES','YES','YES','OPEN BOTH']){
  const calls=[],releases=[];
  return {source,calls,releases,log(){},preflight(){calls.push('preflight');},
    ask(){return answers.shift();},
    remember(a){this.answers=a;calls.push('confirmed');},
    deploy(map,part){calls.push(part+' '+vars(map).LIVE_PAYMENTS_ENABLED);releases.push(map);},
    verify(map,phase){calls.push(phase);if(this.failure===phase)throw Error('unavailable');}};
}
test('a missing review or a failed preflight never publishes a release',async()=>{
  for(let i=0;i<5;i++){
    const answers=Array(5).fill('YES');answers[i]='';
    const io=fixture(answers);
    await launch(io);
    assert.deepEqual(io.calls,['preflight']);
  }
  const io=fixture();
  io.preflight=()=>{throw Error('not ready');};
  await assert.rejects(launch(io),/not ready/);
  assert.equal(io.releases.length,0);
  assert.throws(()=>releaseCopy(source,{}),/incomplete/);
});
test('an incomplete site check or an ordinary yes at the last question leaves sales paused',async()=>{
  const legacy=fixture([...Array(5).fill('YES'),'OPEN 99']);
  assert.equal(await launch(legacy),'Sales are paused.');
  const io=fixture(Array(6).fill('YES'));
  await launch(io);
  assert.deepEqual(io.calls,['preflight','confirmed','api false','site false','paused']);
  const failing=fixture();failing.failure='paused';
  await assert.rejects(launch(failing),/unavailable/);
  assert.deepEqual(failing.calls,io.calls);
});
test('final verification failure pauses sales again and reports a failed pause',async()=>{
  const io=fixture();io.failure='open';
  assert.match(await launch(io),/paused again/);
  assert.deepEqual(io.calls.slice(-4),['api true','open','api false','stop']);
  assert.equal(vars(io.releases.at(-1)).EMAIL_DELIVERY_READY,'true');
  io.failure='stop';
  await assert.rejects(pause(io,io.answers),/PAUSE NOT VERIFIED/);
});
test('mock owner release uses identical reviewed content for checkout and delivery, preserves source and can pause',async()=>{
  const io=fixture();
  await launch(io);
  assert.deepEqual(io.calls,['preflight','confirmed','api false','site false','paused','api true','open']);
  const [paused,site,live]=io.releases;
  assert.equal(vars(live).COACHING_ENABLED,'true');
  assert.equal(vars(source).COACHING_ENABLED,'false');
  assert.equal(vars(source).LIVE_PAYMENTS_ENABLED,'false');
  assert.equal(vars(source).APPROVED_RULES_VERSION,'NO_APPROVED_MODEL_YET');
  assert.match(source.get(details).toString(),/suitableForSale:false/);
  assert.equal(vars(paused).LIVE_PAYMENTS_ENABLED,'false');
  assert.deepEqual(vars(live),{...vars(paused),LIVE_PAYMENTS_ENABLED:'true'});
  assert.deepEqual(live.get(details),site.get(details));
  assert.match(site.get('dist/live-checkout-loader.js').toString(),/plan-details.js\?v=release-1.1.0/);
  const context={};
  vm.runInNewContext(live.get(details).toString(),context);
  const app=createLiveApp({build:a=>context.LeanPlanDetails.enrich(Personalizer.build(a)),
    fetcher(){throw Error('No provider calls allowed');}});
  const db=new TestD1();
  for(const [build,phase] of [[source,'initial'],[paused,'paused'],[live,'open']]){
    const env={...vars(build),DB:db,RAZORPAY_KEY_ID:'rzp_live_mock',RAZORPAY_KEY_SECRET:'mock',
      RAZORPAY_WEBHOOK_SECRET:'mock',TURNSTILE_SECRET:'mock',ORDER_RATE_LIMIT_SALT:'a'.repeat(32),
      EMAIL_BRIDGE_SECRET:'b'.repeat(32),EMAIL_WEBAPP_URL:'https://script.google.com/macros/s/mock1234567890123/exec'};
    const res=await app.fetch(new Request('https://'+env.EXPECTED_WORKER_HOSTNAME+'/api/status',
      {headers:{Origin:env.PUBLIC_ORIGIN}}),env);
    const status=await res.json();
    const availability=await app.fetch(new Request('https://'+env.EXPECTED_WORKER_HOSTNAME+'/api/coaching/slots',
      {headers:{Origin:env.PUBLIC_ORIGIN}}),env);
    assert.equal(availability.status,phase==='open'?200:503);
    if(phase==='open')assert.equal((await availability.json()).amount,49900);
    assert(validStatus(status,phase),phase+' '+status.missingGates);
    assert(!validStatus({...status,amountPaise:1},phase));
    assert(!validStatus({...status,mode:'test'},phase));
    assert(!validStatus({...status,gates:{...status.gates,DB_SCHEMA:false}},phase));
    if(phase==='open')assert(!validStatus(status,'initial'));
  }
  assert.equal(db.prepare('SELECT count(*) n FROM live_orders').first().n,0);
  await pause(io,io.answers);
  assert.deepEqual(io.calls.slice(-2),['api false','stop']);
});
test('only the owner-opened fixture accepts a simulated INR 99 order with the reviewed generator',async()=>{
  const io=fixture();
  await launch(io);
  const [paused,,live]=io.releases;
  const context={};
  vm.runInNewContext(live.get(details).toString(),context);
  const db=new TestD1(),providers=[];
  const app=createLiveApp({
    build:answers=>context.LeanPlanDetails.enrich(Personalizer.build(answers)),
    fetcher:async(url,options)=>{
      providers.push(url);
      if(url.endsWith('/siteverify'))return Response.json({success:true,action:'lean_checkout',
        hostname:vars(live).TURNSTILE_EXPECTED_HOSTNAME});
      assert.equal(url,'https://api.razorpay.com/v1/orders');
      return Response.json({id:'order_mock123456789',...JSON.parse(options.body)});
    }
  });
  async function order(bundle){
    const env={...vars(bundle),DB:db,RAZORPAY_KEY_ID:'rzp_live_mock',RAZORPAY_KEY_SECRET:'mock',
      RAZORPAY_WEBHOOK_SECRET:'mock',TURNSTILE_SECRET:'mock',ORDER_RATE_LIMIT_SALT:'a'.repeat(32),
      EMAIL_BRIDGE_SECRET:'b'.repeat(32),EMAIL_WEBAPP_URL:'https://script.google.com/macros/s/mock1234567890123/exec'};
    const answers={age:30,limitations:'none',height:170,weight:70,goal:'muscle',experience:'some',
      days:3,minutes:30,equipment:'dumbbells',equipmentOther:'',activity:'mixed',diet:'vegetarian',
      allergyStatus:'none',allergies:'',avoid:'',prep:'20',budget:250,obstacle:'consistency'};
    return app.fetch(new Request('https://'+env.EXPECTED_WORKER_HOSTNAME+'/api/orders',{
      method:'POST',headers:{Origin:env.PUBLIC_ORIGIN,'Content-Type':'application/json','cf-connecting-ip':'192.0.2.1'},
      body:JSON.stringify({answers,email:'buyer@example.com',consent:true,turnstileToken:'mock-turnstile-token'})
    }),env);
  }
  assert.equal((await order(paused)).status,503);
  assert.equal(providers.length,0);
  const res=await order(live);
  assert.equal(res.status,201);
  const data=await res.json();
  assert.equal(data.amount,9900);assert.equal(data.currency,'INR');
  const saved=JSON.parse(db.prepare('SELECT pending_plan_json FROM live_orders').first().pending_plan_json);
  assert.equal(saved.details.suitableForSale,true);
  assert.equal(saved.rulesVersion,vars(live).APPROVED_RULES_VERSION);
  assert(!saved.testOrder);
});
