import test from 'node:test';
import {readFileSync,readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {questions,followUps,times} from '../coaching.mjs';

const root=new URL('../../../dist/',import.meta.url);
const file=name=>readFileSync(new URL(name,root),'utf8');
test('public pages retire sample links, retain PDF access and point to the booking form',()=>{
  const pages=readdirSync(root).filter(p=>p.endsWith('.html'));
  for(const name of pages)assert.doesNotMatch(name+file(name),/sample|engine-lab|about-preview/i);
  assert.doesNotMatch(file('app.js'),/sample/i);
  assert.match(file('index.html'),/href="coaching.html">Get My Personalised Plan/);
  assert.match(file('index.html'),/href="live-checkout.html">Get the ₹99 PDF/);
  for(const page of ['terms','privacy','pricing','refund-policy'])assert.match(file(page+'.html'),/coaching/i);
});

test('former sample entry points open booking directly while the main plan button still buys the PDF',()=>{
  const home=file('index.html'),checkout=file('live-checkout.html');
  const nav=home.match(/<nav class="main-nav"[^>]*>([\s\S]*?)<\/nav>/)[1];
  assert.match(home,/aria-controls="main-nav"/);
  assert.match(nav,/href="coaching.html">1-on-1 coaching<\/a><a class="button small" href="live-checkout.html"/);
  assert.match(home,/class="hero-actions"><a class="button" href="live-checkout.html">Get the ₹99 PDF<\/a><a class="link-button" href="coaching.html">1-on-1 coaching · ₹499/);
  assert.match(home,/class="floating-profile" href="coaching.html"/);
  assert.match(home,/<footer[^>]*>[\s\S]*href="coaching.html"/);
  assert.match(checkout,/class="header-right".*href="coaching.html">1-on-1 coaching/);
  assert.match(checkout,/class="intake-footer".*href="coaching.html"/);
  assert.match(file('visual-controls.js'),/coaching:'coaching.html'/);
});

async function bookingPage(){
  const elements={},make=()=>({children:[],focus(){},setAttribute(k,v){this[k]=v;},removeAttribute(k){delete this[k];},
    append(...kids){this.children.push(...kids);},replaceChildren(...kids){this.children=kids;},
    querySelector(){return this.heading??=make();}});
  for(const [,id] of file('coaching.html').matchAll(/ id="([^"]+)"/g))elements[id]=make();
  const slots=times(Date.parse('2026-12-18T00:00:00+05:30'));
  const state={orders:0,verified:false,now:slots[0]-86400000-300000},answers=questions.map(q=>q[1]);
  // Device clock is two hours ahead. The booking clock must follow the server.
  const deviceTime=()=>state.now+7200000;
  const mock=async(url,options)=>{
    if(url.endsWith('/slots'))return Response.json({mode:'test',serverNow:state.now,slots,questions,followUps,siteKey:'mock',amount:49900,duration:60,currency:'INR'});
    const body=JSON.parse(options.body);
    if(url.endsWith('/orders')){
      state.orders++;state.request=body;
      return Response.json({slot:body.slot,serverNow:state.now,expires:Math.min(state.now+720000,body.slot-86400000),
        order_id:'order_fixture',amount:49900,currency:'INR',razorpay_key_id:'rzp_test_fixture'});
    }
    if(url.endsWith('/verify'))return Response.json({state:state.verified?'confirmed':'pending',slot:slots[2],delivered:state.delivered});
    throw Error('unexpected request');
  };
  const window={LeanPaymentSite:{api:'https://example.invalid',mode:'test'},
    turnstile:{render:(_,o)=>o.callback('verified-token')},
    Razorpay:class{constructor(options){state.checkout=options;}open(){}}};
  const radios=i=>elements.questions.children[i].children[1].children.map(label=>label.children[0]);
  function choose(i,index=0){
    const inputs=radios(i);
    inputs.forEach((el,k)=>{el.checked=k===index;});
    inputs[index].onchange?.();
  }
  function finish(){
    for(let i=0;i<10;i++){
      if(i===5)elements.quiz.onsubmit(submit);
      assert(!elements.questions.children[i].disabled);
      choose(i);
    }
    elements.quiz.onsubmit(submit);
  }
  vm.runInNewContext(file('coaching.js'),{window,fetch:mock,AbortSignal,FormData:class{values(){
    return elements.questions.children.flatMap((field,i)=>field.disabled?[]:radios(i).filter(el=>el.checked).map(el=>el.value));
  }},
    Date:{now:deviceTime},setTimeout:(fn,delay)=>{state.timer=fn;state.delay=delay;},clearTimeout:()=>{state.timer=null;},
    document:{addEventListener:(event,fn)=>{state[event]=fn;},getElementById:id=>elements[id],createElement:make,querySelectorAll:()=>[make(),make(),make()]}});
  const e=elements,submit={preventDefault(){}};
  await new Promise(resolve=>setImmediate(resolve));
  return {e,submit,state,slots,answers,choose,finish,radios};
}
test('goal changes replace only the follow-up, and the review shows all ten selections in order',async()=>{
  const {e,submit,state,choose,radios}=await bookingPage();
  const first=e.times.children[0];first.onclick({currentTarget:first});e.go.onclick();
  assert.equal(e.questions.children.filter(q=>!q.hidden).length,5);
  assert.equal(radios(1).length,0);
  for(let i=0;i<questions[0].length-1;i++){
    choose(0,i);
    const follow=followUps[questions[0][i+1]];
    assert.equal(e.questions.children[1].children[0].textContent,'2. '+follow[0]);
    assert.equal(radios(1).length,follow.length-1);
    assert(!radios(1).some(r=>r.checked));
    choose(1);
  }
  for(let i=2;i<=4;i++)choose(i);
  e.quiz.onsubmit(submit);
  assert.match(e['quiz-progress'].textContent,/10 of 10/);
  for(let i=5;i<=9;i++)choose(i);
  e.change.onclick();
  choose(0,2);
  e.quiz.onsubmit(submit);
  assert.match(e.status.textContent,/answer each/);
  choose(1,1);
  e.quiz.onsubmit(submit);
  e.quiz.onsubmit(submit);
  const review=e['answer-list'].children;
  assert.equal(review.length,20);
  assert.equal(review[1].textContent,'Get stronger');
  assert.equal(review[3].textContent,'Deadlift or hip hinge');
  assert.equal(review[19].textContent,questions[9][1]);
  e.back.onclick();
  assert(radios(9)[0].checked);
  assert.equal(state.orders,0);
});
test('open tabs lose closed slots and return from a stale review without creating an order',async()=>{
  for(const trigger of ['timer','visibilitychange','submit']){
    const {state,e,submit,finish}=await bookingPage();
    assert.equal(state.delay,300000);
    const first=e.times.children[0];
    first.onclick({currentTarget:first});
    e.go.onclick();finish();
    assert.match(e.deadline.textContent,/6:00 AM IST/);
    state.now+=300000;
    if(trigger==='submit')await e.checkout.onsubmit(submit);
    else state[trigger]();
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(state.orders,0);
    assert.equal(e.when.hidden,false);
    assert.equal(e.times.children.length,7);
    assert.match(e.status.textContent,/closed/);
    assert(e.go.disabled);
  }
});
test('the picker removes a closed hour but preserves another selection and shortens checkout at the deadline',async()=>{
  const {state,e,submit,finish}=await bookingPage();
  const second=e.times.children[1];
  second.onclick({currentTarget:second});
  state.now+=300000;state.timer();
  assert.equal(e.times.children.length,7);
  assert.equal(e.times.children[0]['aria-pressed'],true);
  state.now+=55*60000;
  e.go.onclick();finish();
  e.email.value='buyer@example.com';e.consent.checked=true;e.acknowledgement.checked=true;
  await e.checkout.onsubmit(submit);
  assert.equal(state.checkout.timeout,300);
});
test('booking form runs from date through ten required questions to verified success with no second charge',async()=>{
  const {e,submit,state,slots,answers,finish}=await bookingPage();
  assert.equal(e.dates.children.length,7);
  assert.equal(e.times.children.length,8);
  assert(e.go.disabled);
  e.next.onclick();assert(e.next.disabled);e.prev.onclick();
  const chosen=e.times.children[2];chosen.onclick({currentTarget:chosen});e.go.onclick();
  assert(!e.goals.hidden);
  assert.equal(e.questions.children.length,10);
  finish();
  for(const q of e.questions.children)assert(q.children[1].children.every(l=>l.children[0].required));
  assert.match(e.chosen.textContent,/10:00 AM IST/);
  e.email.value='buyer@example.com';e.consent.checked=true;e.acknowledgement.checked=true;
  await e.checkout.onsubmit(submit);
  assert.deepEqual(state.request.answers,answers);
  assert.equal(state.checkout.amount,49900);
  assert.equal(state.checkout.timeout,600);
  assert.equal(state.request.slot,slots[2]);
  state.checkout.handler({razorpay_order_id:'order_fixture'});
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(e.status.textContent,/pending/);
  state.verified=true;await e.retry.onclick();
  assert.equal(e.result.heading.textContent,'Your session is booked');
  assert.match(e.test.textContent,/therealaarkay@gmail.com/);
  assert.match(e.details.textContent,/Do not pay again/);
  assert.equal(e.retry.textContent,'Check email status');
  state.delivered=true;await e.retry.onclick();
  assert.match(e.details.textContent,/Open the Google Meet link/);
  assert(e.retry.hidden);
  assert.equal(state.orders,1);
});
