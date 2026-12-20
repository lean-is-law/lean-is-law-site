// Publish only the isolated V2 test pair. Never run migrations or create orders.
import {execFileSync} from 'node:child_process';
import {readFileSync,existsSync,mkdtempSync,rmSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
import {setTimeout as sleep} from 'node:timers/promises';
import assert from 'node:assert/strict';
import V2 from '../dist/plan-v2.js';
const dir=fileURLToPath(new URL('../',import.meta.url));
const cli=resolve(dir,'../Tools/cloudflare/node_modules/wrangler/bin/wrangler.js');
const web='backend/wrangler.staging.jsonc',service='backend/live/wrangler.payments-test.jsonc';
const site='https://leanislaw-staging.therealaarkay.workers.dev';
const api='https://leanislaw-payments-test.therealaarkay.workers.dev';
const cfg=name=>JSON.parse(readFileSync(join(dir,name),'utf8'));
const config=cfg(service),assets=cfg(web);
assert.equal(assets.name,'leanislaw-staging');
assert.equal(config.name,'leanislaw-payments-test');
assert.equal(config.vars.PAYMENT_MODE,'test');
assert.equal(config.vars.COACHING_ENABLED,'true');
assert.equal(config.vars.PUBLIC_ORIGIN,site);
assert.equal(config.vars.EXPECTED_WORKER_HOSTNAME,new URL(api).hostname);
assert.deepEqual([assets,config].map(c=>c.d1_databases.map(x=>x.database_name)),[['leanislaw-orders-test'],['leanislaw-orders-paytest']]);
assert.equal(config.d1_databases[0].binding,'PAYTEST_DB');
const get=async (url,headers={})=>{
  const r=await fetch(url,{headers,cache:'no-store',signal:AbortSignal.timeout(20000)});
  assert(r.ok&&new URL(r.url).origin===new URL(url).origin,'Could not read '+url);
  return r;
};
async function status(){
  const s=await(await get(api+'/api/status')).json();
  assert(s.mode==='test'&&s.checkoutReady===true&&s.amountPaise===9900&&s.currency==='INR','Test service is not ready');
  return s;
}
async function verify(fn){
  for(let i=0;i<12;i++){
    try{return await fn();}catch(e){if(i===11)throw e;await sleep(5000);}
  }
}
const shell=(program,args,opts={})=>execFileSync(program,args,{cwd:dir,stdio:'inherit',...opts});
const git=(...args)=>shell('git',['-c','safe.directory='+resolve(dir).replaceAll('\\','/'),...args],{stdio:'pipe',encoding:'utf8'}).trim();
assert(existsSync(cli),'Use a separate worktree next to your existing Tools folder.');
assert.equal(git('status','--porcelain','--untracked-files=normal'),'','Use a clean staging worktree.');
const commit=git('rev-parse','HEAD');
const branch=git('branch','--show-current');
assert.equal(branch,'transparency/meal-ideas-and-consent','Use the transparency staging branch.');
assert.equal(commit,git('rev-parse','origin/'+branch),'The test copy must match the fetched branch.');
await status();
const tmp=mkdtempSync(join(tmpdir(),'lean-v2-test-'));
try{
  const zip=join(tmp,'stage.tar');
  git('archive','-o',zip,commit,'backend','dist','tests','scripts','wrangler.jsonc','LAUNCH.md','.pages.yml');
  shell('tar',['-xf',zip,'-C',tmp]);
  const run=(...args)=>shell(process.execPath,args,{cwd:tmp});
  run('--test','backend/tests/*.test.mjs','backend/live/tests/*.test.mjs','tests/*.test.js');
  console.log('Updating the test checkout and checking the 24-hour deadline.');
  run(cli,'deploy','--config',service,'--var','V2_TEST_ENABLED:true');
  await verify(async()=>{
    assert.equal((await status()).activeRulesVersion,V2.version);
    const data=await(await get(api+'/api/coaching/slots',{Origin:site})).json();
    assert.equal(data.mode,'test');
    assert.equal(data.noticeMs,86400000);
    assert.equal(data.questions.length,10);
    assert(data.questions[0].slice(1).every(goal=>data.followUps[goal]?.length>1));
    assert(Number.isSafeInteger(data.serverNow)&&data.slots.every(t=>t>data.serverNow+86400000));
  });
  console.log('Publishing the staging website only.');
  run(cli,'deploy','--config',web);
  await verify(async()=>{
    const page=await(await get(site+'/live-checkout')).text();
    assert(page.includes('plan-v2.css')&&page.includes('coaching.html'));
    const checkout=await(await get(site+'/live-payment-flow.js')).text();
    assert(checkout.includes('required data-pay-ack')&&checkout.includes("acknowledgement:'P02'"));
    const js=await(await get(site+'/plan-v2-schema.js')).text();
    assert(js.includes(V2.version));
    const booking=await(await get(site+'/coaching')).text();
    assert(booking.includes('id="acknowledgement"'));
    assert(booking.includes('Booking closes exactly 24 hours')&&booking.includes('id="deadline"'));
    assert(booking.includes('id="quiz-progress"')&&booking.includes('Review your 10 answers'));
    const client=await(await get(site+'/coaching.js')).text();
    assert(client.includes("acknowledgement:'C02'"));
    assert(client.includes('refreshTimes')&&client.includes('booking_closed')&&client.includes('followUps'));
    const home=await(await get(site+'/')).text();
    assert(home.includes('id="founder"')&&home.includes('6.5 years'));
    for(const html of [page,home,booking,checkout]){
      assert(!/certifications?|founder.{0,3} qualifications|lack of independent review|no independently qualified|no one reviews/i.test(html));
    }
    const pdf=await(await get(site+'/plan-pdf.js')).text();
    assert(pdf.includes('predefined rules')&&!/certifications?|no independently qualified/i.test(pdf));
    const terms=await(await get(site+'/terms')).text();
    assert(terms.includes('Version 2')&&terms.includes('clinical nutrition therapy'));
    assert(home.includes('class="link-button" href="coaching.html"'));
  });
  console.log('TEST READY. Check the updated wording and both acknowledgements. No purchase was made. Open '+site+'/live-checkout and '+site+'/coaching');
}finally{rmSync(tmp,{recursive:true,force:true});}
