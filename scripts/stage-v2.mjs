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
const get=async url=>{
  const r=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(20000)});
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
assert.equal(commit,git('rev-parse','origin/staging/lean-is-law-v2'),'Use the current staging/lean-is-law-v2 commit.');
await status();
const tmp=mkdtempSync(join(tmpdir(),'lean-v2-test-'));
try{
  const zip=join(tmp,'stage.tar');
  git('archive','-o',zip,commit,'backend','dist','tests','scripts','wrangler.jsonc','LAUNCH.md','.pages.yml');
  shell('tar',['-xf',zip,'-C',tmp]);
  const run=(...args)=>shell(process.execPath,args,{cwd:tmp});
  run('--test','backend/tests/*.test.mjs','backend/live/tests/*.test.mjs','tests/*.test.js');
  console.log('Publishing staging site only, followed by the Razorpay test worker.');
  run(cli,'deploy','--config',web);
  await verify(async()=>{
    const page=await(await get(site+'/live-checkout')).text();
    assert(page.includes('plan-v2.css')&&page.includes('coaching.html'));
    const js=await(await get(site+'/plan-v2-schema.js')).text();
    assert(js.includes(V2.version));
  });
  run(cli,'deploy','--config',service,'--var','V2_TEST_ENABLED:true');
  await verify(async()=>assert.equal((await status()).activeRulesVersion,V2.version));
  console.log('Test service ready. No purchase was made. Open '+site+'/live-checkout');
}finally{rmSync(tmp,{recursive:true,force:true});}
