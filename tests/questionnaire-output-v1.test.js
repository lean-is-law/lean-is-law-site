'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname,'../dist/live-checkout-loader.js'),'utf8') + fs.readFileSync(path.join(__dirname,'../dist/live-checkout.html'),'utf8');
const app = fs.readFileSync(path.join(__dirname,'../dist/app.js'),'utf8');
assert(html.includes('personalization-v1.js?v=2'));
assert(!html.includes('plan-output-v1.js'));
assert(html.includes('plan-details.js?v=1'));
assert(html.includes('plan-pdf.js?v=3'));
assert(html.includes('plan-output-v1.css?v=2'));
assert(!html.includes('data-sample="six"'));
assert(app.includes('LeanPlanOutputV1.render(target,answers'));

const engine=require('../dist/personalization-v1.js');
const details=require('../dist/plan-details.js');
const pdf=require('../dist/plan-pdf.js');
const context={window:{LeanPlanPersonalizer:engine,LeanPlanDetails:details,LeanPlanPDF:pdf,print:()=>{}}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../dist/plan-output-v1.js'),'utf8'),context);

const sample={
  age:'28',limitations:'none',goal:'muscle',height:'175',weight:'75',
  experience:'regular',days:'6',minutes:'45',equipment:'gym',equipmentOther:'',
  activity:'mixed',diet:'mixed',allergyStatus:'none',allergies:'',avoid:'',prep:'40',budget:'350',obstacle:'consistency'
};
function render(p) {
  let handler;
  const container={dataset:{},innerHTML:'',addEventListener:(kind,cb)=>{handler=cb}};
  context.window.LeanPlanOutputV1.render(container,{...sample,...p});
  return {html:container.innerHTML,handler};
}
let view=render({});
for (const title of ['Push A','Pull A','Legs A','Push B','Pull B','Legs B','Seven days of meal ideas'])
  assert(view.html.includes(title),'Missing '+title);
assert(view.html.includes('Download draft PDF'));
assert(view.html.includes('Four-week practice outline'));
assert.equal((view.html.match(/class="v1-meal-day"/g)||[]).length,7);

view=render({experience:'new'});
assert(view.html.includes('Light activity / recovery'));
assert.equal((view.html.match(/class="v1-day /g)||[]).length,6);

view=render({allergyStatus:'yes',allergies:'peanuts'});
assert(view.html.includes('Individual food review required'));
assert(!view.html.includes('Seven days of meal ideas'));
assert(view.html.includes('Push A'));

view=render({limitations:'yes'});
assert(view.html.includes('This profile needs an individual review'));
assert(!view.html.includes('Push A'));
assert(!view.html.includes('Download draft PDF'));


view=render({age:'16',goal:'active'});
assert(view.html.includes('This profile needs an individual review'));

view=render({allergyStatus:'yes',allergies:'<script>alert(1)</script>'});
assert(!view.html.includes('<script>alert(1)</script>'));

console.log('Questionnaire integration smoke tests passed.');
