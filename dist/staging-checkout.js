'use strict';
/*
 * Staging-only real questionnaire -> Razorpay TEST checkout -> D1 saved plan.
 * Enabled only when loaded by /sandbox-intake; the live questionnaire never
 * includes this script or LEAN_STAGING_ONLY.
 *
 * Important: educational sample only. No real customer data or real money.
 * No plan/PDF is shown here until the entitlement-backed server response.
 */
(function(){
  const SITEKEY='1x00000000000000000000AA';
  const $=(root,query)=>root && root.querySelector(query);
  const esc=value=>String(value==null?'':value).replace(/[&<>"']/g,
    c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[c]));
  let current=null;
  let marker=0;
  const status=(text)=>{
    const el=current && $(current.target,'[data-stage-status]');
    if(el)el.textContent=text;
  };
  const eligible=profile=>{
    const engine=window.LeanPlanPersonalizer;
    const details=window.LeanPlanDetails;
    const pdf=window.LeanPlanPDF;
    if(!engine||!details||!pdf)return false;
    try{
      return pdf.eligible(details.enrich(engine.build(profile)));
    }catch{return false;}
  };
  async function request(path,body,access){
    const response=await fetch(path,{
      method:body?'POST':'GET',
      headers:{
        ...(body?{'Content-Type':'application/json'}:{}),
        ...(access?{'Authorization':'Bearer '+access}:{})
      },
      ...(body?{body:JSON.stringify(body)}:{})
    });
    const data=await response.json();
    if(!response.ok){
      const step=data.stage?' [step: '+data.stage+']':'';
      throw Error((data.error||'API request failed')+step);
    }
    return data;
  }
  function renderChallenge(session,attempts=0){
    if(current!==session || session.renderMarker!==marker)return;
    const mount=$(session.target,'[data-stage-challenge]');
    if(!mount)return;
    if(window.turnstile && typeof window.turnstile.render==='function'){
      try{
        session.widgetId=window.turnstile.render(mount,{
          sitekey:SITEKEY,
          callback:()=>{
            if(current===session)status('Test challenge completed. Ready for a simulated ₹99 checkout.');
          },
          'expired-callback':()=>{
            if(current===session)status('The test challenge expired. Complete it again to continue.');
          }
        });
      }catch(error){
        status('Could not initialise the test challenge. Reload the staging page.');
      }
    }else if(attempts<70){
      setTimeout(()=>renderChallenge(session,attempts+1),200);
    }else{
      status('The test challenge did not load. Check your connection or browser blocker.');
    }
  }
  function showSaved(session,model){
    if(current!==session)return;
    session.saved=model;
    const area=$(session.target,'[data-stage-success]');
    if(!area)return;
    area.hidden=false;
    const count=(model.workout && model.workout.schedule || []).length;
    const meals=(model.food && model.food.days || []).length;
    $(area,'[data-stage-plan-summary]').textContent=
      count+' selected training/activity days and '+meals+' daily meal outlines. '+
      'This is the exact plan stored for the completed test purchase.';
    const buy=$(session.target,'[data-stage-pay]');
    if(buy)buy.disabled=true;
    const recoveryField=$(area,'[data-stage-recovery-code]');
    if(recoveryField && session.token)recoveryField.value=session.token;
    status('Razorpay test payment verified. One final plan saved in Cloudflare D1.');
    area.scrollIntoView({block:'nearest',behavior:'smooth'});
  }
  async function paid(session,response){
    if(current!==session)return;
    try{
      status('Confirming the Razorpay signature and captured TEST payment…');
      const verified=await request('/api/orders/verify',{
        razorpay_order_id:response.razorpay_order_id,
        razorpay_payment_id:response.razorpay_payment_id,
        razorpay_signature:response.razorpay_signature
      });
      if(current!==session)return;
      session.token=verified.access_token;
      status('Test payment confirmed. Saving one final plan for these answers…');
      const saved=await request('/api/plans/finalize',{answers:session.answers},session.token);
      if(current!==session)return;
      showSaved(session,saved.plan);
    }catch(error){
      if(current===session){
        status('Verification not finished: '+error.message+
          '. A captured payment is required before a plan can be downloaded.');
        const buy=$(session.target,'[data-stage-pay]');
        if(buy)buy.disabled=false;
      }
    }finally{
      if(current===session)session.busy=false;
    }
  }
  async function checkout(session){
    if(current!==session || session.busy || session.saved)return;
    if(!window.Razorpay){
      status('Razorpay Test Mode script has not loaded. Refresh or check browser blockers.');
      return;
    }
    const widget=window.turnstile;
    const challenge=widget?.getResponse?.(session.widgetId);
    if(!challenge){
      status('Complete the Cloudflare test challenge first.');
      return;
    }
    session.busy=true;
    const button=$(session.target,'[data-stage-pay]');
    if(button)button.disabled=true;
    try{
      status('Creating an order for your answers at the server-controlled ₹99 TEST amount…');
      const order=await request('/api/orders',{
        answers:session.answers,turnstileToken:challenge
      });
      if(current!==session)return;
      if(!order.razorpay_key_id?.startsWith('rzp_test_')||
         order.amount!==9900||order.currency!=='INR'){
        throw Error('Only the fixed ₹99 Razorpay TEST order is allowed.');
      }
      status('TEST checkout opened. Use simulated payment details only.');
      const payment=new window.Razorpay({
        key:order.razorpay_key_id,
        order_id:order.order_id,
        amount:order.amount,currency:order.currency,
        name:'Lean is Law',
        description:'Simulated ₹99 questionnaire purchase — no real money',
        theme:{color:'#e42d48'},
        handler:answer=>paid(session,answer),
        modal:{ondismiss:()=>{
          if(current===session && !session.token && !session.saved){
            session.busy=false;
            if(button)button.disabled=false;
            status('Test checkout closed without a verified plan. You may try again.');
          }
        }}
      });
      payment.on('payment.failed',event=>{
        if(current===session){
          session.busy=false;
          if(button)button.disabled=false;
          status('Razorpay reported a failed test payment: '+
            (event.error?.description||'Please try again.'));
        }
      });
      payment.open();
    }catch(error){
      if(current===session){
        session.busy=false;
        if(button)button.disabled=false;
        status('Could not open TEST checkout: '+error.message);
      }
    }
  }

  function start(target,answers) {
    if(!window.LEAN_STAGING_ONLY)return;
    const copy=Object.freeze({...answers});
    const session={
      target,answers:copy,renderMarker:++marker,
      busy:false,token:null,saved:null,widgetId:null
    };
    current=session;
    const canPurchase=eligible(copy);
    const desc=canPurchase?
      'Your answers have passed this limited demonstration eligibility check. '+
      'The server will check them again before accepting a simulated payment.':
      'This profile needs individual review or has unsupported answers. '+
      'No automatic test purchase or complete PDF is available for it.';
    target.innerHTML='<div class="v1-layout">'+
      '<div class="v1-hero"><p class="v1-kicker">LEAN IS LAW / RAZORPAY TEST MODE</p>'+
      '<h2 tabindex="-1" data-outline-heading>Your answers. One test purchase.</h2>'+
      '<p>Complete a simulated ₹99 checkout to obtain a saved, personalised draft PDF. No real charges.</p></div>'+
      '<div class="v1-caution"><strong>Fictional profiles only.</strong> '+
      'This is a development test. Plans are not professionally approved. '+
      'Do not enter real health information or real payment credentials.</div>'+
      '<section class="v1-part"><h3>Questionnaire → simulated checkout</h3>'+
      '<p>'+esc(desc)+'</p>'+
      '<div class="v1-facts">'+
      '<span><strong>Goal:</strong> '+esc(copy.goal)+'</span>'+
      '<span><strong>Equipment:</strong> '+esc(copy.equipment)+'</span>'+
      '<span><strong>Experience:</strong> '+esc(copy.experience)+'</span>'+
      '<span><strong>Days:</strong> '+esc(copy.days)+'</span>'+
      '<span><strong>Diet:</strong> '+esc(copy.diet)+'</span></div>'+
      (canPurchase?
        '<div data-stage-challenge style="margin:20px 0"></div>'+
        '<button type="button" class="primary-button" data-stage-pay>Continue with ₹99 TEST payment</button>':
        '<p class="v1-caution">This test generator cannot safely complete this profile automatically. You can return and edit the example answers.</p>')+
      '<p class="v1-subtle" role="status" aria-live="polite" data-stage-status>'+
        (canPurchase?'The Cloudflare test challenge is loading.':'No payment started.')+
      '</p></section>'+
      '<section class="v1-part" data-stage-success hidden>'+
      '<p class="v1-kicker">PAYMENT CONFIRMED / STORED IN D1</p>'+
      '<h3>Your one finalised plan is ready</h3>'+
      '<p data-stage-plan-summary></p>'+
      '<div class="v1-actions">'+
      '<button type="button" class="button dark-button" data-stage-pdf>Download saved test PDF</button>'+
      '<button type="button" class="button outline-button" data-stage-again>Re-check same saved plan</button>'+
      '</div><div style="border:1px solid #ddd1d4;border-radius:6px;padding:15px;margin:18px 0">'+
      '<h4>Keep your private test recovery code</h4>'+
      '<p class="v1-subtle">Copy this code somewhere private. It acts like a password for this specific saved plan. Never share it. It will disappear if you refresh or close this tab.</p>'+
      '<label for="stage-recovery-code" style="display:block;margin-bottom:6px">Your test recovery code</label>'+
      '<input id="stage-recovery-code" data-stage-recovery-code type="text" readonly autocomplete="off" spellcheck="false" style="display:block;width:100%;font:13px monospace;max-width:100%;padding:12px;border:1px solid #cbbdc1;border-radius:5px;overflow-wrap:anywhere">'+
      '<button type="button" class="button outline-button" data-stage-copy-code style="margin-top:10px">Copy recovery code</button>'+
      '<p class="v1-subtle">To download it later, open <a href="/sandbox-recover">Recover saved test PDF</a> and paste your code. Recovery does not create a second plan or charge again.</p>'+
      '</div><p class="v1-subtle">Only the authenticated server-saved plan is downloadable. '+
      'The code is not stored by this browser and must be retained privately if you want access after refreshing.</p></section>'+
      '<section class="v1-part v1-boundary"><h3>Before any real launch</h3>'+
      '<p>Complete independent trainer and dietitian review, live-payment safeguards, '+
      'refund/dispute processing, and a secure way to recover a purchase. '+
      'The original website still offers an unreviewed free demonstration PDF.</p></section>'+
      '<button type="button" class="secondary-button" id="back-to-profile">Back to my answers</button>'+
      '</div>';
    const pay=$(target,'[data-stage-pay]');
    if(pay)pay.addEventListener('click',()=>checkout(session));
    const download=$(target,'[data-stage-pdf]');
    if(download)download.addEventListener('click',()=>{
      try{
        if(!session.saved)throw Error('No verified plan saved for this test purchase.');
        if(!window.LeanPlanPDF)throw Error('The PDF generator did not load.');
        window.LeanPlanPDF.download(session.saved,'lean-is-law-test-questionnaire-plan.pdf');
        status('Downloaded the same verified saved test PDF.');
      }catch(error){status('Download unavailable: '+error.message);}
    });
    const copyCode=$(target,'[data-stage-copy-code]');
    if(copyCode)copyCode.addEventListener('click',async()=>{
      if(!session.token){status('No payment recovery code available.');return;}
      try{
        if(navigator.clipboard && navigator.clipboard.writeText){
          await navigator.clipboard.writeText(session.token);
          status('Private test recovery code copied. Store it somewhere safe, not in a public link.');
        }else{
          const field=$(target,'[data-stage-recovery-code]');
          if(field){field.focus();field.select();}
          status('Select and copy your recovery code manually, then store it privately.');
        }
      }catch{
        const field=$(target,'[data-stage-recovery-code]');
        if(field){field.focus();field.select();}
        status('Clipboard unavailable. Your recovery code is selected for manual copying.');
      }
    });
    const recheck=$(target,'[data-stage-again]');
    if(recheck)recheck.addEventListener('click',async()=>{
      try{
        if(!session.token)throw Error('The entitlement token is no longer available.');
        status('Checking the same saved plan with Cloudflare D1…');
        const result=await request('/api/plans/me',null,session.token);
        if(current===session)showSaved(session,result.plan);
      }catch(error){status('Re-check failed: '+error.message);}
    });
    if(canPurchase)renderChallenge(session);
  }
  window.LeanPurchaseTest=Object.freeze({start});
})();
