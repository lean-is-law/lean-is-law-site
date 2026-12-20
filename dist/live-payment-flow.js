'use strict';
/*
 * REAL checkout UI, not activated in the website by default.
 * Only live-checkout-loader.js can enable it after /api/status reports READY.
 */
(function(){
  const cfg=window.LEAN_LIVE_CONFIG;
  const q=(root,key)=>root?.querySelector(key)||null;
  let session=null;
  function safe(s){return String(s??'').replace(/[&<>"']/g,
    x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[x]));}
  function say(s){const box=q(session?.target,'[data-pay-status]');if(box)box.textContent=s;}
  function displayCode(current,visible){
    if(!current||current!==session)return;
    const field=q(current.target,'[data-pay-code]');
    const toggle=q(current.target,'[data-pay-show]');
    if(!field||!toggle)return;
    field.value=visible?current.token||'':'';
    toggle.textContent=visible?'Hide code':'Show code';
  }
  function clearCheckout(){
    if(!session)return;
    const current=session;
    displayCode(current,false);
    session=null;
    current.token=current.receipt=current.email=current.answers=current.plan=null;
    for(const key of ['[data-pay-email]','[data-pay-email-confirm]']){
      const field=q(current.target,key);
      if(field)field.value='';
    }
    current.target.innerHTML='';
    if(current.widgetId!=null)window.turnstile?.remove?.(current.widgetId);
  }
  window.document?.addEventListener('visibilitychange',()=>{
    if(window.document.hidden)displayCode(session,false);
  });
  window.addEventListener?.('pagehide',clearCheckout);
  window.addEventListener?.('pageshow',event=>{
    if(event.persisted)window.location.reload();
  });
  const testErrors={
    checkout_unreachable:'The browser could not connect to the test checkout service.',
    checkout_response_invalid:'The test checkout service returned an unreadable response.',
    checkout_window_failed:'The website saved the order but could not open Razorpay.',
    challenge_failed:'Verification expired or failed. Refresh the page and try again.',
    challenge_unavailable:'The website could not reach Cloudflare verification.',
    profile_needs_review:'This profile needs review. Try a supported adult test example.',
    plan_build_failed:'The website could not build the test plan.',
    order_limit_unavailable:'The website could not check the order limit.',
    too_many_checkout_attempts:'Too many attempts. Try again in an hour.',
    order_preparation_failed:'The website could not prepare the order reference.',
    razorpay_auth_failed:'Razorpay rejected the test login. Check that both keys are from the same active test pair.',
    razorpay_access_denied:'Razorpay denied access. Check the test account permissions.',
    razorpay_order_rejected:'Razorpay rejected the order details.',
    razorpay_busy:'Razorpay is limiting requests. Please wait before trying again.',
    razorpay_unavailable:'The website could not get a valid response from Razorpay.',
    razorpay_order_mismatch:'Razorpay returned an unexpected order reference, receipt, amount or currency.',
    plan_snapshot_failed:'The website could not prepare a copy of the plan.',
    order_save_failed:'Razorpay created the order but the website could not save it.',
    checkout_not_enabled:'Test checkout is paused. Check the test site settings.'
  };
  async function api(path,body,token){
    if(!cfg||!/^https:\/\//.test(cfg.apiBase))throw Error('Checkout not configured');
    const response=await fetch(cfg.apiBase+path,{
      mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',
      method:body?'POST':'GET',
      headers:{...(body?{'Content-Type':'application/json'}:{}),
        ...(token?{'Authorization':'Bearer '+token}:{})},
      ...(body?{body:JSON.stringify(body)}:{})
    }).catch(()=>{throw Error('checkout_unreachable');});
    const data=await response.json().catch(()=>{throw Error('checkout_response_invalid');});
    if(!response.ok)throw Error(data.error||('Server error '+response.status));
    return data;
  }
  function potentialCandidate(answers){
    try{
      if(answers?.version&&answers.version===window.LeanPlanV2?.version){
        const model=window.LeanPlanV2.build(answers);
        return window.LeanPlanV2.eligible(model)&&(cfg.mode==='test'||model.details.suitableForSale===true);
      }
      const model=window.LeanPlanDetails.enrich(
        window.LeanPlanPersonalizer.build(answers));
      const p=model.profile||{};
      return model.status==='draft' &&
        (cfg.mode==='test'||model.details?.suitableForSale===true) &&
        model.workout?.status==='example'&&model.food?.status==='example' &&
        p.age>=18&&p.age<65&&p.limitations==='none'&&
        p.allergyStatus==='none'&&!p.allergies&&!p.avoid &&
        p.equipment!=='other';
    }catch{return false;}
  }
  async function paid(current,payload){
    if(session!==current||current.plan||current.confirming)return;
    // Retain only in this tab. Confirmation never starts another order.
    current.receipt??={
      razorpay_payment_id:payload.razorpay_payment_id,
      razorpay_order_id:payload.razorpay_order_id,
      razorpay_signature:payload.razorpay_signature
    };
    current.confirming=true;current.busy=true;
    const retry=q(current.target,'[data-pay-retry]');
    const back=q(current.target,'#back-to-profile');
    const button=q(current.target,'[data-pay-pay]');
    if(button)button.disabled=true;
    if(back)back.disabled=true;
    if(retry)retry.hidden=true;
    try{
      if(!current.token){
        say('Checking your payment with Razorpay. Please keep this tab open.');
        const proof=await api('/api/orders/verify',current.receipt);
        if(session!==current)return;
        if(!proof.access_token)throw Error('Missing confirmation');
        current.token=proof.access_token;
      }
      say('Payment confirmed. Saving your plan.');
      const data=await api('/api/plans/finalize',{answers:current.answers},current.token);
      if(session!==current)return;
      if(!data.plan)throw Error('Missing plan');
      saved(current,data.plan);
      current.receipt=null;
      if(back)back.disabled=false;
      say(data.emailDelivery==='sent'?
        'Payment verified. Your PDF has been sent to '+current.email+
        ' and is available to download here. Please check spam too.':
        'Payment verified and your PDF is saved. Email delivery is pending; '+
        'you can download it here now and use your recovery code later.');
    }catch{
      if(session===current){
        if(retry)retry.hidden=false;
        say((current.token?'Payment confirmed. Your plan could not be loaded. ':'We could not confirm your payment yet. ')+
          'Do not pay again. Retry here for free or contact support with your payment reference '+
          current.receipt.razorpay_payment_id+'.');
      }
    }finally{current.busy=false;current.confirming=false;}
  }
  function saved(current,model){
    if(session!==current)return;
    current.plan=model;
    const panel=q(current.target,'[data-pay-saved]');
    if(!panel)return;
    panel.hidden=false;
    const summary=q(panel,'[data-pay-summary]');
    if(summary)summary.textContent=
      'Your saved purchase contains '+(model.rulesVersion&&model.rulesVersion===window.LeanPlanV2?.version?model.workout.plannedDays:(model.workout?.schedule||[]).length)+
      ' activity days and '+(model.food?.days||[]).length+
      ' days of meal ideas.';
    displayCode(current,false);
    const pay=q(current.target,'[data-pay-pay]');
    if(pay)pay.disabled=true;
    say('Payment verified and one final plan saved. Keep your private recovery code.');
  }
  function acknowledged(target){return q(target,'[data-pay-consent]')?.checked===true&&q(target,'[data-pay-ack]')?.checked===true;}
  async function pay(current){
    if(session!==current||current.busy||current.plan||current.receipt)return;
    if(!acknowledged(current.target)){
      say('Read the service limits and tick both boxes before paying.');
      return;
    }
    const email=q(current.target,'[data-pay-email]')?.value?.trim().toLowerCase()||'';
    if(email.length>254||!/^\S+@\S+\.\S+$/.test(email)){
      say('Enter a valid email address for your purchase and support.');return;
    }
    const confirmation=q(current.target,'[data-pay-email-confirm]')?.value?.trim().toLowerCase()||'';
    if(email!==confirmation){
      say('The two email addresses do not match. Check them before paying.');return;
    }
    current.email=email;
    if(!window.Razorpay){say('Secure checkout did not load. Please refresh.');return;}
    const token=window.turnstile?.getResponse?.(current.widgetId);
    if(!token){say('Complete the verification challenge to continue.');return;}
    current.busy=true;
    let orderSaved=false;
    const btn=q(current.target,'[data-pay-pay]');if(btn)btn.disabled=true;
    const back=q(current.target,'#back-to-profile');if(back)back.disabled=true;
    try{
      say('Creating a secure ₹99 order on the server…');
      const order=await api('/api/orders',{answers:current.answers,email:current.email,turnstileToken:token,consent:true,acknowledgement:'P01'});
      if(session!==current)return;
      if(!order.razorpay_key_id?.startsWith(cfg.mode==='test'?'rzp_test_':'rzp_live_')||
        order.amount!==9900||order.currency!=='INR')
        throw Error('Checkout could not confirm the correct amount');
      orderSaved=true;
      if(!acknowledged(current.target))throw Error('consent_required');
      const checkout=new window.Razorpay({
        key:order.razorpay_key_id,
        order_id:order.order_id,
        amount:order.amount,
        currency:order.currency,
        name:'Lean is Law',
        description:'Personalised Workout Plan & Preference-Based Meal Ideas',
        prefill:{email:current.email},
        theme:{color:'#e42d48'},
        handler:response=>paid(current,response),
        modal:{ondismiss:()=>{
          if(session===current&&!current.receipt&&!current.plan){
            current.busy=false;if(btn)btn.disabled=!acknowledged(current.target);
            if(back)back.disabled=false;
            window.turnstile?.reset?.(current.widgetId);
            say('Checkout closed. If you were charged, check your email or contact support before trying again.');
          }
        }}
      });
      checkout.on('payment.failed',()=>{
        if(session===current&&!current.receipt&&!current.plan){
          say('Payment was not completed. Please review the Razorpay result before retrying.');
        }
      });
      checkout.open();
      say(cfg.mode==='test'?'Razorpay test checkout opened. Use a test payment method.':'Secure Razorpay checkout opened. Check the amount before paying.');
    }catch(error){
      if(session===current){
        current.busy=false;if(btn)btn.disabled=!acknowledged(current.target);
        if(back)back.disabled=false;
        window.turnstile?.reset?.(current.widgetId);
        if(error.message==='consent_required'){say('Refresh this page to read and accept the current terms.');return;}
        if(error.message==='use_configured_test_inbox'){say('Use the owner’s configured test inbox for both email fields.');return;}
        if(cfg.mode==='test'){
          const reason=orderSaved?'checkout_window_failed':error?.message;
          if(Object.hasOwn(testErrors,reason)){
            say('Test checkout stopped. '+testErrors[reason]);return;
          }
        }
        say('Checkout could not start. No payment was initiated. Please try again or contact support.');
      }
    }
  }
  function challenge(current,retries=0){
    if(session!==current)return;
    const holder=q(current.target,'[data-pay-turnstile]');
    if(!holder)return;
    if(window.turnstile?.render){
      try{
        current.widgetId=window.turnstile.render(holder,{
          sitekey:cfg.turnstileSiteKey,
          action:'lean_checkout',
          callback:()=>{if(session===current&&!current.busy&&!current.receipt&&!current.plan)say('Verification complete. Ready for checkout.');},
          'expired-callback':()=>{if(session===current&&!current.busy&&!current.receipt&&!current.plan)say('Verification expired. Complete it again.');}
        });
      }catch{say('Verification could not start. Refresh the page.');}
    }else if(retries<50)setTimeout(()=>challenge(current,retries+1),200);
    else say('Verification could not load. Check your browser settings.');
  }
  function start(target,answers){
    if(!window.LEAN_LIVE_CHECKOUT || !cfg || session?.busy||session?.receipt)return;
    clearCheckout();
    const current={target,answers:Object.freeze({...answers}),
      token:null,plan:null,widgetId:null,busy:false,email:null,receipt:null,confirming:false};
    session=current;
    const eligible=potentialCandidate(current.answers);
    const schema=answers.version&&answers.version===window.LeanV2Schema?.version?window.LeanV2Schema:null;
    const goal=schema?schema.labels('goals',answers.goals):answers.goal;
    const setup=schema?schema.label('equipment',answers.equipment):answers.equipment;
    const diet=schema?schema.labels('foods',answers.foods):answers.diet;
    target.innerHTML='<div class="v1-layout">'+
      '<div class="v1-hero"><p class="v1-kicker">LEAN IS LAW / SECURE PAYMENT</p>'+
      '<h2 tabindex="-1" data-outline-heading>Your plan, after one verified purchase.</h2>'+
      '<p>Personalised Workout Plan &amp; Preference-Based Meal Ideas · ₹99 once. No subscription. Check your answers now. A different plan requires a new purchase.</p></div>'+
      '<section class="v1-part"><h3>Your checkout details</h3>'+
      '<div class="v1-facts"><span><strong>Goal:</strong> '+safe(goal)+'</span>'+
      '<span><strong>Equipment:</strong> '+safe(setup)+'</span>'+
      '<span><strong>Days:</strong> '+safe(answers.days)+'</span>'+
      '<span><strong>Diet:</strong> '+safe(diet)+'</span></div>'+
      (eligible?'<p>₹99 is your final total. We prepare your plan before payment and release it after payment verification. Meal ideas do not include calorie targets or portion sizes.</p>'+
      '<p>No change-of-mind refunds after correct delivery. You can still report a missing, late or faulty plan or a duplicate charge. Your legal rights remain protected.</p>'+
      '<label for="lean-checkout-email" style="display:block;margin:20px 0 8px;font-weight:700">Email for your PDF and support</label>'+
      '<input id="lean-checkout-email" type="email" inputmode="email" autocomplete="email" required data-pay-email maxlength="254" placeholder="you@example.com" '+
      'style="display:block;width:100%;padding:14px;border:1px solid #bbb;border-radius:4px">'+
      '<label for="lean-checkout-email-confirm" style="display:block;margin:12px 0 8px;font-weight:700">Confirm email</label>'+
      '<input id="lean-checkout-email-confirm" type="email" inputmode="email" required data-pay-email-confirm maxlength="254" '+
      'placeholder="Enter your email again" style="display:block;width:100%;padding:14px;border:1px solid #bbb;border-radius:4px">'+
      '<p>Your purchased PDF will be emailed here as an attachment after verified payment. '+
      'Make sure this inbox belongs to you. We will also show your download immediately. No marketing emails.</p>'+
      '<p>Starting checkout sends your answers and email to Lean is Law. If you do not pay, the draft is scheduled for deletion after seven days. Your email, order reference and a digital fingerprint of your answers remain for payment checks and support.</p>'+
      '<label style="display:block;margin:20px 0"><input type="checkbox" autocomplete="off" required data-pay-consent> '+
      'I am aged 18–64 and in India. I consent to Lean is Law using my answers and email to check eligibility, prepare and deliver my plan, and support my order. I agree to the <a href="/terms.html" target="_blank" rel="noopener">Terms</a>, '+
      '<a href="/privacy.html" target="_blank" rel="noopener">Privacy Policy</a> and '+
      '<a href="/refund-policy.html" target="_blank" rel="noopener">Refund Policy</a>.</label>'+
      '<p><strong>Before you pay</strong> Rhythm Kumar has no formal personal training or nutrition certifications. No independently qualified trainer, dietitian or nutritionist has reviewed the content. Your workout and optional meal ideas come from predefined rules. This PDF provides general education, not medical advice, a prescribed diet or guaranteed results.</p>'+
      '<label style="display:block;margin:16px 0"><input type="checkbox" autocomplete="off" required data-pay-ack> I understand the founder’s qualifications, the lack of independent review and the limits of this automatic educational PDF. I accept the <a href="/terms.html#scope" target="_blank" rel="noopener">Terms &amp; Conditions</a>.</label>'+
      '<div data-pay-turnstile></div>'+
      '<button class="primary-button" type="button" disabled data-pay-pay>Pay ₹99 securely</button>':
      '<p>This profile needs individual review. No payment can be started for it.</p>')+
      '<p role="status" aria-live="polite" data-pay-status>'+
        (eligible?'Verification is loading.':'No payment started.')+'</p>'+
      '<div data-pay-retry hidden><button class="secondary-button" type="button" data-pay-confirm>Retry confirmation without paying again</button> '+
      '<a href="/contact.html" target="_blank" rel="noopener">Contact support</a></div></section>'+
      '<section class="v1-part" data-pay-saved hidden>'+
      '<h3>Payment confirmed — one plan saved</h3><p data-pay-summary></p>'+
      '<button type="button" class="primary-button" data-pay-pdf>Download purchased PDF</button>'+
      '<button type="button" class="secondary-button" data-pay-recheck>Re-check this saved plan</button>'+
      '<h4>Your private recovery code</h4>'+
      '<p>Keep this code somewhere private. Anyone with it can retrieve your saved plan. '+
      'Save it before refreshing, leaving or returning to your answers. Never send it to support.</p>'+
      '<input type="text" data-pay-code aria-label="Private recovery code" placeholder="Code hidden" readonly autocomplete="off" spellcheck="false" '+
      'style="width:100%;padding:12px;font-family:monospace;border:1px solid #bbb">'+
      '<button type="button" class="secondary-button" data-pay-show>Show code</button>'+
      '<button type="button" class="secondary-button" data-pay-copy>Copy private code</button>'+
      '<p><a href="/live-recover.html">Recover this plan later</a> using your saved code.</p></section>'+
      '<button type="button" id="back-to-profile" class="secondary-button">Back to answers</button>'+
      '</div>';
    const refreshPay=()=>{const b=q(target,'[data-pay-pay]');if(b)b.disabled=current.busy||!acknowledged(target);};
    for(const key of ['[data-pay-consent]','[data-pay-ack]'])q(target,key)?.addEventListener?.('change',refreshPay);
    refreshPay();
    q(target,'[data-pay-pay]')?.addEventListener('click',()=>pay(current));
    q(target,'#back-to-profile')?.addEventListener('click',()=>{
      if(session===current&&!current.busy&&!current.receipt)clearCheckout();
    });
    q(target,'[data-pay-confirm]')?.addEventListener('click',()=>{if(current.receipt)return paid(current,current.receipt);});
    q(target,'[data-pay-pdf]')?.addEventListener('click',()=>{
      if(!current.plan)return say('No verified saved plan available.');
      try{
        window.LeanPlanPDF.download(current.plan,'lean-is-law-purchased-plan.pdf');
        say('Downloaded your purchased plan.');
      }catch{say('The PDF is temporarily unavailable. Your purchase remains saved. Use your recovery code to return later.');}
    });
    q(target,'[data-pay-recheck]')?.addEventListener('click',async()=>{
      try{
        if(!current.token)throw Error('Missing private code');
        const response=await api('/api/plans/me',null,current.token);
        saved(current,response.plan);
      }catch{if(session===current)say('Could not retrieve the stored plan. Please use recovery or contact support.');}
    });
    q(target,'[data-pay-show]')?.addEventListener('click',()=>{
      if(current.token)displayCode(current,!q(target,'[data-pay-code]')?.value);
    });
    q(target,'[data-pay-copy]')?.addEventListener('click',async()=>{
      if(!current.token)return;
      displayCode(current,false);
      try{await navigator.clipboard.writeText(current.token);
        if(session===current)say('Private recovery code copied. Store it safely, then clear your clipboard.');}
      catch{if(session===current)say('Copy unavailable. Choose Show code and copy it privately.');}
    });
    if(eligible)challenge(current);
  }
  window.LeanPurchaseLive=Object.freeze({start});
})();
