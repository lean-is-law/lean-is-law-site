'use strict';
// Offline browser coverage using the Chrome binary provided on Linux CI.
const test=require('node:test'),assert=require('node:assert/strict');
const {mkdtempSync,readFileSync,writeFileSync,rmSync,existsSync}=require('node:fs');
const {join}=require('node:path'),{tmpdir}=require('node:os'),{pathToFileURL}=require('node:url');
const {execFileSync}=require('node:child_process');
const chrome=['/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/usr/lib/chromium/chromium'].find(existsSync);

function runInBrowser(){
  const q=selector=>document.querySelector(selector);
  const check=(ok,reason)=>{if(!ok)throw Error(reason);};
  function step(n,choices){
    check(q('#step-count').innerText==='Step '+n+' of 10','Step '+n+' '+q('#form-error').textContent);
    for(const pair of choices.split(' ')){
      const [name,value]=pair.split('=');
      const target=q('input[name="'+name+'"][value="'+value+'"]');
      check(target&&target.closest('label').offsetHeight>0,'Invisible '+pair);
      target.closest('label').click();
    }
    check(document.documentElement.scrollWidth<=innerWidth+1,'Overflow at '+n+' width '+innerWidth);
    q('#next-button').click();
  }
  try{
    check(innerWidth===Number(window.frameElement.width),'Unexpected viewport '+innerWidth);
    q('[name=age]').value='28';q('[name=age]').dispatchEvent(new Event('input',{bubbles:true}));
    step(1,'limitations=none');
    step(2,'goals=strength goals=core priority=strength');
    step(3,'impact=low floor=standing');
    step(4,'experience=returning familiar=strength');
    step(5,'days=2 weekdays=Monday weekdays=Thursday minutes=30');
    step(6,'equipment=dumbbells dumbbellCount=one dumbbellType=fixed supports=none');
    step(7,'movement=seated effort=light existing=no');
    step(8,'foods=plant allergyStatus=none exclusions=none staple=rice');
    step(9,'mealSource=prepared obstacle=food');
    check(q('#step-count').innerText==='Step 10 of 10','Review unavailable');
    q('[data-group="review-6"] summary').click();
    q('[data-edit="6"]').click();
    step(6,'equipment=bodyweight supports=none');
    q('.v2-consent').click();
    q('#next-button').click();
    const facts=q('.v1-facts')?.innerText||'';
    check(facts.includes('Strength')&&facts.includes('Core')&&facts.includes('Bodyweight')&&facts.includes('Plant-based'),'Checkout fields '+facts+' '+q('#form-error').textContent);
    check(q('[data-pay-pay]')?.innerText.includes('₹99'),'Wrong price');
    const ack=q('[data-pay-ack]'),terms=q('[data-pay-consent]'),pay=q('[data-pay-pay]');
    check(ack.required&&!ack.checked&&!terms.checked&&pay.disabled,'Consent must start empty');
    terms.click();check(pay.disabled,'No acknowledgement');
    ack.click();check(!pay.disabled,'Both accepted');
    ack.click();check(pay.disabled,'Acknowledgement withdrawn');
    check(document.documentElement.scrollWidth<=innerWidth+1,'Checkout overflow '+innerWidth);
    q('#back-to-profile').click();
    check(q('[name=confirmed]')&&!q('[name=confirmed]').checked,'Return to review');
    parent.document.body.textContent='PASS-V2-BROWSER';
  }catch(error){parent.document.body.textContent='FAIL-V2-BROWSER '+error.message;}
}

test('Chrome renders all ten V2 steps and checkout at 320, 360, 390 and 1280 pixels',{skip:!chrome&&!process.env.GITHUB_ACTIONS},()=>{
  assert(chrome,'Chrome required for CI browser test');
  const dir=mkdtempSync(join(tmpdir(),'lean-v2-'));
  try{
    const read=name=>readFileSync(join(__dirname,'../dist',name),'utf8');
    let html=read('live-checkout.html').replace(/<script[^>]*><\/script>/g,'').replace(/<link rel="icon"[^>]*>/,'')
      .replace(/<link rel="stylesheet" href="([^"?]+)[^"]*">/g,(_,name)=>'<style>'+read(name)+'</style>');
    const scripts=['plan-v2-schema.js','plan-v2-catalog.js','plan-v2.js','plan-pdf.js','live-payment-flow.js','app-v2.js'];
    html=html.replace('</body>',()=>`<script>
      window.LEAN_LIVE_CHECKOUT=true;window.LEAN_LIVE_CONFIG={mode:'test'};
      window.turnstile={render:()=>0,remove:()=>{}};
      document.getElementById('live-checkout-gate').hidden=true;
      document.getElementById('live-checkout-workspace').hidden=false;
      </script>`+scripts.map(n=>'<script>'+read(n)+'</script>').join('\n')+
      '<script>('+runInBrowser.toString()+')()</script></body>');
    const page=join(dir,'index.html');
    for(const width of [320,360,390,1280]){
      const doc=html.replaceAll('&','&amp;').replaceAll('"','&quot;');
      writeFileSync(page,'<!doctype html><html><body><iframe width="'+width+'" height="850" srcdoc="'+doc+'"></iframe></body></html>');
      const output=execFileSync(chrome,['--headless','--disable-background-networking','--no-first-run',
        '--user-data-dir='+join(dir,'profile'), '--hide-scrollbars','--window-size=1400,950',
        '--dump-dom',pathToFileURL(page).href+'#'+width],{encoding:'utf8',timeout:25000,stdio:['ignore','pipe','pipe']});
      assert(/<body>PASS-V2-BROWSER\s*<\/body>/.test(output),output.slice(-380));
    }
  }finally{rmSync(dir,{recursive:true,force:true});}
});
