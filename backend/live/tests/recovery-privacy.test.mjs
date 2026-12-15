import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=ext=>readFileSync(new URL('../../../dist/live-recover.'+ext,import.meta.url),'utf8');
const token='b'.repeat(64);
function open(){
  const fields={},listeners={},api='https://fixture.invalid',requests=[];
  let downloads=0,resolve;
  const getElementById=id=>fields[id]??={value:'',addEventListener(name,callback){this[name]=callback;}};
  const window={LeanPaymentSite:{api},LeanPlanPDF:{download:()=>downloads++},
    addEventListener:(event,handler)=>listeners[event]=handler};
  runInNewContext(source('js'),{window,document:{getElementById},fetch:(url,opts)=>{
    requests.push({url,opts});return new Promise(r=>{resolve=r;});
  }});
  const submit=()=>fields.restore.submit({preventDefault(){}});
  const finish=()=>resolve(Response.json({plan:{workout:{schedule:[{}]},food:{}}}));
  return {fields,listeners,requests,submit,finish,downloads:()=>downloads};
}
test('recovery masks the code, clears it on success and lets the buyer remove the plan',async()=>{
  assert(source('html').includes('id="code" type="password"'));
  const t=open(),f=t.fields;
  f['show-code'].checked=true;f['show-code'].change();assert.equal(f.code.type,'text');
  f.code.value=token;
  const pending=t.submit();t.finish();await pending;
  const [{url,opts}]=t.requests;
  assert.equal(url,'https://fixture.invalid/api/plans/me');
  assert.equal(opts.headers.Authorization,'Bearer '+token);
  assert.equal(opts.redirect,'error');assert.equal(opts.cache,'no-store');
  assert.equal(f.code.type,'password');assert.equal(f.code.value,'');
  assert.equal(f.result.hidden,false);f.download.click();assert.equal(t.downloads(),1);
  f.clear.click();assert.equal(f.result.hidden,true);assert.equal(f.summary.textContent,'');
  f.download.click();assert.equal(t.downloads(),1);
});
test('a late recovery response cannot reopen the plan after navigation or changed input',async()=>{
  for(const change of ['navigate','edit']){
    const t=open(),f=t.fields;
    f.code.value=token;const pending=t.submit();
    if(change==='navigate'){t.listeners.pagehide();t.listeners.pageshow({persisted:true});assert.equal(f.code.value,'');}
    else{f.code.value='a';f.code.input();}
    t.finish();await pending;
    assert.equal(f.result.hidden,true);assert.equal(f.lookup.disabled,false);
    f.download.click();assert.equal(t.downloads(),0);
  }
});
