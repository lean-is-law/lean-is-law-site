// Interactive release of the reviewed December build. No imports run deployments.
// The repository and staging site retain their original, closed settings.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFileSync,spawnSync} from 'node:child_process';
import {createInterface} from 'node:readline/promises';
import {setTimeout as sleep} from 'node:timers/promises';
import {launchCheck} from './launch-check.mjs';
import {prepareBookings,databaseTools} from './coaching-db.mjs';
import {questions,followUps,times} from '../backend/live/coaching.mjs';
import {isDeepStrictEqual} from 'node:util';

const root=fileURLToPath(new URL('../',import.meta.url));
const reviewed='90eb78ea1612c3d16e7c46f61fe9eb75e0b184e2';
const site='https://leanislaw.therealaarkay.workers.dev';
const api='https://leanislaw-payments-live.therealaarkay.workers.dev';
const config='backend/live/wrangler.production.jsonc';
const details='dist/plan-details.js';
const version='1.1.0-review';
const files=['dist','wrangler.jsonc',config,'backend/live/schema','backend/live/live-worker.mjs',
  'backend/live/coaching.mjs','backend/live/email-delivery.mjs','backend/payment-core.mjs'];
const prompts=[
  ['CONTENT_REVIEW_APPROVED','The trainer and dietitian approved these plans (rules 1.1.0-review, details 2026-12-16-review.2).'],
  ['POLICY_PAGES_PUBLISHED','I checked and approve the staged terms, cancellation policy, privacy, address and support process for both products.'],
  ['SECURITY_REVIEW_APPROVED','I completed my security review and checked account access, private keys and backups.'],
  ['FULFILMENT_READY','I verified live Razorpay capture and webhooks, test PDF recovery and blocking after the full test refund.'],
  ['EMAIL_DELIVERY_READY','I tested PDF email with the tab closed and the INR 499 test booking, calendar, coach email and Meet link. I checked production email settings and added the coaching tables.']
];
const requireOK=(ok,message)=>{if(!ok)throw Error(message);};
const agreed=answers=>prompts.every(([flag])=>answers?.[flag]===true);
const text=bytes=>bytes.toString('utf8').replaceAll('\r\n','\n');
const keyOf=flag=>flag==='LIVE_PAYMENTS_ENABLED'||flag==='APPROVED_RULES_VERSION'||prompts.some(([name])=>flag===name);

