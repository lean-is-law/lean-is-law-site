'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const S=require('../dist/plan-v2-schema'),V=require('../dist/plan-v2'),PDF=require('../dist/plan-pdf');
function harness(){
  const elements={},events={},downloads=[];
  const get=id=>elements[id]??=( {innerHTML:'',textContent:'',hidden:false,style:{},disabled:false,
    listeners:{},setAttribute(){},addEventListener(k,fn){this.listeners[k]=fn;},querySelectorAll(){return [];},focus(){},scrollIntoView(){}} );
  const document={body:{classList:{add(){},remove(){}}},getElementById:get,querySelector:get,addEventListener(k,fn){events[k]=fn;}};
  const window={LeanV2Schema:S,LeanPlanV2:V,LeanPlanPDF:{download(m,name,o){downloads.push({m,name,o,bytes:PDF.exportDocument(m,o)});}}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../dist/app-v2.js'),'utf8'),{window,document,structuredClone});
  const emit=(type,target)=>get('intake-form').listeners[type]({target,preventDefault(){}});
  const set=(name,value,kind='radio',checked=true)=>emit(kind==='text'||kind==='number'?'input':'change',{name,value,type:kind,checked});
  const click=(sel,dataset={})=>events.click({target:{closest(query){return query===sel?{dataset}:null;}}});
  const next=()=>emit('submit',{});
  const markup=()=>get('step-content').innerHTML;
  return {get,set,click,next,markup,downloads};
}
test('complete V2 questionnaire event flow, edit, re-confirm and real PDF download callback',()=>{
  const h=harness(),{set,next,markup,get}=h;
  assert.match(markup(),/Recent surgery/);next();assert.match(get('form-error').textContent,/age/i);
  set('age','28','number');set('limitations','none');next();assert.match(markup(),/type="checkbox"/);
  set('goals','strength','checkbox');set('goals','core','checkbox');assert.match(markup(),/highest priority/);set('priority','strength');next();
  assert.match(markup(),/optional/);set('impact','low');set('floor','standing');next();
  set('experience','returning');set('familiar','strength','checkbox');next();
  set('days','2');set('weekdays','Monday','checkbox');set('weekdays','Thursday','checkbox');set('minutes','30');
  h.click('[data-custom-time]');assert.match(markup(),/data-day="Thursday"/);
  get('intake-form').listeners.change({target:{name:'dayMinutes',value:'20',dataset:{day:'Thursday'},type:'select-one'}});
  next();set('equipment','dumbbells');assert.match(markup(),/How many dumbbells/);
  set('dumbbellCount','one');set('dumbbellType','fixed');set('dumbbellWeights','1 x 5 kg','text');set('supports','none','checkbox');next();
  set('movement','seated');set('effort','light');set('existing','yes');assert.match(markup(),/existing activity days/i);
  set('activityTypes','walkRunCycle','checkbox');set('frequency','1-2');set('activityDays','Saturday','checkbox');next();
  set('foods','plant','checkbox');set('allergyStatus','none');set('exclusions','mushroom','checkbox');set('staple','rice');next();
  set('mealSource','prepared');assert(!markup().includes('Which cooking facilities'));set('budget','180','number');set('obstacle','food');next();
  assert.match(get('step-count').textContent,/10 of 10/);assert.match(markup(),/₹99 once/);
  assert.match(markup(),/1 x 5 kg/);
  h.click('[data-edit]',{edit:'6'});set('equipment','bodyweight');set('supports','none','checkbox');next();
  assert(!markup().includes('1 x 5 kg'));next();assert.match(get('form-error').textContent,/confirm/i);
  set('confirmed','','checkbox',true);next();assert.match(markup(),/Your V2 preview is ready/);
  h.click('[data-download]');assert.equal(h.downloads.length,1);assert(h.downloads[0].bytes.length>10000);
  assert.equal(h.downloads[0].m.profile.equipment,'bodyweight');
  assert.equal(h.downloads[0].m.workout.schedule.find(d=>d.day==='Thursday').availableMinutes,20);
});
test('fictional sample profiles load reviewed sections; editing an allergy holds the plan and cannot invoke checkout',()=>{
  const h=harness();h.click('[data-v2-sample]',{v2Sample:'hostel'});
  assert.match(h.get('step-count').textContent,/10 of 10/);
  h.click('[data-edit]',{edit:'8'});h.set('allergyStatus','yes');h.next();
  h.set('confirmed','','checkbox',true);h.next();assert.match(h.get('form-error').textContent,/professional review/i);
  assert.equal(h.downloads.length,0);
});
