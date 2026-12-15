import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {checkPair,windowsInput} from '../../../scripts/check-test-keys.mjs';

const id='rzp_test_fixture',key='mock-only-secret';
test('the Windows dialog returns only a confirmed pair and handles cancellation',()=>{
  const pair=windowsInput((exe,args,options)=>{
    assert.match(exe,/powershell\.exe$/i);
    assert.deepEqual(options.stdio,['ignore','pipe','pipe']);
    assert.doesNotMatch(args.join(' '),/mock-only-secret|rzp_test_fixture/);
    return {status:0,stdout:JSON.stringify([id,key])};
  });
  assert.deepEqual(pair,[id,key]);
  assert.equal(windowsInput(()=>({status:0,stdout:''})),null);
  assert.throws(()=>windowsInput(()=>({status:1,stdout:''})),/Could not open/);
});
test('Windows fields mask both entries and accept a pasted test pair without opening a window',
  {skip:process.platform!=='win32'},()=>{
    const pair=windowsInput((exe,args,options)=>{
      const script=args.pop();
      const offline=script.replace('$form.ShowDialog()', `$form.DialogResult`).replace('try {',`
        if (!$idBox.UseSystemPasswordChar -or !$secretBox.UseSystemPasswordChar -or $save.Enabled) {throw 'unsafe fields'}
        $idBox.Text = 'rzp_live_wrong'
        $secretBox.Text = 'mock-only-secret'
        if ($save.Enabled) {throw 'live id accepted'}
        $idBox.Text = 'rzp_test_fixture'
        if (!$save.Enabled) {throw 'test id rejected'}
        $form.DialogResult = 'OK'
        try {`);
      assert(!offline.includes('ShowDialog('));
      const result=spawnSync(exe,[...args,offline],{...options,timeout:15000});
      assert.equal(result.status,0,result.stderr);
      return result;
    });
    assert.deepEqual(pair,[id,key]);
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
