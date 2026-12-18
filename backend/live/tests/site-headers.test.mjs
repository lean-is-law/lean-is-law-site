import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';

const dist=new URL('../../../dist/',import.meta.url);
const rules=readFileSync(new URL('_headers',dist),'utf8').trim().split(/\r?\n\s*\r?\n/);
function policy(site,path,blocks=rules){
  let values=[];
  for(const block of blocks){
    const [pattern,...headers]=block.split(/\r?\n/);
    if(!['/*',path,site+path].includes(pattern))continue;
    for(const header of headers.map(h=>h.trim())){
      if(header==='! Content-Security-Policy')values=[];
      if(header.startsWith('Content-Security-Policy: '))values.push(header.slice(25));
    }
  }
  assert.equal(values.length,1,path);
  return Object.fromEntries(values[0].split('; ').map(d=>{
    const [name,...sources]=d.split(' ');return [name,sources];
  }));
}
// The deployed preview applied "/" before "/*", combining two policies.
// Exercise that ordering as well as the order in the source file.
const orderedByPath=[...rules].sort();
assert.deepEqual(policy('https://preview.example','/',orderedByPath)['connect-src'],["'self'"]);
for(const mode of ['live','test']){
  const domain='.therealaarkay.workers.dev';
  const site='https://leanislaw'+(mode==='test'?'-staging':'')+domain;
  const api='https://leanislaw-payments-'+mode+domain;
  assert.deepEqual(policy(site,'/',orderedByPath)['connect-src'],["'self'",api]);
  const checkout='https://checkout.razorpay.com',turnstile='https://challenges.cloudflare.com';
  for(const file of readdirSync(dist).filter(p=>p.endsWith('.html'))){
    for(const path of ['/'+file,'/'+file.slice(0,-5),...(file==='index.html'?['/']:[])]){
      const paid=['live-checkout.html','live-recover.html','coaching.html'].includes(file);
      const launch=['index.html','pricing.html','start.html'].includes(file);
      const p=policy(site,path);
      assert.deepEqual(p['default-src'],["'self'"]);
      assert.deepEqual(p['script-src'],paid?["'self'",checkout,turnstile]:["'self'"]);
      assert.deepEqual(p['connect-src'],paid?["'self'",api,'https://api.razorpay.com','https://lumberjack.razorpay.com']:launch?["'self'",api]:["'self'"]);
      assert.deepEqual(p['frame-src'],paid?['https://api.razorpay.com',checkout,turnstile]:undefined);
      assert.deepEqual(p['img-src'],paid?["'self'",'data:','https://*.razorpay.com']:["'self'",'data:']);
      assert.deepEqual(p['object-src'],["'none'"]);
      if(paid)assert.deepEqual(p['frame-ancestors'],["'none'"],path);
      for(const key of ['form-action','base-uri'])assert.deepEqual(p[key],["'self'"]);
    }
  }
}
