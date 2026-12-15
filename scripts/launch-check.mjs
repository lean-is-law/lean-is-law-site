import {pathToFileURL} from 'node:url';

const domain='.therealaarkay.workers.dev';
const publicSite='https://leanislaw'+domain,staging='https://leanislaw-staging'+domain;
function sitePolicy(header,api,checkoutPage){
  if(!header||header.includes(','))return false;
  const directives=new Map();
  for(const part of header.split(';').map(v=>v.trim()).filter(Boolean)){
    const [name,...values]=part.split(/\s+/);
    if(directives.has(name))return false;
    directives.set(name,values.sort().join(' '));
  }
  const checkout='https://checkout.razorpay.com',turnstile='https://challenges.cloudflare.com';
  if(!checkoutPage){
    return directives.get('connect-src')===["'self'",api].sort().join(' ')&&
      directives.get('script-src')==="'self'";
  }
  const required={'default-src':["'self'"],'script-src':["'self'",checkout,turnstile],
    'connect-src':["'self'",api,'https://api.razorpay.com','https://lumberjack.razorpay.com'],
    'frame-src':['https://api.razorpay.com',checkout,turnstile],'img-src':["'self'",'data:','https://*.razorpay.com'],
    'frame-ancestors':["'none'"],'object-src':["'none'"],'base-uri':["'self'"],'form-action':["'self'"]};
  return Object.entries(required).every(([name,values])=>directives.get(name)===values.sort().join(' '));
}

export async function launchCheck({fetcher=fetch,print=console.log,expectLive=false}={}){
  let failed=false;
  const check=(ok,label)=>{print((ok?'✓ ':'✗ ')+label);if(!ok)failed=true;};
  async function read(url,options={}){
    const response=await fetcher(url,{signal:AbortSignal.timeout(10000),...options});
    if(!response.ok)throw Error('HTTP '+response.status);
    if(response.url&&new URL(response.url).origin!==new URL(url).origin)throw Error('unexpected redirect');
    return response;
  }
  for(const [mode,site] of [['test',staging],['live',publicSite]]){
    const api='https://leanislaw-payments-'+mode+domain;
    try{
      const response=await read(api+'/api/status',{headers:{Origin:site}});
      const s=await response.json();
      const gates=s.gates??{},missing=Object.keys(gates).filter(k=>gates[k]===false);
      const base=['DB','DB_SCHEMA','PAYMENT_MODE','RAZORPAY_KEY_ID','RAZORPAY_KEY_SECRET','RAZORPAY_WEBHOOK_SECRET',
        'TURNSTILE_SECRET','TURNSTILE_SITE_KEY','TURNSTILE_EXPECTED_ACTION','TURNSTILE_EXPECTED_HOSTNAME',
        'ORDER_RATE_LIMIT_SALT','EMAIL_WEBAPP_URL','EMAIL_BRIDGE_SECRET'];
      const approvals=['CONTENT_REVIEW_APPROVED','POLICY_PAGES_PUBLISHED','SECURITY_REVIEW_APPROVED','FULFILMENT_READY',
        'APPROVED_RULES_VERSION','EMAIL_DELIVERY_READY','LIVE_PAYMENTS_ENABLED'];
      const required=base.concat(mode==='test'?['TEST_RECIPIENT_EMAIL']:approvals);
      const valid=s.ok===true&&s.mode===mode&&s.amountPaise===9900&&s.currency==='INR'&&
        required.every(k=>typeof gates[k]==='boolean')&&Array.isArray(s.missingGates)&&
        JSON.stringify([...s.missingGates].sort())===JSON.stringify(missing.sort())&&
        s.checkoutReady===(missing.length===0);
      check(valid,mode+' API reports the expected mode, price and gates');
      check(response.headers.get('access-control-allow-origin')===site,mode+' API accepts its website origin');
      for(const name of required)print('  '+(typeof gates[name]!=='boolean'?'? ':gates[name]?'✓ ':'✗ ')+name);
      if(mode==='live'&&!expectLive&&gates.LIVE_PAYMENTS_ENABLED===false){
        check(base.every(k=>gates[k]),'Live infrastructure configured while sales are paused');
      }else check(s.checkoutReady===true,mode+' checkout ready');
    }catch(e){check(false,mode+' status — '+e.message);}
    for(const path of ['/','/start','/pricing','/live-checkout','/live-checkout.html','/live-recover','/live-recover.html']){
      try{
        const r=await read(site+path,{method:path==='/'?'GET':'HEAD'});
        check(sitePolicy(r.headers.get('content-security-policy'),api,path.startsWith('/live-')),mode+' CSP '+path);
      }catch(e){check(false,mode+' '+path+' — '+e.message);}
    }
  }
  try{
    const health=await (await read(staging+'/api/health')).json();
    check(health.ok===true&&health.service==='leanislaw-staging'&&health.realPaymentsEnabled===false,'Staging health');
  }catch(e){check(false,'Staging health — '+e.message);}
  return failed?1:0;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  process.exitCode=await launchCheck({expectLive:process.argv.includes('--expect-live')});
