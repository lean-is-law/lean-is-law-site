'use strict';
/* This loader is the only entry point for the unlaunched REAL checkout page.
   No questionnaire or customer-data scripts load until the API confirms ready. */
(async function(){
  const site=window.LeanPaymentSite;
  if(!site)return;
  const {api,mode}=site;
  const gate=document.getElementById('live-checkout-gate');
  const workspace=document.getElementById('live-checkout-workspace');
  if(!gate||!workspace)return;
  const message=gate.querySelector('p');
  const close=reason=>{gate.hidden=false;workspace.hidden=true;
    if(message)message.textContent=reason||'Checkout is not accepting real payments.';};
  const load=url=>new Promise((resolve,reject)=>{
    const s=document.createElement('script');
    s.src=url;s.async=false;
    s.onload=resolve;s.onerror=()=>reject(Error('Required checkout script unavailable'));
    document.head.appendChild(s);
  });
  close('Checking whether the verified payment and plan service is ready…');
  try{
    const response=await fetch(api+'/api/status',{method:'GET',mode:'cors',
      cache:'no-store',credentials:'omit'});
    if(!response.ok)throw Error('Checkout unavailable');
    const status=await response.json();
    if(status.checkoutReady!==true||status.mode!==mode||
       status.currency!=='INR'||status.amountPaise!==9900||
       typeof status.turnstileSiteKey!=='string'||
       status.turnstileSiteKey.length<8||
       status.turnstileSiteKey.startsWith('CREATE_')){
      close('Real checkout is not active. Your details are not being collected here.');
      return;
    }
    window.LEAN_LIVE_CONFIG=Object.freeze({
      apiBase:api,mode,turnstileSiteKey:status.turnstileSiteKey,
      amountPaise:9900,currency:'INR'
    });
    // Version is chosen by the server; the old customer flow remains the default.
    const v2=status.activeRulesVersion==='lean-v2-2026-12-draft';
    if(v2){
      await load('plan-v2-schema.js');
      await load('plan-v2-catalog.js');
      await load('plan-v2.js');
      if(mode==='live'&&!window.LeanPlanV2?.PROFESSIONALLY_REVIEWED){close('The revised plan is awaiting review.');return;}
    }else{
      await load('plan-engine.js');
      await load('personalization-v1.js?v=2');
      await load('plan-details.js?v=1');
    }
    await load('plan-pdf.js?v=3&v2=3');
    await load('https://checkout.razorpay.com/v1/checkout.js');
    await load('https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit');
    await load('live-payment-flow.js?v=2&v2=3');
    window.LEAN_LIVE_CHECKOUT=true;
    document.getElementById('test-mode-banner').hidden=mode!=='test';
    gate.hidden=true;
    workspace.hidden=false;
    if(v2)await load('app-v2.js');
    else await load('app.js?v=coaching');
  }catch{
    close('Real checkout is not active. No payments or personal details have been submitted.');
  }
})();
