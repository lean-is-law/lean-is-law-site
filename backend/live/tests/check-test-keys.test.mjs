import test from 'node:test';
import assert from 'node:assert/strict';
import {PassThrough} from 'node:stream';
import {setImmediate as tick} from 'node:timers/promises';
import {checkPair,readPair} from '../../../scripts/check-test-keys.mjs';

const id='rzp_test_fixture',key='mock-only-secret';
test('terminal accepts pasted and edited keys with visible masking and no raw output',async()=>{
  const input=new PassThrough();
  let screen='';
  const result=readPair(input,{write:s=>{screen+=s;}});
  input.write(id);
  assert(screen.includes('*'.repeat(id.length)));
  input.write('\r');
  await tick();
  assert(screen.includes('2/2 Test Key Secret'));
  input.write('x\x7f'+key);
  assert(screen.endsWith('*'.repeat(key.length)));
  input.write('\r');
  assert.deepEqual(await result,[id,key]);
  assert.doesNotMatch(screen,/fixture|mock-only|rzp_test/);
  assert.equal(input.listenerCount('keypress'),0);
});
test('cancelling or entering a live ID stops before requesting or saving the secret',async()=>{
  for(const entry of ['\x03','rzp_live_fixture\r']){
    const input=new PassThrough();
    let screen='';
    const result=readPair(input,{write:s=>{screen+=s;}});
    input.write(entry);
    assert.equal(await result,null);
    assert.doesNotMatch(screen,/2\/2|fixture/);
    assert.match(screen,/Cancelled|Stopped/);
  }
});
function mock(status,exit=0){
  const reads=[],writes=[];
  return {reads,writes,fetcher:async(url,options)=>{
    reads.push({url,options});
    if(!status)throw Error('offline');
    return new Response('private response',{status});
  },run:(exe,args,options)=>{writes.push({exe,args,options});return {status:exit};}};
}
test('key setup rejects live IDs, malformed input and repeated IDs before any request',async()=>{
  for(const pair of [['rzp_live_fixture',key],[id,''],[id,id],[id,'two words'],['',key]]){
    const m=mock(200);
    assert.match(await checkPair(...pair,m),/Stopped/);
    assert.equal(m.reads.length+m.writes.length,0);
  }
});
test('failed checks never write settings or expose the provider response',async()=>{
  for(const status of [401,403,429,500,302,0]){
    const m=mock(status);
    const message=await checkPair(id,key,m);
    assert.match(message,/Nothing saved/);
    assert.doesNotMatch(message,/private response|mock-only|fixture/);
    assert.equal(m.writes.length,0);
  }
});
test('a successful read sends just the two verified settings through stdin to the test worker',async()=>{
  const m=mock(200);
  assert.equal(await checkPair(id,key,m),'Test keys verified and saved.');
  assert.equal(m.reads.length,1);
  const {url,options}=m.reads[0];
  assert.equal(url,'https://api.razorpay.com/v1/orders?count=1');
  assert.equal(options.method,'GET');
  assert.equal(options.redirect,'error');
  assert.equal(options.headers.Authorization,'Basic '+Buffer.from(id+':'+key).toString('base64'));
  assert.equal(m.writes.length,1);
  const write=m.writes[0];
  assert.deepEqual(write.args.slice(1,-1),['secret','bulk','--name','leanislaw-payments-test','--config']);
  assert.match(write.args.at(-1),/wrangler\.payments-test\.jsonc$/);
  assert.doesNotMatch(write.args.join(' '),/mock-only|fixture/);
  assert.deepEqual(JSON.parse(write.options.input),{RAZORPAY_KEY_ID:id,RAZORPAY_KEY_SECRET:key});
  assert.match(await checkPair(id,key,mock(200,1)),/Cloudflare did not confirm/);
});
