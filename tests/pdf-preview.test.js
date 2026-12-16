'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const read=name=>fs.readFileSync(path.join(__dirname,'../dist',name),'utf8');
const home=read('start.html');
for(const path of ['plan-details.js?v=1','plan-pdf.js?v=1','plan-output-v1.js?v=2'])
  assert(home.includes(path),'Missing script '+path);
const engine=require('../dist/personalization-v1.js');
const details=require('../dist/plan-details.js');
const pdf=require('../dist/plan-pdf.js');
const sample={
  age:'28',limitations:'none',goal:'muscle',height:'175',weight:'75',
  experience:'regular',days:'6',minutes:'45',equipment:'gym',
  equipmentOther:'',activity:'mixed',diet:'mixed',allergyStatus:'none',allergies:'',
  avoid:'',prep:'40',budget:'350',obstacle:'consistency'
};
const build=change=>details.enrich(engine.build({...sample,...change}));
const model=build({});
assert.equal(model.workout.schedule.length,6);
assert(model.workout.schedule[0].exercises[0].technique);
assert(model.workout.schedule[0].exercises[0].easier);
assert.equal(model.details.weeks.length,4);
assert(model.details.foodGuidance.foodSafety);
assert.equal(model.details.suitableForSale,false);
assert.equal(pdf.eligible(model),true);
const bytes=pdf.exportDocument(model);
assert(bytes instanceof Uint8Array);
const data=Buffer.from(bytes);
const str=data.toString('latin1');
assert(str.startsWith('%PDF-1.4'));
assert(str.endsWith('%%EOF\n'));
assert(str.includes('Push A'));
assert(str.includes('Legs B'));
assert(str.includes('Week 4'));
assert(str.includes('Seven days of meal ideas'));
assert(str.includes('NOT FOR SALE'));
const xref=Number(str.match(/startxref\n(\d+)\n/)?.[1]);
assert.equal(str.substring(xref,xref+5),'xref\n');
const count=Number(str.match(/\/Count (\d+)/)?.[1]);
assert(count>=3&&count<25,'Implausible page count '+count);
assert.equal((str.match(/\nstream\n/g)||[]).length,count);
for(const d of [1,2,3,4,5,6]){
  const doc=build({days:String(d)});
  assert.equal(doc.workout.schedule.length,d);
  const out=pdf.exportDocument(doc);
  assert(out.byteLength>4500);
}
for(const p of [
  {limitations:'yes'},
  {age:'16',goal:'active'},
  {age:'67'},
  {allergyStatus:'yes',allergies:'peanuts'},
  {avoid:'wheat'},
  {equipment:'other',equipmentOther:'unknown device'}
]){
  const result=build(p);
  assert.equal(pdf.eligible(result),false,'Unsafe profile eligible for PDF');
  assert.throws(()=>pdf.exportDocument(result),/unavailable/);
}
const context={
  window:{
    LeanPlanPersonalizer:engine,LeanPlanDetails:details,
    LeanPlanPDF:pdf,print:()=>{}
  }
};
vm.runInNewContext(read('plan-output-v1.js'),context);
function view(change){
  const container={innerHTML:'',dataset:{},handlers:{},addEventListener(type,fn){this.handlers[type]=fn;},
    querySelector(){return {textContent:''}}};
  context.window.LeanPlanOutputV1.render(container,{...sample,...change});
  return container;
}
const good=view({});
assert(good.innerHTML.includes('Advanced'));
assert(view({experience:'new'}).innerHTML.includes('Beginner'));
assert(view({experience:'some'}).innerHTML.includes('Intermediate'));
assert(good.innerHTML.includes('Download draft PDF'));
assert(good.innerHTML.includes('Four-week practice outline'));
assert(good.innerHTML.includes('Shopping, preparation and food choices'));
assert(good.innerHTML.includes('How:'));
const flagged=view({allergyStatus:'yes',allergies:'peanuts'});
assert(!flagged.innerHTML.includes('Download draft PDF'));
assert(flagged.innerHTML.includes('Individual food review required'));
const youth=view({age:'16',goal:'active'});
assert(!youth.innerHTML.includes('Download draft PDF'));
const script=view({avoid:'<script>alert(1)</script>'});
assert(!script.innerHTML.includes('<script>alert(1)</script>'));
console.log('PDF integrity, 1-6 day content, safety holds, screen/PDF parity passed; pages='+count+', bytes='+bytes.length);
if(process.env.SAMPLE_PDF_PATH)fs.writeFileSync(process.env.SAMPLE_PDF_PATH,bytes);
