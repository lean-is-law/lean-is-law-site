'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const V=require('../dist/plan-v2'),S=require('../dist/plan-v2-schema'),C=require('../dist/plan-v2-catalog'),pdf=require('../dist/plan-pdf');
const fixture=(kind='home',overrides={})=>({...V.sample(kind),...overrides,confirmed:true});
const build=(kind,overrides)=>V.build(fixture(kind,overrides));
function verify(model){
  assert(V.eligible(model),JSON.stringify(model.reviewReasons));
  assert.equal(model.details.suitableForSale,false);
  assert.equal(model.workout.schedule.length,7);assert.equal(model.food.days.length,7);
  const p=model.profile,available=new Set([...S.availableEquipment(p),...p.supports]);
  if(available.has('adjustableBench'))available.add('bench');
  const permitted=new Set(p.foods),deny=V.foodRestrictions(p).deny;
  assert.deepEqual(model.workout.schedule.map(d=>d.day),S.weekdays);
  assert(model.workout.plannedDays<=p.days);
  const completed=new Set();
  for(const day of model.workout.schedule){
    if(day.kind!=='training')continue;
    assert(!p.activityDays.includes(day.day));
    assert(!p.weekdays.length||p.weekdays.includes(day.day));
    assert.equal(day.availableMinutes,p.dayMinutes[day.day]||p.minutes);
    assert.equal(day.warmup.reduce((n,x)=>n+x.minutes,0),day.warmUpMinutes);
    assert.equal(day.cooldown.reduce((n,x)=>n+x.minutes,0),day.coolDownMinutes);
    assert.equal(day.exercises.reduce((n,x)=>n+x.blockMinutes,0),day.mainMinutes);
    assert.equal(day.warmUpMinutes+day.mainMinutes+day.coolDownMinutes,day.availableMinutes);
    assert(day.warmup.length&&day.cooldown.length);
    for(const e of [...day.warmup,...day.exercises,...day.cooldown,...day.exercises.map(e=>e.alternative).filter(Boolean)]){
      assert(e.requires.every(r=>available.has(r)),e.name+' requires unavailable equipment: '+e.requires);
      if(p.floor==='standing')assert.notEqual(e.position,'floor');
      if(p.impact==='low')assert.equal(e.impact,'low');
    }
    for(const e of day.exercises)completed.add(e.goal);
  }
  assert.deepEqual([...completed].sort(),p.goals.slice().sort());
  function meal(m){
    for(const id of m.ingredientIds){
      const info=C.ingredients[id];assert(info);
      assert(!info.animal||permitted.has(info.animal));
      assert(!deny.has(id)&&(!info.animal||!deny.has('animal:'+info.animal))&&!info.tags.some(t=>deny.has(t)),id);
    }
    assert(m.facilities.every(f=>p.facilities.includes(f)));
    if(p.prep!=='flexible')assert(m.minutes<=Number(p.prep));
  }
  for(const day of model.food.days){assert.deepEqual(Object.keys(day.meals),['breakfast','lunch','snack','dinner']);Object.values(day.meals).forEach(meal);}
  model.food.swaps.forEach(meal);
  assert.equal(model.profileSummary.length,9);
}
test('three contrasting fictional profiles yield compatible deterministic seven-day plans',()=>{
  for(const kind of ['home','gym','hostel']){
    const model=build(kind);verify(model);assert.deepEqual(model,build(kind));
    const buffer=Buffer.from(pdf.exportDocument(model,{preview:true}));assert(buffer.toString('ascii',0,8).startsWith('%PDF-1.4'));
    const content=buffer.toString('latin1');
    for(const k of ['Pre-workout warm-up','Post-workout cool-down','Seven days of meal ideas','V2 DEVELOPMENT PREVIEW','NOT FOR SALE'])assert(content.includes(k),k);
    assert(!content.includes('PERSONALISED PURCHASE'));
  }
});
test('eligibility holds unsupported ages, health concerns, food health restrictions, unknown exclusions, lack of time and no suitable date',()=>{
  for(const changes of [{age:12},{age:65},{limitations:'yes'},{limitations:'unsure'},{allergyStatus:'yes'},{allergyStatus:'unsure'},{exclusions:['other'],otherExclusion:'unknown mystery ingredient'},{goals:['strength','core','cardio','mobility'],days:'1',weekdays:[],dayMinutes:{},minutes:'15',priority:'equal'},{existing:'yes',frequency:'3-4',activityTypes:['outdoor'],activityDays:['Monday','Wednesday','Friday','Sunday']}]) {
    const m=build('home',changes);assert.equal(m.status,'review',JSON.stringify(changes));assert.equal(m.workout.schedule.length,0);assert.equal(m.food.days.length,0);assert(!pdf.eligible(m));
  }
});
test('required fields, contradictory selections, custom dates and final confirmation are validated on server',()=>{
  for(const changes of [{goals:[]},{priority:'mobility'},{foods:['plant','dairy']},{exclusions:['none','onion']},{weekdays:['Monday']},{dayMinutes:{Tuesday:'20'}},{minutes:'90'},{equipment:'dumbbells',dumbbellCount:''},{facilities:['none','stove']},{age:'24.3'},{height:'not a number'},{budget:'-10'}]){
    assert.equal(build('home',changes).status,'invalid',JSON.stringify(changes));
  }
  assert.equal(V.build({...fixture(),confirmed:false}).status,'invalid');
});
test('changing prior answers clears dependent fields and leaves optional measurements optional',()=>{
  const a=fixture();
  S.applyChange(a,'goals',['cardio']);assert.equal(a.priority,'cardio');assert.deepEqual(a.familiar,[]);
  S.applyChange(a,'days','2');assert.deepEqual(a.weekdays,[]);assert.deepEqual(a.dayMinutes,{});
  S.applyChange(a,'equipment','bodyweight');assert.equal(a.dumbbellCount,'');
  S.applyChange(a,'mealSource','prepared');assert.deepEqual(a.facilities,[]);
  assert.equal(a.confirmed,false);
  assert.deepEqual(S.toggle(['dairy'],'foods','plant',true),['plant']);assert.deepEqual(S.toggle(['plant'],'foods','fish',true),['fish']);
  const m=build('hostel',{height:'',weight:''});verify(m);assert.equal(m.profile.height,null);assert.equal(m.profile.weight,null);
});
test('one dumbbell never assumes a bench; gym uses only confirmed devices, including as alternatives',()=>{
  const m=build('home',{dumbbellCount:'one',dumbbellWeights:'1 x 3 kg',floor:'standing',supports:['none']});verify(m);
  for(const e of m.workout.schedule.flatMap(d=>d.exercises||[]))assert(!e.requires.includes('bench'));
  const gym=build('gym',{equipmentItems:['bike','chestPress'],supports:['none']});verify(gym);
  assert(gym.workout.schedule.flatMap(d=>d.exercises||[]).some(e=>e.requires.includes('bike')||e.requires.includes('chestPress')));
});
test('specific food exclusions, choices and prep impact actual meals and alternatives',()=>{
  for(const changes of [
    {foods:['fish'],exclusions:['other'],otherExclusion:'rice, tomato',staple:'roti'},
    {foods:['plant'],exclusions:['wheat','root','soy','other'],otherExclusion:'apple, spinach',mealSource:'prepared',facilities:[]},
    {foods:['dairy','eggs'],exclusions:['none'],facilities:['microwave','utensils'],mealSource:'self',prep:'10'},
    {foods:['chicken','eggs'],exclusions:['peanut','treeNut','mushroom'],facilities:['none'],mealSource:'self'}
  ])verify(build('home',changes));
  const low=build('gym',{budget:'80'}),higher=build('gym',{budget:'500'});
  const cost=m=>m.food.days.flatMap(d=>Object.values(d.meals)).reduce((total,m)=>total+m.costTier,0);
  assert(cost(low)<cost(higher)); assert.notDeepEqual(low.food.days,higher.food.days);
  const rice=build('home',{staple:'rice'}),roti=build('home',{staple:'roti'});
  const count=(m,s)=>m.food.days.flatMap(d=>[d.meals.lunch,d.meals.dinner]).filter(x=>x.staple===s).length;
  assert(count(rice,'rice')>count(roti,'rice'));assert(count(roti,'roti')>count(rice,'roti'));
});
test('real workout allocation accounts for available days, goals, activity, time and workload',()=>{
  const p=fixture('gym',{days:'7',weekdays:[],dayMinutes:{},goals:['strength','core','cardio','mobility'],priority:'core',familiar:['strength','core','cardio','mobility']});
  const m=V.build(p);verify(m);
  assert(m.workout.coverage.core>=m.workout.coverage.strength);
  const active=V.build({...p,existing:'yes',activityTypes:['classes'],frequency:'3-4',activityDays:['Tuesday','Thursday','Saturday'],activityMinutes:'120'});verify(active);
  assert(active.workout.plannedDays<m.workout.plannedDays);
  const high=V.build({...p,effort:'frequent'});verify(high);assert(high.workout.plannedDays<m.workout.plannedDays);
});
test('matrix: varying goals, permitted movement, available days, equipment and meal sources never yields an incompatible plan',()=>{
  let complete=0,review=0;
  for(const kind of ['home','gym','hostel'])for(const goals of [['strength'],['cardio','core'],['core','mobility'],['strength','cardio','core','mobility']])
    for(const floor of ['yes','standing'])for(const time of ['15','30','60'])for(const days of ['1','3','7']){
      const m=build(kind,{goals,priority:'equal',familiar:[],floor,days,minutes:time,weekdays:[],dayMinutes:{},impact:'low'});
      if(m.status==='draft'){verify(m);complete++;}
      else {assert.equal(m.status,'review');assert(!pdf.eligible(m));review++;}
    }
  assert(complete>150);assert(review>0);console.log('V2 matrix:',complete,'compatible profiles;',review,'held for review');
});