// Load only tracked blobs from the specific reviewed commit. Never copy local
// environment files, deployment state or files a developer added to dist.
export function snapshot(checkCurrent=true){
  const git=(...args)=>execFileSync('git',['-c','safe.directory='+path.resolve(root).replaceAll('\\','/'),...args],
    {cwd:root,maxBuffer:24*1024*1024});
  if(checkCurrent)git('diff','--exit-code','--quiet',reviewed,'--',...files);
  const entries=text(git('ls-tree','-r',reviewed,'--',...files)).trim().split('\n');
  const result=new Map();
  for(const entry of entries){
    const [,sha,name]=entry.match(/^100644 blob ([a-f0-9]{40})\t([\w./-]+)$/)||[];
    requireOK(name&&!name.startsWith('/')&&!name.includes('..'),'Unexpected release file.');
    result.set(name,git('cat-file','blob',sha));
  }
  requireOK(text(result.get('dist/personalization-v1.js')).includes("const version = '"+version+"'")&&
    text(result.get(details)).includes("const version='2026-12-16-review.2'"),'Content version changed.');
  return result;
}
function replaceOnce(map,name,from,to){
  const source=text(map.get(name));
  requireOK(source.split(from).length===2,'Unexpected content in '+name);
  map.set(name,Buffer.from(source.replace(from,to)));
}
export function releaseCopy(source,answers){
  requireOK(agreed(answers),'Owner approvals incomplete.');
  const out=new Map(source),cfg=JSON.parse(text(out.get(config)));
  requireOK(cfg.name==='leanislaw-payments-live'&&cfg.vars.PUBLIC_ORIGIN===site&&cfg.vars.PAYMENT_MODE==='live'&&
    cfg.vars.LIVE_PAYMENTS_ENABLED==='false'&&cfg.vars.APPROVED_RULES_VERSION==='NO_APPROVED_MODEL_YET'&&
    cfg.d1_databases[0].database_name==='leanislaw-orders-live','Unexpected production settings.');
  for(const [name] of prompts){
    requireOK(cfg.vars[name]==='false','Unexpected review setting.');
    cfg.vars[name]=String(answers[name]);
  }
  requireOK(cfg.vars.COACHING_ENABLED==='false','Unexpected coaching settings.');
  // Keep serving paid bookings on a pause. LIVE_PAYMENTS_ENABLED controls all new orders.
  cfg.vars.COACHING_ENABLED='true';
  cfg.vars.APPROVED_RULES_VERSION=version;
  out.set(config,Buffer.from(JSON.stringify(cfg,null,2)));
  replaceOnce(out,details,'suitableForSale:false','suitableForSale:'+answers.CONTENT_REVIEW_APPROVED);
  replaceOnce(out,details,'NOT PROFESSIONALLY REVIEWED','OWNER CONFIRMED REVIEW');
  replaceOnce(out,'dist/live-checkout-loader.js','plan-details.js?v=1','plan-details.js?v=release-1.1.0');
  replaceOnce(out,'dist/live-checkout.html','live-checkout-loader.js?v=3','live-checkout-loader.js?v=release-1.1.0-coaching');
  return out;
}
export function validStatus(s,phase){
  const open=phase==='open',g=s?.gates;
  if(!g||s.ok!==true||s.mode!=='live'||s.amountPaise!==9900||s.currency!=='INR'||
    s.activeProduct!=='lil-one-plan-v1'||s.checkoutReady!==open||g.LIVE_PAYMENTS_ENABLED!==open||
    !Array.isArray(s.missingGates))return false;
  const required=['DB','DB_SCHEMA','PAYMENT_MODE','RAZORPAY_KEY_ID','RAZORPAY_KEY_SECRET','RAZORPAY_WEBHOOK_SECRET',
    'ORDER_RATE_LIMIT_SALT','EMAIL_WEBAPP_URL','EMAIL_BRIDGE_SECRET','TURNSTILE_SITE_KEY','TURNSTILE_SECRET',
    'TURNSTILE_EXPECTED_ACTION','TURNSTILE_EXPECTED_HOSTNAME'];
  if(!required.every(name=>g[name]===true))return false;
  if(phase==='initial')return s.missingGates.every(keyOf);
  return g.APPROVED_RULES_VERSION===true&&prompts.every(([name])=>g[name]===true)&&
    (open?s.missingGates.length===0&&Boolean(s.turnstileSiteKey):
      s.missingGates.length===1&&s.missingGates[0]==='LIVE_PAYMENTS_ENABLED');
}
export async function launch(io){
  await io.preflight();
  const answers={};
  for(const [name,question] of prompts){
    answers[name]=await io.ask(question+' Type YES to confirm: ')==='YES';
    if(!answers[name])return 'Stopped. No deployment started.';
  }
  const paused=releaseCopy(io.source,answers);
  await io.remember(answers);
  await io.deploy(paused,'api');
  await io.deploy(paused,'site');
  await io.verify(paused,'paused');
  const choice=await io.ask('Checks passed. Open public INR 99 PDF and INR 499 coaching payments now? Type OPEN BOTH or press Enter to stay paused: ');
  if(choice!=='OPEN BOTH')return 'Sales are paused.';
  const live=new Map(paused);
  replaceOnce(live,config,'"LIVE_PAYMENTS_ENABLED": "false"','"LIVE_PAYMENTS_ENABLED": "true"');
  try{
    await io.deploy(live,'api');
    await io.verify(live,'open');
    return 'Verified. The INR 99 PDF and INR 499 coaching checkouts are open. No purchase was made by this command.';
  }catch{
    io.log('Could not verify activation. Restoring the paused payment service now.');
    await pause(io,answers);
    return 'Opening could not be verified. Sales are paused again.';
  }
}
export async function pause(io,answers){
  const paused=releaseCopy(io.source,answers);
  try{
    await io.deploy(paused,'api');
    await io.verify(paused,'stop');
    return 'New sales are paused. Existing download and delivery settings remain enabled.';
  }catch{throw Error('PAUSE NOT VERIFIED. Check the live dashboard immediately. Sales may still be open.');}
}

const cli=path.resolve(root,'../Tools/cloudflare/node_modules/wrangler/bin/wrangler.js');
const record=path.join(process.env.LOCALAPPDATA||os.homedir(),'LeanIsLaw','owner-'+reviewed+'.json');
const read=(url,opts={})=>fetch(url,{...opts,cache:'no-store',signal:AbortSignal.timeout(30000)});
async function status(phase){
  const res=await read(api+'/api/status',{redirect:'error',headers:{Origin:site}});
  requireOK(res.ok&&res.headers.get('access-control-allow-origin')===site&&await res.json().then(s=>validStatus(s,phase)),
    'Unexpected production payment status for '+phase+'.');
}
const staging=site.replace('leanislaw.','leanislaw-staging.');
const updated=['terms.html','privacy.html','refund-policy.html','contact.html','pricing.html',
  'index.html','coaching.html','coaching.js?v=10','coaching.css?v=10','app.js?v=coaching','visual-controls.js',
  'site.js','content/site.json','payment-site.js'];
