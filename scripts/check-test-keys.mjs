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

export async function readPair(input,output){
  // Discard readline's normal echo. Only fixed labels and asterisks reach the screen.
  const silent=new Writable({write(_data,_encoding,done){done();}});
  const terminal=createInterface({input,output:silent,terminal:true,historySize:0});
  const cancel=new AbortController();
  terminal.on('SIGINT',()=>cancel.abort());
  terminal.on('close',()=>cancel.abort());
  async function ask(label){
    output.write(label+' ');
    let count=0;
    function mask(_text,key){
      if(key?.name==='return'||key?.name==='enter')return;
      const length=Math.min(terminal.line.length,48);
      if(length>count)output.write('*'.repeat(length-count));
      if(length<count)output.write('\b \b'.repeat(count-length));
      count=length;
    }
    input.on('keypress',mask);
    try{
      return (await terminal.question('',{signal:cancel.signal})).trim();
    }finally{
      input.off('keypress',mask);
      output.write('\n');
    }
  }
  try{
    output.write('Paste each value here, then press Enter. Ctrl+C cancels.\n');
    const id=await ask('1/2 Test Key ID >');
    if(!/^rzp_test_[a-zA-Z0-9]+$/.test(id)){
      output.write('Stopped. Use the Key ID starting with rzp_test_.\n');
      return null;
    }
    const key=await ask('2/2 Test Key Secret >');
    return [id,key];
  }catch(error){
    if(error.name!=='AbortError')throw error;
    output.write('Cancelled. Nothing saved.\n');
    return null;
  }finally{terminal.close();}
}

async function main(){
  if(!process.stdin.isTTY||!process.stdout.isTTY||!existsSync(cli)){
    console.log('Run this in PowerShell using the project copy of Node and Wrangler.');
    return;
  }
  const pair=await readPair(process.stdin,process.stdout);
  if(!pair)return;
  console.log('Checking with Razorpay before updating the test site...');
  console.log(await checkPair(...pair));
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{await main();}catch{console.log('Stopped before the update could be confirmed.');}
}