test('measurements are shown at review only and omitted from the saved PDF profile',()=>{
  const m=build('home',{height:'173.3',weight:'72.4'});
  assert(S.review(m.profile).flat().some(([k,v])=>k==='Height'&&v==='173.3 cm'));
  assert(!m.profileSummary.flatMap(g=>g.rows).some(([k])=>k==='Height'||k==='Weight'));
  const bytes=Buffer.from(pdf.exportDocument(m)).toString('latin1');
  assert(!bytes.includes('173.3 cm')&&!bytes.includes('72.4 kg'));
});

test('body measurements, age, goals and workload never set meals, swaps or shopping',()=>{
  const original=build('home');
  for(const changes of [{height:'160',weight:'58',age:'42'},{height:'',weight:''},
    {goals:['cardio','core','mobility'],priority:'equal',familiar:['core','cardio'],movement:'seated',minutes:'45',dayMinutes:{}}]){
    const changed=build('home',changes);
    verify(changed);
    assert.deepEqual(changed.food,original.food);
    assert.equal(changed.food.days.length,7);
    assert.doesNotMatch(JSON.stringify(changed.food),/\b\d+\s*(?:kcal|calories|grams|g\b)|calorie deficit|protein target/i);
  }
});
test('each PDF clearly labels the founder, product, meal limits and seven complete daily menus',()=>{
  for(const kind of ['home','gym','hostel']){
    const pdfText=Buffer.from(pdf.exportDocument(build(kind),{preview:true})).toString('latin1');
    const copy=[...pdfText.matchAll(/\((.*?)\) Tj/g)].map(m=>m[1]).join(' ');
    for(const term of ['Personalised Workout Plan & Preference-Based Meal Ideas','Rhythm Kumar','predefined rules',
      'founded and manages Lean Is Law',
      'Preference-Based Meal Suggestions','Replace, rearrange or disregard','nutritional adequacy',
      'calorie, protein, macronutrient or medical nutrition requirements','not a prescribed diet']){
      assert(copy.includes(term),term);
    }
    assert.equal((copy.match(/\/ Meal ideas/g)||[]).length,7);
    assert.doesNotMatch(copy,/certificat|no independently qualified|no one reviews|qualifications|awaiting review/i);
    assert(!copy.includes('MEAL IDEAS CONTINUED'));
  }
});
