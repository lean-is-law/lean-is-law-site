import test from 'node:test';
import {readFileSync,readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {questions,times} from '../coaching.mjs';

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

test('booking form runs from date through five required questions to verified success with no second charge',async()=>{
  const elements={},make=()=>({children:[],focus(){},setAttribute(k,v){this[k]=v;},removeAttribute(k){delete this[k];},
    append(...kids){this.children.push(...kids);},replaceChildren(...kids){this.children=kids;},
    querySelector(){return this.heading??=make();}});
  for(const [,id] of file('coaching.html').matchAll(/ id="([^"]+)"/g))elements[id]=make();
  const slots=times(Date.parse('2026-12-18T00:00:00+05:30'));
  const state={orders:0,verified:false},answers=questions.map(q=>q[1]);
  const mock=async(url,options)=>{
    if(url.endsWith('/slots'))return Response.json({mode:'test',slots,questions,siteKey:'mock',amount:49900,duration:60,currency:'INR'});
    const body=JSON.parse(options.body);
    if(url.endsWith('/orders')){
      state.orders++;state.request=body;
      return Response.json({slot:body.slot,order_id:'order_fixture',amount:49900,currency:'INR',razorpay_key_id:'rzp_test_fixture'});
    }
    if(url.endsWith('/verify'))return Response.json({state:state.verified?'confirmed':'pending',slot:slots[2],delivered:state.delivered});
    throw Error('unexpected request');
  };
  const window={LeanPaymentSite:{api:'https://example.invalid',mode:'test'},
    turnstile:{render:(_,o)=>o.callback('verified-token')},
    Razorpay:class{constructor(options){state.checkout=options;}open(){}}};
  vm.runInNewContext(file('coaching.js'),{window,fetch:mock,AbortSignal,FormData:class{values(){return answers;}},
    document:{getElementById:id=>elements[id],createElement:make,querySelectorAll:()=>[make(),make(),make()]}});
  const e=elements,submit={preventDefault(){}};
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(e.dates.children.length,7);
  assert.equal(e.times.children.length,8);
  assert(e.go.disabled);
  e.next.onclick();assert(e.next.disabled);e.prev.onclick();
  const chosen=e.times.children[2];chosen.onclick({currentTarget:chosen});e.go.onclick();
  assert(!e.goals.hidden);
  assert.equal(e.questions.children.length,5);
  for(const q of e.questions.children)assert(q.children[1].children.every(l=>l.children[0].required));
  e.quiz.onsubmit(submit);
  assert.match(e.chosen.textContent,/10:00 AM IST/);
  e.email.value='buyer@example.com';e.consent.checked=true;
  await e.checkout.onsubmit(submit);
  assert.deepEqual(state.request.answers,answers);
  assert.equal(state.checkout.amount,49900);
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