export function validBooking(data,mode){
  if(data?.mode!==mode||data.amount!==49900||data.currency!=='INR'||data.duration!==60||
    data.noticeMs!==86400000||!Number.isSafeInteger(data.serverNow)||!data.siteKey||
    !Array.isArray(data.slots)||data.questions?.length!==10||
    !isDeepStrictEqual(data.questions,questions)||!isDeepStrictEqual(data.followUps,followUps))return false;
  const allowed=new Set(times(data.serverNow));
  return data.slots.every(t=>allowed.has(t)&&t>data.serverNow+data.noticeMs);
}
async function checkCoaching(test){
  const origin=test?staging:site,mode=test?'test':'live';
  const host=api.replace('payments-live','payments-'+mode);
  const response=await read(host+'/api/coaching/slots',{headers:{Origin:origin}});
  requireOK(response.ok&&response.headers.get('access-control-allow-origin')===origin,
    'Booking service unavailable. Check the '+mode+' coaching tables and settings.');
  const data=await response.json();
  requireOK(validBooking(data,mode),'Check the '+mode+' booking price, ten questions and 24-hour cutoff.');
  const page=await read(origin+'/coaching',{method:'HEAD'});
  const policy=page.headers.get('content-security-policy')||'';
  requireOK(page.ok&&policy.includes(host)&&policy.includes('https://checkout.razorpay.com')&&
    policy.includes('https://challenges.cloudflare.com')&&!policy.includes(','),'Booking page security headers are not ready.');
}
async function webFiles(bundle,names,origin=site){
  const checks=await Promise.all(names.map(async file=>{
    const name=file.split('?')[0];
    const res=await read(origin+'/'+file);
    return res.ok&&new URL(res.url).origin===origin&&text(await res.text())===text(bundle.get('dist/'+name))?null:name;
  }));
  const missing=checks.filter(Boolean);
  requireOK(!missing.length,'Waiting for updated website files: '+missing.join(', '));
}
async function checkSites(expectLive){
  // Run independent GET/HEAD requests concurrently, using the launch checklist's
  // own policy validation. No request can create an order.
  const pending=new Map(),errors=[];
  const fetcher=(url,opts={})=>{
    if(!pending.has(url))pending.set(url,read(url,opts).catch(e=>e));
    return pending.get(url).then(res=>{if(res instanceof Error)throw res;return res;});
  };
  for(const mode of ['test','live']){
    const origin=mode==='live'?site:site.replace('leanislaw.','leanislaw-staging.');
    const warm=(url,opts)=>fetcher(url,opts).catch(()=>{});
    warm(api.replace('payments-live','payments-'+mode)+'/api/status',{headers:{Origin:origin}});
    for(const p of ['/','/start','/pricing','/live-checkout','/live-checkout.html','/live-recover','/live-recover.html'])
      warm(origin+p,{method:p==='/'?'GET':'HEAD'});
    if(mode==='test')warm(origin+'/api/health');
  }
  const failed=await launchCheck({expectLive,fetcher,print:s=>{if(s.startsWith('✗'))errors.push(s);}});
  requireOK(!failed,errors.join(', '));
}
async function retry(check,attempts){
  for(let i=1;;i++){
    try{return await check();}
    catch(e){
      if(i>=attempts)throw e;
      console.log(e.message+' Retrying in 8 seconds.');
      await sleep(8000);
    }
  }
}
function deploy(bundle,part){
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'leanislaw-owner-'));
  try{
    for(const [name,bytes] of bundle){
      const dest=path.join(tmp,name);
      fs.mkdirSync(path.dirname(dest),{recursive:true});
      fs.writeFileSync(dest,bytes,{flag:'wx'});
    }
    const cfg=part==='site'?'wrangler.jsonc':config;
    const vars=JSON.parse(text(bundle.get(config))).vars;
    console.log(part==='site'?'Publishing the matching website.':
      vars.LIVE_PAYMENTS_ENABLED==='true'?'Opening real payments.':'Publishing with sales paused.');
    const result=spawnSync(process.execPath,[cli,'deploy','--config',cfg],{cwd:tmp,stdio:'inherit',
      env:{...process.env,WRANGLER_SEND_METRICS:'false'}});
    requireOK(result.status===0,'Cloudflare did not confirm the '+part+' deployment.');
  }finally{
    // Only remove the unique temporary directory just created by this invocation.
    if(path.dirname(tmp)===path.resolve(os.tmpdir())&&/^leanislaw-owner-[a-zA-Z0-9]{6}$/.test(path.basename(tmp))){
      try{fs.rmSync(tmp,{recursive:true,force:true});}catch{console.warn('Temporary release folder retained:',tmp);}
    }
  }
}
async function ask(question){
  const input=createInterface({input:process.stdin,output:process.stdout});
  try{return (await input.question(question)).trim();}
  finally{input.close();}
}
async function main(action){
  requireOK(['--check','--open','--upgrade','--pause','--prepare-coaching'].includes(action),'Choose --check, --prepare-coaching, --open, --upgrade or --pause.');
  requireOK(action==='--check'||(process.stdin.isTTY&&process.stdout.isTTY),'Run this in an interactive PowerShell window.');
  requireOK(fs.existsSync(cli),'The local Cloudflare CLI was not found.');
  const source=snapshot(action!=='--pause');
  const prepare=action==='--prepare-coaching';
  const upgrade=action==='--upgrade'||prepare;
  const io={source,ask,deploy,log:console.log,
    async preflight(){
      console.log('Checking the current checkout and staged coaching release. No order will be created.');
      await retry(async()=>{
        await Promise.all([status(upgrade?'open':'initial'),checkSites(upgrade),
          webFiles(source,updated,staging),checkCoaching(true)]);
      },3);
      console.log('Checks passed. No changes made yet. These checks cannot validate private keys or dashboard settings.');
      if(action==='--open'||upgrade){
        const result=spawnSync(process.execPath,[cli,'secret','list','--format','json','--config',config],
          {cwd:root,encoding:'utf8',timeout:90000,env:{...process.env,WRANGLER_SEND_METRICS:'false',NO_COLOR:'1'}});
        requireOK(result.status===0,'Could not check the live account. Sign in to Cloudflare and retry.');
        let names;
        try{names=JSON.parse(result.stdout).map(x=>x.name);}catch{throw Error('Unable to check the live settings.');}
        requireOK(['RAZORPAY_KEY_ID','RAZORPAY_KEY_SECRET','RAZORPAY_WEBHOOK_SECRET','ADMIN_TOKEN',
          'ORDER_RATE_LIMIT_SALT','TURNSTILE_SECRET','EMAIL_BRIDGE_SECRET','EMAIL_WEBAPP_URL'].every(k=>names.includes(k)),
          'Missing a live setting. No changes made.');
        console.log(await prepareBookings({source,ask,prepare,...databaseTools(root,cli)}));
        if(!prepare)console.log('Only confirm statements you have verified. Press Enter to stop at any question.');
      }
    },
    remember(answers){
      fs.mkdirSync(path.dirname(record),{recursive:true});
      fs.writeFileSync(record,JSON.stringify({reviewed,version,answers,at:new Date().toISOString()}),{mode:0o600});
    },
    async verify(bundle,phase){
      console.log('Checking the public result. Allow a few minutes for Cloudflare to update.');
      if(phase==='stop')return retry(()=>status('paused'),8);
      await retry(()=>status(phase),8);
      await retry(()=>webFiles(bundle,['live-checkout.html','live-checkout-loader.js?v=release-1.1.0-coaching',
        'plan-details.js?v=release-1.1.0','plan-pdf.js?v=3','live-payment-flow.js?v=2',
        'personalization-v1.js?v=2','launch-state.js','start.html',...updated]),phase==='open'?3:14);
      await retry(()=>checkSites(phase==='open'),3);
      if(phase==='open')await retry(()=>checkCoaching(false),3);
    }
  };
  if(action==='--check'||prepare)return io.preflight();
  if(action==='--pause'){
    requireOK(fs.existsSync(record),'No approval record for this release on this computer. Check the launch guide.');
    const previous=JSON.parse(fs.readFileSync(record,'utf8'));
    requireOK(previous.reviewed===reviewed&&previous.version===version,'Different release. Check the launch guide.');
    return pause(io,previous.answers);
  }
  return launch(io);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  main(process.argv[2]).then(result=>{if(result)console.log(result);}).catch(err=>{
    console.error('Stopped. '+err.message);
    process.exitCode=1;
  });
}
