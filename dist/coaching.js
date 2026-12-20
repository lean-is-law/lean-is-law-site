'use strict';
(()=>{
  const $=id=>document.getElementById(id),site=window.LeanPaymentSite;
  const stages=['when','goals','review','result'];
  const format=(ms,options)=>new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',...options}).format(ms);
  const time=t=>format(t,{hour:'numeric',minute:'2-digit',hour12:true}).toUpperCase();
  const date=t=>format(t,{weekday:'short',day:'numeric',month:'short',year:'numeric'});
  const label=t=>date(t)+' · '+time(t)+' IST';
  let days=[],page=0,slot,info,widget,token='',busy=false,order,payment,secondPart=false;
  const notice=86400000;
  const closed='Booking for that hour has closed. Please choose a session more than 24 hours away.';
  let offset=0,expiryTimer,selectedDay;
  const now=()=>Date.now()+offset;
  const open=t=>t>now()+notice;
  // Keep the server authoritative even when the customer's device clock is wrong.
  function syncClock(data){
    if(Number.isSafeInteger(data.serverNow))offset=data.serverNow-Date.now();
  }
  const tell=(text='',retry)=>{
    $('status').textContent=text;
    $('retry').textContent='Try again';
    $('retry').hidden=!retry;
    $('retry').onclick=retry||null;
  };
  function show(step){
    tell();
    stages.forEach((id,i)=>$(id).hidden=i!==step);
    document.querySelectorAll('.steps li').forEach((li,i)=>{
      if(i===Math.min(step,2))li.setAttribute('aria-current','step');
      else li.removeAttribute('aria-current');
    });
    if(step||info)$(stages[step]).querySelector('h2').focus();
  }
  async function api(path,data){
    const response=await fetch(site.api+'/api/coaching/'+path,{
      cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(30000),
      ...(data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})
    });
    const value=await response.json();
    if(!response.ok)throw Error(value.error);
    return value;
  }
  function button(text,pressed,click){
    const b=document.createElement('button');
    b.textContent=text;
    b.setAttribute('aria-pressed',pressed);
    b.onclick=click;
    return b;
  }
  function calendar(index){
    const list=days.slice(page,page+7);
    selectedDay=date(list[index][0]);
    $('month').textContent=[...new Set(list.map(([t])=>format(t,{month:'long',year:'numeric'})))].join(' – ');
    $('prev').disabled=page===0;
    $('next').disabled=page+7>=days.length;
    $('dates').replaceChildren(...list.map(([t],i)=>{
      const b=button(format(t,{weekday:'short'}),i===index,()=>{
        slot=null;calendar(i);$('dates').children[i].focus();
      });
      b.setAttribute('aria-label',date(t));
      const num=document.createElement('b');
      num.textContent=format(t,{day:'numeric'});b.append(num);
      return b;
    }));
    $('times').replaceChildren(...list[index].map(t=>button(time(t),slot===t,event=>{
      if(!open(t))return load(closed);
      slot=t;
      for(const b of $('times').children)b.setAttribute('aria-pressed',b===event.currentTarget);
      $('go').disabled=false;
      tell();
    })));
    $('go').disabled=!slot;
  }
  $('prev').onclick=()=>{page-=7;slot=null;calendar(0);};
  $('next').onclick=()=>{page+=7;slot=null;calendar(0);};
  function refreshTimes(){
    clearTimeout(expiryTimer);
    if(!info||!days.length||busy||payment)return;
    if(slot&&!open(slot))return load(closed);
    const remaining=info.slots.filter(open);
    if(!remaining.length)return load();
    if(remaining.length!==info.slots.length){
      info.slots=remaining;
      days=days.map(day=>day.filter(open)).filter(day=>day.length);
      if(!days.length)return load();
      const index=Math.max(0,days.findIndex(day=>date(day[0])===selectedDay));
      page=index-index%7;
      calendar(index%7);
    }
    expiryTimer=setTimeout(refreshTimes,Math.max(1,remaining[0]-notice-now()));
  }
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden)refreshTimes();
  });
  async function load(note=''){
    clearTimeout(expiryTimer);
    days=[];
    show(0);$('picker').hidden=true;slot=null;page=0;
    tell('Checking availability…');
    try{
      const data=await api('slots');
      if(data.mode!==site.mode||data.amount!==49900||data.currency!=='INR'||data.duration!==60||
        data.questions.length!==10||!data.siteKey||!data.followUps||
        !data.questions[0].slice(1).every(goal=>Array.isArray(data.followUps[goal])))throw Error();
      syncClock(data);
      data.slots=data.slots.filter(open);
      if(!data.slots.length)return tell('No sessions are available in the next two weeks. Please check back later.',()=>load());
      if(!info||JSON.stringify(info.questions)!==JSON.stringify(data.questions)||
        JSON.stringify(info.followUps)!==JSON.stringify(data.followUps))quiz(data);
      info=data;
      const groups=new Map();
      for(const t of info.slots){
        if(!groups.has(date(t)))groups.set(date(t),[]);
        groups.get(date(t)).push(t);
      }
      days=[...groups.values()];calendar(0);
      $('picker').hidden=false;tell(note);
      refreshTimes();
    }catch{tell('We can’t show available times right now. Please try again later.',()=>load());}
  }
  function quiz({questions,followUps}){
    const fields=questions.map(()=>document.createElement('fieldset'));
    function renderQuestion(i,[prompt,...options]){
      const f=fields[i],legend=document.createElement('legend'),group=document.createElement('div');
      group.className='options';
      legend.textContent=(i+1)+'. '+prompt;
      f.replaceChildren(legend,group);
      for(const option of options){
        const l=document.createElement('label'),input=document.createElement('input');
        input.type='radio';input.name='q'+i;input.value=option;input.required=true;
        if(i===0)input.onchange=()=>{
          if(input.checked)renderQuestion(1,followUps[option]);
        };
        l.className='choice';l.append(input,option);group.append(l);
      }
    }
    questions.forEach((q,i)=>renderQuestion(i,i===1?['Choose your goal above to see the next question.']:q));
    $('questions').replaceChildren(...fields);
  }
  function showPart(second){
    secondPart=second;
    Array.from($('questions').children).forEach((field,i)=>{
      field.hidden=second?i<5:i>=5;
      // Keep the first five enabled on the second screen for FormData.
      field.disabled=!second&&i>=5;
    });
    $('quiz-progress').textContent=second?'Questions 6–10 of 10':'Questions 1–5 of 10';
    $('goals').querySelector('h2').textContent=second?'Plan your week':'Your starting point';
    $('quiz-note').textContent=second?'Choose what fits a busy week and what you want to solve first on the call.':
      'Choose one answer per question. Your coach will use these answers to prepare for your call.';
    $('change').textContent=second?'← Back':'← Time';
    $('quiz-next').textContent=second?'Review booking →':'Continue →';
    show(1);
  }
  $('go').onclick=()=>{if(slot)open(slot)?showPart(false):load(closed);};
  $('change').onclick=()=>secondPart?showPart(false):load();
  $('edit').onclick=()=>load();
  $('back').onclick=()=>showPart(true);
  const acknowledged=()=>$('consent').checked===true&&$('acknowledgement').checked===true;
  $('consent').onchange=$('acknowledgement').onchange=()=>lock(busy);
  function lock(value){
    busy=value;
    for(const k of ['back','edit','email','consent','acknowledgement'])$(k).disabled=value;
    $('pay').disabled=value||!acknowledged()||!token||!slot||!open(slot);
  }
  function script(url){
    return new Promise((resolve,reject)=>{
      const s=document.createElement('script');s.src=url;s.onload=resolve;s.onerror=reject;document.head.append(s);
    });
  }
  async function ready(){
    token='';lock(false);tell('Preparing secure checkout…');
    try{
      if(!window.Razorpay)await script('https://checkout.razorpay.com/v1/checkout.js');
      if(!window.turnstile)await script('https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit');
      if(widget!=null)window.turnstile.remove(widget);
      tell();
      widget=window.turnstile.render('#challenge',{sitekey:info.siteKey,action:'lean_checkout',size:'flexible',
        callback:value=>{if(!busy){token=value;lock(false);tell();}},
        'expired-callback':()=>{token='';lock(busy);},
        'error-callback':()=>{token='';lock(busy);tell('Verification failed. Please try again.',ready);}
      });
    }catch{tell('Could not load secure checkout. Check your connection and try again.',ready);}
  }
  $('quiz').onsubmit=e=>{
    e.preventDefault();
    if(!slot||!open(slot))return load(closed);
    const values=[...new FormData($('quiz')).values()];
    if(values.length!==(secondPart?10:5))return tell('Please answer each question to continue.');
    if(!secondPart)return showPart(true);
    $('answer-list').replaceChildren(...values.flatMap((value,i)=>{
      const prompt=document.createElement('dt'),answer=document.createElement('dd');
      prompt.textContent=(i===1?info.followUps[values[0]]:info.questions[i])[0];
      answer.textContent=value;
      return [prompt,answer];
    }));
    $('acknowledgement').checked=$('consent').checked=false;
    show(2);$('chosen').textContent=label(slot);
    $('deadline').textContent='Confirm payment before '+label(slot-notice)+'.';
    ready();
  };
  async function verify(){
    show(3);
    $('reference').textContent='Order '+order.order_id;
    $('details').textContent='Please wait. Do not make another payment.';
    try{
      if(payment.razorpay_order_id!==order.order_id)throw Error();
      const result=await api('verify',payment);
      const heading=$('result').querySelector('h2');
      if(result.state==='confirmed'&&result.slot===order.slot){
        heading.textContent='Your session is booked';
        $('details').textContent=label(result.slot)+' · 60 minutes. '+(result.delivered?
          'Open the Google Meet link in your email at your session time.':
          'Your Google Meet email is pending. We retry automatically every 15 minutes. Do not pay again. If it is still missing after 30 minutes, contact support with this order number.');
        if(!result.delivered){
          tell('',verify);
          $('retry').textContent='Check email status';
        }
      }else if(result.state==='review'){
        heading.textContent='We need to arrange another time';
        $('details').textContent='We received your payment but the hour is unavailable. Contact support with your order number for a new time or refund. Do not pay again.';
      }else if(result.state==='cancelled'){
        heading.textContent='Booking cancelled';
        $('details').textContent='Contact support with your order number for assistance.';
      }else throw Error();
    }catch{tell('Payment confirmation is pending. Check again or email support with the order number shown here.',verify);}
  }
  $('checkout').onsubmit=async e=>{
    e.preventDefault();
    if(!token||busy||!slot||payment)return;
    if(!open(slot))return load(closed);
    if(!acknowledged())return tell('Read the service limits and tick both boxes before paying.');
    lock(true);tell('Reserving your hour…');
    const email=$('email').value.trim();
    try{
      order=await api('orders',{slot,email,answers:[...new FormData($('quiz')).values()],
        consent:$('consent').checked,acknowledgement:'C01',turnstileToken:token});
      if(order.slot!==slot||order.amount!==49900||order.currency!=='INR'||!order.order_id||
        !order.razorpay_key_id.startsWith('rzp_'+site.mode+'_'))throw Error();
      syncClock(order);
      const end=Math.min(order.expires,slot-notice,now()+600000);
      const timeout=Math.floor((end-now())/1000);
      if(!Number.isFinite(timeout)||timeout<1){
        token='';lock(false);return load(closed);
      }
      const checkout=new window.Razorpay({
        key:order.razorpay_key_id,order_id:order.order_id,amount:49900,currency:'INR',
        name:'Lean is Law',description:'Private educational session with Rhythm · '+label(slot),timeout,
        prefill:{email},theme:{color:'#cf2034'},
        handler:value=>{payment=value;verify();},
        modal:{ondismiss:()=>{
          if(payment)return;
          token='';lock(false);
          tell('Checkout closed. If charged, check your email or contact support before trying again. Order '+order.order_id,()=>load());
        }}
      });
      const duration=timeout>=60?Math.floor(timeout/60)+' min '+timeout%60+' sec':timeout+' sec';
      tell('Complete payment within '+duration+'. Order '+order.order_id);
      checkout.open();
    }catch(err){
      token='';lock(false);
      if(err.message==='booking_closed'||!open(slot))return load(closed);
      if(['slot_taken','invalid_booking'].includes(err.message))return load('That time is no longer available. Please choose another hour.');
      const reasons={consent_required:'Refresh this page to read and accept the current terms.',test_inbox:'Only therealaarkay@gmail.com can receive test bookings. Enter that address and try again.',too_many_attempts:'Too many attempts. Please try later.'};
      tell(reasons[err.message]||'Could not open checkout. If charged, email support before trying again.',ready);
    }
  };
  $('test').hidden=site?.mode!=='test';
  if(site?.mode==='test')$('test').textContent='TEST MODE · No real charge · Use therealaarkay@gmail.com for booking emails';
  load();
})();
