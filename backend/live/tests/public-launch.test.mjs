import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import engine from '../../../dist/personalization-v1.js';
import details from '../../../dist/plan-details.js';
import pdf from '../../../dist/plan-pdf.js';

const source=f=>readFileSync(new URL('../../../dist/'+f,import.meta.url),'utf8');
const domain='.therealaarkay.workers.dev';
for(const state of ['paused','ready','offline','wrong-mode','unknown-host']){
  test('public questionnaire and links with '+state+' status',async()=>{
    const link={href:'start.html'},price={hidden:true},notice={hidden:false};
    const window={LeanPlanPersonalizer:engine,LeanPlanDetails:details,LeanPlanPDF:pdf};
    let calls=0;
    const sandbox={window,location:{hostname:state==='unknown-host'?'example.com':'leanislaw'+domain},AbortSignal,
      document:{querySelectorAll:()=>[link],querySelector:s=>s==='[data-pricing-checkout]'?price:
        s==='[data-checkout-availability]'?notice:null},
      fetch:async url=>{
        calls++;assert.equal(url,'https://leanislaw-payments-live'+domain+'/api/status');
        if(state==='offline')throw Error('Offline');
        return Response.json({checkoutReady:state!=='paused',mode:state==='wrong-mode'?'test':'live'});
      }};
    for(const f of ['payment-site.js','launch-state.js','plan-output-v1.js'])vm.runInNewContext(source(f),sandbox);
    const box={dataset:{},addEventListener(){}};
    const profile={age:'29',limitations:'none',goal:'muscle',height:'175',weight:'75',experience:'regular',
      days:'5',minutes:'45',equipment:'gym',activity:'mixed',diet:'mixed',allergyStatus:'none',allergies:'',
      avoid:'',prep:'20',budget:'250',obstacle:'consistency'};
    window.LeanPlanOutputV1.render(box,profile);
    assert(!box.innerHTML.includes('Download draft PDF'));
    await window.LeanLaunchReady;
    const open=state==='ready';
    assert.equal(link.href,open?'/live-checkout.html':'start.html');
    assert.equal(notice.hidden,open);
    assert.equal(price.hidden,!open);assert.equal(calls,state==='unknown-host'?0:1);
    assert.equal(box.innerHTML.includes('Download draft PDF'),!open);
    assert.equal(box.innerHTML.includes('Get my full plan PDF'),open);
    if(open){
      const model=details.enrich(engine.build(profile));
      assert(box.innerHTML.includes(model.details.weeks[0].title));
      assert.equal((box.innerHTML.match(/<article>/g)||[]).length,2);
      assert(!box.innerHTML.includes(model.details.weeks[3].action));
      assert(!box.innerHTML.includes(model.food.days[4].dinner));
    }
  });
}
for(const [site,mode] of [['leanislaw','live'],['leanislaw-staging','test']]){
  test(mode+' checkout loader waits for matching status before opening',async()=>{
    for(const statusMode of ['test','live']){
      const window={},scripts=[],gate={querySelector:()=>({})},workspace={hidden:true},banner={hidden:true};
      const context={window,location:{hostname:site+domain},document:{
        getElementById:id=>({'live-checkout-gate':gate,'live-checkout-workspace':workspace,'test-mode-banner':banner}[id]),
        createElement:()=>({}),head:{appendChild:s=>{scripts.push(s.src);s.onload();}}},fetch:async url=>{
          assert.equal(url,'https://leanislaw-payments-'+mode+domain+'/api/status');
          return Response.json({mode:statusMode,checkoutReady:true,amountPaise:9900,currency:'INR',turnstileSiteKey:'fixture_public_key'});
        }};
      vm.runInNewContext(source('payment-site.js'),context);
      await vm.runInNewContext(source('live-checkout-loader.js'),context);
      assert.equal(workspace.hidden,mode!==statusMode);
      assert.equal(scripts.includes('app.js?v=coaching'),mode===statusMode);
      assert.equal(banner.hidden,mode!=='test'||mode!==statusMode);
    }
  });
}
