import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join,resolve} from 'node:path';
import V2 from '../../../dist/plan-v2.js';
import {questions,followUps} from '../coaching.mjs';

// Exercise the owner's preflight and verification with no network or CLI access.
const script=new URL('../../../scripts/stage-v2.mjs',import.meta.url);
const source=readFileSync(script,'utf8').replace(/^import .*;$/gm,'').replaceAll('import.meta.url','script.href');
const AsyncFunction=(async()=>{}).constructor;
async function simulate({branch='transparency/meal-ideas-and-consent',delay=86400001,remote='abc',count=10}={}){
  const calls=[];
  const mocks={
    assert,script,resolve,join,fileURLToPath,readFileSync,V2,existsSync:()=>true,
    tmpdir:()=>'.',mkdtempSync:()=>'.',rmSync:()=>{},sleep:async()=>{},
    process:{execPath:'mockNode'},console:{log(){}},
    execFileSync(program,args){
      if(program==='git'){
        if(args.includes('branch'))return branch;
        if(args.includes('HEAD'))return 'abc';
        if(args.includes('origin/'+branch))return remote;
        return '';
      }
      if(args.includes('deploy'))calls.push(args[args.indexOf('--config')+1]);
    },
    async fetch(url,opts){
      const {pathname,hostname}=new URL(url);
      const api=pathname.startsWith('/api/');
      assert.equal(hostname,(api?'leanislaw-payments-test':'leanislaw-staging')+'.therealaarkay.workers.dev');
      const pages={'/':'index.html','/live-checkout':'live-checkout.html','/coaching':'coaching.html',
        '/plan-pdf.js':'plan-pdf.js','/terms':'terms.html','/live-payment-flow.js':'live-payment-flow.js','/coaching.js':'coaching.js','/plan-v2-schema.js':'plan-v2-schema.js'};
      if(pathname.endsWith('/slots'))assert.equal(opts.headers.Origin,'https://leanislaw-staging.therealaarkay.workers.dev');
      return {ok:true,url,text:async()=>readFileSync(new URL('../dist/'+pages[pathname],script),'utf8'),
        json:async()=>({mode:'test',checkoutReady:true,amountPaise:9900,currency:'INR',activeRulesVersion:V2.version,
          questions:questions.slice(0,count),followUps,serverNow:1000,noticeMs:86400000,slots:[1000+delay]})};
    }
  };
  await new AsyncFunction(...Object.keys(mocks),source)(...Object.values(mocks));
  return calls;
}
test('combined test release verifies strict notice and publishes only the two test targets',async()=>{
  assert.deepEqual(await simulate(),['backend/live/wrangler.payments-test.jsonc','backend/wrangler.staging.jsonc']);
  await assert.rejects(simulate({delay:86400000}),assert.AssertionError);
  await assert.rejects(simulate({count:5}),assert.AssertionError);
  await assert.rejects(simulate({branch:'main'}),/transparency staging branch/);
  await assert.rejects(simulate({remote:'other'}),/match the fetched branch/);
});
