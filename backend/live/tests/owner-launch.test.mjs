import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,writeFileSync,mkdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import vm from 'node:vm';
import {verifyReviewDisclosure,launch,pause,validStatus,releaseCopy,validBooking} from '../../../scripts/owner-launch.mjs';
import {databaseTools,prepareBookings} from '../../../scripts/coaching-db.mjs';
import {TestD1} from './sqlite-d1.mjs';

const cfg='backend/live/wrangler.production.jsonc';
const details='dist/plan-details.js';
const source=new Map([cfg,details,'dist/live-checkout-loader.js','dist/live-checkout.html','dist/start.html',
  'dist/plan-v2.js','dist/plan-v2-schema.js','dist/plan-v2-catalog.js','dist/plan-pdf.js','dist/live-recover.js',
  'dist/live-recover.html','dist/plan-engine.js','dist/personalization-v1.js','backend/live/live-worker.mjs',
  'backend/live/coaching.mjs','backend/live/email-delivery.mjs','backend/payment-core.mjs']
  .map(name=>[name,readFileSync(new URL('../../../'+name,import.meta.url))]));
// Load the actual private bundle with the mocked owner's consent, without
// modifying any tracked review flags or calling external providers.
async function runtime(t,bundle){
  const root=mkdtempSync(join(tmpdir(),'plan-release-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  for(const [name,bytes] of bundle){
    const dest=join(root,name);
    mkdirSync(dirname(dest),{recursive:true});
    writeFileSync(dest,bytes);
  }
  const load=name=>import(pathToFileURL(join(root,name)).href);
  return {createLiveApp:(await load('backend/live/live-worker.mjs')).createLiveApp,
    V2:(await load('dist/plan-v2.js')).default,pdf:(await load('dist/plan-pdf.js')).default};
}
const vars=map=>JSON.parse(map.get(cfg)).vars;
function storageFixture(){
  const {db}=new TestD1(),calls=[];
  db.exec(`DROP TABLE coaching_bookings; DROP TABLE coaching_blackouts;
    INSERT INTO live_orders(order_id,receipt,amount_paise,currency,profile_digest,created_at)
    VALUES ('existing','receipt',9900,'INR','fixture',1);
    INSERT INTO live_plans VALUES ('existing','{}',1)`);
  const sql='backend/live/schema/0004_coaching.sql';
  const source=new Map([cfg,sql].map(name=>[name,readFileSync(new URL('../../../'+name,import.meta.url))]));
  return {source,db,calls,prepare:true,
    ask(){calls.push('ask');return 'PREPARE';},
    backup(){calls.push('backup');},
    query(stmt,count){
      if(stmt.startsWith('SELECT'))return [{results:db.prepare(stmt).all()}];
      assert.equal(count,4);
      calls.push('create');
      db.exec(stmt);
    }
  };
}
test('Cloudflare read timeout retries without replaying a write or leaking output',async()=>{
  const io=storageFixture(),events=[],logs=[];
  const {query}=databaseTools('.','mock',{spawn(_exe,args,opts){
    const sql=args.at(-1);
    assert.equal(args[1],'d1');
    if(sql.startsWith('SELECT')){
      events.push('read');
      if(events.length===1)return {status:1,stderr:'fetch failed private-value'};
      if(events.length===2)assert.match(opts.env.NODE_OPTIONS,/ipv4first/);
      return {status:0,stdout:JSON.stringify([{success:true,results:io.db.prepare(sql).all()}])};
    }
    events.push('write');
    io.db.exec(sql);
    return {status:1,stderr:'fetch failed private-value'};
  },wait:async()=>{},log:m=>logs.push(m)});
  await assert.rejects(prepareBookings({...io,query}),/No automatic retry/);
  assert.deepEqual(events,['read','read','read','write']);
  assert.equal(logs.length,1);
  assert.doesNotMatch(logs[0],/private-value/);
  assert.match(await prepareBookings({...io,query}),/already verified/);
  assert.deepEqual(io.calls,['ask','backup']);
  io.db.close();
});
test('payment checks distinguish connectivity from sign-in and require every setting',async()=>{
  const names=['RAZORPAY_KEY_ID','RAZORPAY_KEY_SECRET','RAZORPAY_WEBHOOK_SECRET','ADMIN_TOKEN',
    'ORDER_RATE_LIMIT_SALT','TURNSTILE_SECRET','EMAIL_BRIDGE_SECRET','EMAIL_WEBAPP_URL'];
  for(const [message,expected,attempts] of [['fetch failed',/another connection/,3],
    ['Authentication error [code: 10000]',/sign-in/,1],['Forbidden',/Access denied/,1],
    ['',/Missing a live setting/,1]]){
    let calls=0;
    const tools=databaseTools('.','mock',{spawn(_exe,args){
      assert.deepEqual(args.slice(1,3),['secret','list']);
      calls++;
      return message?{status:1,stderr:message}:{status:0,stdout:JSON.stringify(names.slice(1).map(name=>({name})))};
    },wait:async()=>{},log(){}});
    await assert.rejects(tools.verifySettings(),expected);
    assert.equal(calls,attempts);
  }
  await databaseTools('.','mock',{spawn:()=>({status:0,stdout:JSON.stringify(names.map(name=>({name})))})}).verifySettings();
});
test('owner setup backs up before creating storage and preserves orders on repeat',async()=>{
  const io=storageFixture();
  assert.match(await prepareBookings(io),/STORAGE READY/);
  assert.match(await prepareBookings(io),/already verified/);
  assert.match(await prepareBookings({...io,prepare:false}),/already verified/);
  assert.deepEqual(io.calls,['ask','backup','create']);
  assert.equal(io.db.prepare('SELECT order_id FROM live_plans').get().order_id,'existing');
  assert.equal(io.db.prepare('SELECT count(*) n FROM coaching_bookings').get().n,0);
  io.db.close();
});
test('no setup on missing consent, backup failure, wrong target or partial storage',async()=>{
  const io=storageFixture();
  await assert.rejects(prepareBookings({...io,prepare:false}),/missing/);
  assert.match(await prepareBookings({...io,ask:()=>''}),/Stopped/);
  await assert.rejects(prepareBookings({...io,backup(){throw Error('backup failed');}}),/backup failed/);
  const wrong=new Map(io.source);
  wrong.set(cfg,wrong.get(cfg).toString().replace('leanislaw-orders-live','leanislaw-orders-test'));
  await assert.rejects(prepareBookings({...io,source:wrong}),/target/);
  io.db.exec('CREATE TABLE coaching_blackouts(slot INTEGER PRIMARY KEY)');
  await assert.rejects(prepareBookings(io),/incomplete/);
  assert.deepEqual(io.calls,['ask']);
  io.db.close();
});
test('only the owner-confirmed release passes the review check, never a draft or mismatched bundle',async()=>{
  assert.throws(()=>verifyReviewDisclosure(source),/review confirmation/);
  const io=fixture();
  await launch(io);
  const confirmed=io.releases.at(-1);
  verifyReviewDisclosure(confirmed);
  for(const key of [cfg,'dist/plan-v2.js']){
    const inconsistent=new Map(confirmed);
    inconsistent.set(key,source.get(key));
    assert.throws(()=>verifyReviewDisclosure(inconsistent),/review confirmation/);
  }
  assert.throws(()=>releaseCopy(source,{...io.answers,CONTENT_REVIEW_APPROVED:false}),/incomplete/);
});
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
test('mock owner release uses identical reviewed content for checkout and delivery, preserves source and can pause',async t=>{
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
  assert.deepEqual(live.get('dist/plan-v2.js'),site.get('dist/plan-v2.js'));
  assert.match(source.get('dist/plan-v2.js').toString(),/PROFESSIONALLY_REVIEWED=false/);
  const {createLiveApp}=await runtime(t,live);
  const app=createLiveApp({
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
    if(phase==='open'){
      const data=await availability.json();
      assert(validBooking(data,'live'));
      for(const change of [{mode:'test'},{amount:9900},{questions:data.questions.slice(0,5)},
        {followUps:{}},{noticeMs:3600000},{slots:[data.serverNow+86400000]}]){
        assert(!validBooking({...data,...change},'live'));
      }
    }
    assert(validStatus(status,phase),phase+' '+status.missingGates);
    assert(!validStatus({...status,amountPaise:1},phase));
    assert(!validStatus({...status,mode:'test'},phase));
    assert(!validStatus({...status,gates:{...status.gates,DB_SCHEMA:false}},phase));
    if(phase==='open'){
      assert(!validStatus(status,'initial'));
      assert(!validStatus({...status,activeRulesVersion:'1.1.0-review'},'open'));
      assert(!validStatus({...status,activeRulesVersion:undefined},'open'));
    }
  }
  assert.equal(db.prepare('SELECT count(*) n FROM live_orders').first().n,0);
  await pause(io,io.answers);
  assert.deepEqual(io.calls.slice(-2),['api false','stop']);
});
test('only the owner-opened fixture accepts a simulated INR 99 order with the reviewed generator',async t=>{
  const io=fixture();
  await launch(io);
  const [paused,,live]=io.releases;
  const {createLiveApp,V2,pdf}=await runtime(t,live);
  const db=new TestD1(),providers=[];
  const app=createLiveApp({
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
    const answers={...V2.sample('home'),confirmed:true};
    return app.fetch(new Request('https://'+env.EXPECTED_WORKER_HOSTNAME+'/api/orders',{
      method:'POST',headers:{Origin:env.PUBLIC_ORIGIN,'Content-Type':'application/json','cf-connecting-ip':'192.0.2.1'},
      body:JSON.stringify({answers,email:'buyer@example.com',consent:true,acknowledgement:'P02',turnstileToken:'mock-turnstile-token'})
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
  assert.equal(saved.profileSummary.length,9); // Step 10 is confirmation.
  assert.equal(saved.profileSummary[1].title,'Fitness goals');
  const bytes=Buffer.from(pdf.exportDocument(saved)).toString('latin1');
  assert.match(bytes,/PERSONALISED PURCHASE/);
  assert.doesNotMatch(bytes,/FOR REVIEW ONLY|needs dietitian review|DEVELOPMENT PREVIEW/);
  assert(!saved.testOrder);
});

test('paid checkout loads V2 only and closes on stale API responses',async()=>{
  const io=fixture();
  await launch(io);
  const bundle=io.releases.at(-1);
  const loader=bundle.get('dist/live-checkout-loader.js').toString();
  for(const activeRulesVersion of [undefined,'1.1.0-review',vars(bundle).APPROVED_RULES_VERSION]){
    const loaded=[],gate={querySelector:()=>({})},workspace={};
    const window={LeanPaymentSite:{mode:'live',api:'https://mock.invalid'}};
    const context=vm.createContext({window,document:{
      getElementById:id=>id==='live-checkout-gate'?gate:workspace,
      createElement:()=>({}),head:{appendChild(script){
        const name=script.src.split('?')[0];
        loaded.push(name);
        if(name.startsWith('plan-v2-')||name==='plan-v2.js')
          vm.runInContext(bundle.get('dist/'+name).toString(),context);
        script.onload();
      }}
    },fetch:async()=>Response.json({checkoutReady:true,activeRulesVersion,mode:'live',
      amountPaise:9900,currency:'INR',turnstileSiteKey:'mock-allowed-key'})});
    context.window=context;
    context.LeanPaymentSite=window.LeanPaymentSite;
    await vm.runInContext(loader,context);
    assert(!loaded.includes('app.js'));
    const current=activeRulesVersion===vars(bundle).APPROVED_RULES_VERSION;
    assert.equal(loaded.includes('app-v2.js'),current);
    assert.equal(gate.hidden,current);
    if(current)assert.equal(context.LeanV2Schema.topics.length,10);
  }
});
