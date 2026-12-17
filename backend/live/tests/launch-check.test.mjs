import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {launchCheck} from '../../../scripts/launch-check.mjs';
import {TestD1} from './sqlite-d1.mjs';
import {createLiveApp} from '../live-worker.mjs';
const config=f=>JSON.parse(readFileSync(new URL('../wrangler.'+f+'.jsonc',import.meta.url))).vars;
const headers=readFileSync(new URL('../../../dist/_headers',import.meta.url),'utf8');
const app=createLiveApp({fetcher(){throw Error('No external calls expected');}});
function fixture(fault){
  const logs=[],seen=[];
  const fetcher=async(url,options)=>{
    const u=new URL(url);seen.push([u.pathname,options.method??'GET']);
    assert(['GET','HEAD'].includes(options.method??'GET'));
    if(u.pathname==='/api/health')return Response.json({ok:true,service:'leanislaw-staging',realPaymentsEnabled:false});
    if(u.pathname==='/api/status'){
      const mode=u.hostname.includes('-test.')?'test':'live';
      const db=new TestD1(),env={...config(mode==='test'?'payments-test':'production'),DB:db,PAYTEST_DB:db,
        RAZORPAY_KEY_ID:'rzp_'+mode+'_mock',RAZORPAY_KEY_SECRET:'mock',RAZORPAY_WEBHOOK_SECRET:'mock',
        TURNSTILE_SECRET:'mock',EMAIL_WEBAPP_URL:'https://script.google.com/macros/s/mock1234567890123/exec',
        EMAIL_BRIDGE_SECRET:'fixture-bridge-key-with-32-characters',ORDER_RATE_LIMIT_SALT:'a'.repeat(32)};
      if(fault==='config'&&mode==='live')env.RAZORPAY_KEY_ID='rzp_test_mock';
      return app.fetch(new Request(url,{headers:options.headers}),env);
    }
    const path=u.hostname.includes('-staging')||u.pathname==='/'?url:u.pathname;
    const block=headers.split(/\r?\n\s*\r?\n/).find(b=>b.split(/\r?\n/)[0]===path);
    let csp=block?.match(/Content-Security-Policy: (.+)/)?.[1];
    if(fault==='framing'&&u.pathname==='/live-recover')csp=csp.replace("; frame-ancestors 'none'",'');
    if(fault==='csp'||(fault==='homepage'&&u.pathname==='/'))csp+=", default-src 'self'";
    return new Response(null,{headers:{'Content-Security-Policy':csp}});
  };
  return {options:{fetcher,print:l=>logs.push(l)},seen,logs};
}
test('launch checker is read-only, accepts a deliberate pause, detects bad configuration and combined CSP',async()=>{
  for(const fault of [null,'config','csp','homepage','framing']){
    const f=fixture(fault);
    assert.equal(await launchCheck(f.options),fault?1:0);
    assert.equal(f.seen.length,17);
    assert(f.logs.some(l=>l.includes('LIVE_PAYMENTS_ENABLED')));
    assert.equal(await launchCheck({...f.options,expectLive:true}),1);
  }
});
