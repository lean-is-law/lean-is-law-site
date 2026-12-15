// Interactive, test-only key setup. Keep values out of shell history, files and command arguments.
import {spawnSync} from 'node:child_process';
import {existsSync,readFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {createInterface} from 'node:readline/promises';
import {Writable} from 'node:stream';
import {fileURLToPath,pathToFileURL} from 'node:url';

const config=fileURLToPath(new URL('../backend/live/wrangler.payments-test.jsonc',import.meta.url));
const worker='leanislaw-payments-test';
const cli=join(dirname(process.execPath),'cloudflare','node_modules','wrangler','bin','wrangler.js');

export async function checkPair(id,key,{fetcher=fetch,run=spawnSync}={}){
  const target=JSON.parse(readFileSync(config,'utf8'));
  if(target.name!==worker||target.vars?.PAYMENT_MODE!=='test')return 'Stopped. Check the test configuration.';
  if(!/^rzp_test_[a-zA-Z0-9]+$/.test(id))return 'Stopped. Use the Key ID starting with rzp_test_.';
  if(!/^[!-~]+$/.test(key)||/^(rzp_|https?:)/i.test(key))return 'Stopped. Check the Key Secret.';
  // Read-only access check. Do not parse, print or store any order data.
  let status;
  try{
    const response=await fetcher('https://api.razorpay.com/v1/orders?count=1',{
      method:'GET',redirect:'error',signal:AbortSignal.timeout(15000),
      headers:{Authorization:'Basic '+Buffer.from(id+':'+key).toString('base64')}
    });
    status=response.status;
    await response.body?.cancel();
  }catch{return 'Could not reach Razorpay. Nothing saved.';}
  if(status===401)return 'Razorpay rejected this pair. Nothing saved.';
  if(status!==200)return 'Razorpay returned HTTP '+status+'. Nothing saved.';

  const result=run(process.execPath,[cli,'secret','bulk','--name',worker,'--config',config],{
    cwd:dirname(config),timeout:90000,windowsHide:true,
    stdio:['pipe','ignore','ignore'],
    input:JSON.stringify({RAZORPAY_KEY_ID:id,RAZORPAY_KEY_SECRET:key}),
    env:{...process.env,WRANGLER_SEND_METRICS:'false',WRANGLER_LOG:'error',WRANGLER_LOG_SANITIZE:'true'}
  });
  return result.status===0?'Test keys verified and saved.':'Razorpay accepted the pair. Cloudflare did not confirm the update.';
}

export function windowsInput(run=spawnSync){
  const script=readFileSync(new URL('./test-key-window.ps1',import.meta.url),'utf8');
  const ps=join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
  const result=run(ps,['-NoProfile','-STA','-NonInteractive','-Command',script],{
    stdio:['ignore','pipe','pipe'],encoding:'utf8',windowsHide:true
  });
  if(result.status!==0)throw Error('Could not open the test key window.');
  if(!result.stdout.trim())return null;
  const pair=JSON.parse(result.stdout);
  if(!Array.isArray(pair)||pair.length!==2||!pair.every(s=>typeof s==='string'))throw Error('Invalid input.');
  return pair;
}

async function main(){
  if(!process.stdin.isTTY||!process.stdout.isTTY||!existsSync(cli)){
    console.log('Run this in PowerShell using the project copy of Node and Wrangler.');
    return;
  }
  if(process.platform==='win32'){
    console.log('Enter both test keys in the Lean Is Law window. Each field shows dots.');
    const pair=windowsInput();
    if(!pair){console.log('Cancelled. Nothing saved.');return;}
    console.log('Checking with Razorpay before updating the test site...');
    console.log(await checkPair(...pair));
    return;
  }
  const silent=new Writable({write(_data,_encoding,done){done();}});
  const terminal=createInterface({input:process.stdin,output:silent,terminal:true,historySize:0});
  terminal.on('SIGINT',()=>terminal.close());
  try{
    console.log('Both entries stay hidden. Press Enter after each paste. Ctrl+C cancels.');
    console.log('Paste your Test Key ID');
    const id=(await terminal.question('')).trim();
    if(!/^rzp_test_[a-zA-Z0-9]+$/.test(id)){
      console.log('Stopped. Use the Key ID starting with rzp_test_.');
      return;
    }
    console.log('Paste the matching Test Key Secret');
    const key=(await terminal.question('')).trim();
    terminal.close();
    console.log('Checking with Razorpay before updating the test site...');
    console.log(await checkPair(id,key));
  }finally{terminal.close();}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{await main();}catch{console.log('Stopped before the update could be confirmed.');}
}
