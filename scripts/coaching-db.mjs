import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {setTimeout as sleep} from 'node:timers/promises';

const database='leanislaw-orders-live';
const core=['live_orders','live_plans','blocked_payments','razorpay_webhook_events','checkout_limits'];
const objects=['coaching_bookings','coaching_unique_slot','coaching_due','coaching_blackouts'];
const check=(ok,why)=>{if(!ok)throw Error(why);};
const normalize=sql=>sql.replace(/\bIF\s+NOT\s+EXISTS\s+/gi,'').replace(/[\s"`\[\];]/g,'');
const inspectSql="SELECT name,sql FROM sqlite_master WHERE name IN ("+
  [...core,...objects].map(name=>"'"+name+"'").join(',')+")";

// Only the schema from the pinned release may be applied. No customer rows are printed.
export async function prepareBookings({source,query,backup,ask,prepare=false}){
  const cfg=JSON.parse(source.get('backend/live/wrangler.production.jsonc').toString());
  const [db]=cfg.d1_databases;
  check(cfg.name==='leanislaw-payments-live'&&cfg.vars.PAYMENT_MODE==='live'&&
    cfg.d1_databases.length===1&&db.binding==='DB'&&db.database_name===database&&
    db.database_id==='b40e647a-903b-4e68-9b5c-e3868c9bba2d','Unexpected database target.');
  const statements=source.get('backend/live/schema/0004_coaching.sql').toString()
    .replace(/--[^\n]*/g,'').split(';').map(s=>s.trim()).filter(Boolean);
  check(statements.length===objects.length&&statements.every((s,i)=>
    new RegExp('^CREATE (?:TABLE|UNIQUE INDEX|INDEX) IF NOT EXISTS '+objects[i]+'\\b').test(s)),
    'Unexpected booking setup statements.');
  async function ready(){
    const rows=(await query(inspectSql))[0].results;
    const definitions=new Map(rows.map(row=>[row.name,row.sql]));
    check(core.every(name=>definitions.has(name)),'Existing order tables not found. Stopped.');
    if(objects.every(name=>!definitions.has(name)))return false;
    check(objects.every((name,i)=>definitions.has(name)&&normalize(definitions.get(name))===normalize(statements[i])),
      'Booking storage is incomplete or different. Check the database before continuing.');
    return true;
  }
  if(await ready())return 'Booking storage already verified. No changes made.';
  check(prepare,'Booking storage is missing. Run --prepare-coaching first.');
  const answer=await ask('Back up live orders on this PC and add empty booking tables? Type PREPARE or press Enter to stop: ');
  if(answer!=='PREPARE')return 'Stopped. No changes made.';
  await backup(core);
  check(!await ready(),'Booking storage changed during backup. Check again.');
  await query(statements.join('; '),statements.length);
  check(await ready(),'Could not verify the new booking tables. Check before retrying.');
  return 'BOOKING STORAGE READY. No change to the website or payments.';
}

// Retry only the two known read operations. Never echo raw CLI output or
// repeat a database write when a response is lost.
export function databaseTools(root,cli,{spawn=spawnSync,wait=sleep,log=console.log}={}){
  const config='backend/live/wrangler.production.jsonc';
  const d1=(action,...args)=>['d1',action,database,'--remote','--config',config,...args];
  async function run(label,args,readOnly=false){
    for(let attempt=0;;attempt++){
      const env={...process.env,WRANGLER_SEND_METRICS:'false',NO_COLOR:'1'};
      // Prefer IPv4 on the middle attempt only, leaving system settings alone.
      if(attempt===1)env.NODE_OPTIONS=((env.NODE_OPTIONS||'')+' --dns-result-order=ipv4first --no-network-family-autoselection').trim();
      const result=spawn(process.execPath,[cli,...args],{cwd:root,encoding:'utf8',timeout:180000,env});
      if(result.status===0)return result.stdout;
      const message=[result.error?.code,result.stdout,result.stderr].join(' ');
      const code=message.match(/\[code:\s*(\d+)\]/i)?.[1];
      const reason=code?' (Cloudflare code '+code+')':'';
      if(/authentication error|not logged in|invalid access token|unauthorized|invalid_grant|\b401\b/i.test(message))
        throw Error('Cloudflare rejected the sign-in during '+label+reason+'. Sign in again.');
      if(/forbidden|permission denied|access denied|\b403\b|EACCES|EPERM/i.test(message))
        throw Error('Access denied during '+label+reason+'. Check account and file permissions.');
      if(!/fetch failed|timed? ?out|ETIMEDOUT|ECONNRESET|EAI_AGAIN|ENOTFOUND|UND_ERR_CONNECT_TIMEOUT|\b50[234]\b/i.test(message))
        throw Error('Could not confirm '+label+reason+'. Check the Cloudflare log before retrying.');
      if(!readOnly)throw Error('Connection lost during '+label+'. No automatic retry. Check storage before continuing.');
      if(attempt===2)throw Error('Cloudflare did not respond during '+label+'. Try another connection, such as a phone hotspot.');
      log('Connection interrupted during '+label+'. Retrying the read-only check ('+(attempt+2)+'/3).');
      await wait(1500*(attempt+1));
    }
  }
  return {
    async verifySettings(){
      const raw=await run('payment settings check',['secret','list','--format','json','--config',config],true);
      let names;
      try{names=JSON.parse(raw).map(x=>x.name);}catch{throw Error('Unable to check the live settings.');}
      check(['RAZORPAY_KEY_ID','RAZORPAY_KEY_SECRET','RAZORPAY_WEBHOOK_SECRET','ADMIN_TOKEN',
        'ORDER_RATE_LIMIT_SALT','TURNSTILE_SECRET','EMAIL_BRIDGE_SECRET','EMAIL_WEBAPP_URL'].every(k=>names.includes(k)),
        'Missing a live setting. No changes made.');
    },
    async query(sql,count=1){
      const read=sql===inspectSql;
      const raw=await run(read?'database check':'booking setup',d1('execute','--json','--command',sql),read);
      let result;
      try{result=JSON.parse(raw);}catch{throw Error('Unrecognized database response. Check before retrying.');}
      check(Array.isArray(result)&&result.length===count&&result.every(r=>r.success===true&&Array.isArray(r.results)),
        'Incomplete database response. Check before retrying.');
      return result;
    },
    async backup(names){
      check(process.env.LOCALAPPDATA,'Run this from your Windows account.');
      const folder=path.join(process.env.LOCALAPPDATA,'LeanIsLaw','Production-backups');
      fs.mkdirSync(folder,{recursive:true,mode:0o700});
      const file=path.join(folder,'before-coaching-'+new Date().toISOString().slice(0,10)+'-'+randomUUID()+'.sql');
      await run('private order backup',d1('export','--output',file));
      const sql=fs.readFileSync(file,'utf8').replace(/["`\[\]]/g,'');
      check(names.every(name=>new RegExp('^CREATE\\s+TABLE\\s+(?:IF NOT EXISTS )?'+name+'\\b','im').test(sql)),
        'Backup is missing expected tables. No update started.');
      console.log('Private order backup checked. Keep this file private in %LOCALAPPDATA%\\LeanIsLaw\\Production-backups.');
    }
  };
}
