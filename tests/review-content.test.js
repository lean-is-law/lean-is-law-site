'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const engine=require('../dist/personalization-v1.js');
const details=require('../dist/plan-details.js');
const pdf=require('../dist/plan-pdf.js');
const base={age:30,limitations:'none',goal:'muscle',height:170,weight:70,experience:'new',days:3,
  minutes:30,equipment:'dumbbells',equipmentOther:'',activity:'sitting',diet:'vegetarian',
  allergyStatus:'none',allergies:'',avoid:'',prep:'20',budget:200,obstacle:'consistency'};
const build=changes=>details.enrich(engine.build({...base,...changes}));
const goals=['muscle','strength','fitness','weight'];
test('checkout and recovery load the same PDF writer',()=>{
  const source=name=>fs.readFileSync(require.resolve('../dist/'+name),'utf8');
  for(const file of ['live-checkout-loader.js','live-recover.html'])
    assert(source(file).includes('plan-pdf.js?v=3'),file);
  assert(source('live-checkout.html').includes('live-checkout-loader.js?v=3'));
});
test('saved test orders and previews have the same safety ending as purchases without internal notes',()=>{
  const plan=build({}),saved={...plan,testOrder:'order_example12345'};
  const original=structuredClone(saved);
  const live={...plan,details:{...plan.details,suitableForSale:true}};
  for(const copy of [plan,saved,live]){
    const raw=Buffer.from(pdf.exportDocument(copy)).toString('latin1');
    const text=Array.from(raw.matchAll(/\((.*?)\) Tj ET/g),m=>m[1]).join(' ');
    assert.doesNotMatch(text,/certifications|no independently qualified|Not yet ready|still requires qualified|not connected|Razorpay|paid AI|Rules:|Details:|UNREVIEWED|Development copy|Demo only|draft examples|before customer use|before a paid launch/i);
    assert(!text.includes(plan.details.version));
    assert(!text.includes(plan.rulesVersion));
    assert.match(text,/How to use this plan.*no guarantee of allergy safety.*Do not train through pain/i);
    assert.equal(text.includes('your verified purchase'),copy===live);
    assert.equal(text.includes('TEST - NOT FOR SALE'),copy===saved);
    assert.equal(text.includes('Test order '+saved.testOrder),copy===saved);
  }
  assert.deepEqual(saved,original);
});
test('purchase text keeps safety advice and never appears on test or free downloads',()=>{
  const plan=build({});
  const approved={...plan,details:{...plan.details,suitableForSale:true}};
  const original=structuredClone(approved);
  const printed=options=>Array.from(Buffer.from(pdf.exportDocument(approved,options)).toString('latin1')
    .matchAll(/\((.*?)\) Tj ET/g),m=>m[1]).join(' ');
  const paid=printed();
  assert.match(paid,/PERSONALISED PURCHASE/);
  assert.doesNotMatch(paid,/before customer use|before a paid launch|Demo only|draft examples/);
  for(const line of ['Stop for pain','A qualified trainer should confirm','No calorie target',
    'no guarantee of allergy safety',plan.food.days[0].dinner,plan.workout.schedule[0].exercises[0].name])
    assert(paid.includes(line),line);
  for(const copy of [printed({preview:true}),printed({testOrder:'order_mock'})]){
    assert.doesNotMatch(copy,/PERSONALISED PURCHASE|your verified purchase/);
    assert.match(copy,/NOT FOR SALE/);
  }
  assert.deepEqual(approved,original);
});
// Group common names for the same food. Test the actual printed meals, including alternatives.
const families=[
  /paneer/i,/\b(eggs?|omelette)\b/i,/\b(soy|soya|tofu)\b/i,/chicken/i,/\bfish\b/i,
  /\b(chickpeas?|chana|chole|besan)\b/i,/\b(rajma|kidney beans?)\b/i,
  /\b(dal|dhal|lentils?|sambar|moong|masoor|toor|khichdi)\b/i,
  /\b(milk|curd|raita|yogh?urt)\b/i,/\bpeanuts?\b/i,
  /\b(rice|pulao|khichdi)\b/i,/\b(roti|rotis)\b/i,/\boats\b/i,/\bmillet\b/i
];
test('whole-day menus avoid repeated featured ingredients for every diet, budget and prep option',()=>{
  const menus=new Set();
  for(const goal of goals)for(const diet of ['vegetarian','eggs','vegan','mixed'])
    for(const prep of ['10','20','40','flexible'])for(const budget of ['',0,150,199,200,250,299,300,350,100000]){
      const model=build({goal,diet,prep,budget});
      assert(pdf.eligible(model));assert.equal(model.food.days.length,7);
      const grid=model.food.days.map(day=>[day.breakfast,day.lunch,day.dinner]);
      assert.equal(new Set(grid.flat()).size,21,'Duplicate dish in '+diet+' '+budget);
      for(const meals of grid){
        const description=meals.join(' / ');
        assert(meals.every(meal=>typeof meal==='string'&&meal.length>0));
        for(const pattern of families)assert(meals.filter(s=>pattern.test(s)).length<=1,description+' repeats '+pattern);
        if(diet!=='mixed')assert.doesNotMatch(description,/chicken|fish|meat/i);
        if(['vegetarian','vegan'].includes(diet))assert.doesNotMatch(description,/\beggs?\b|omelette/i);
        if(diet==='vegan')assert.doesNotMatch(description,/paneer|curd|milk|raita|ghee|cheese|butter|yogurt/i);
      }
      menus.add(JSON.stringify(grid));
    }
  assert.equal(menus.size,48);
});
test('all 3456 training profiles use the selected level, matching cues and appropriate movement units',()=>{
  const beginner=new Set(['Chair sit-to-stand','Glute bridge','Wall push-up','Wall shoulder-blade slide',
    'Seated shoulder-blade squeeze','Seated row machine with guidance','Heel slide','Supported step-back tap']);
  const levels={new:'Beginner',some:'Intermediate',regular:'Advanced'};
  const app=fs.readFileSync(require.resolve('../dist/app.js'),'utf8');
  for(const label of Object.values(levels))assert(app.includes("'"+label+"'"));
  let checked=0;
  for(const goal of goals)for(const experience of Object.keys(levels))
    for(const equipment of ['bodyweight','dumbbells','gym'])for(let days=1;days<=6;days++)
      for(const minutes of [20,30,45,60])for(const activity of ['sitting','mixed','standing','physical']){
        const m=build({goal,experience,equipment,days,minutes,activity});
        assert.equal(m.workout.level,levels[experience]);assert(pdf.eligible(m));
        for(const day of m.workout.schedule)for(const e of day.exercises){
          assert(e.technique&&e.easier);
          if(experience==='new')assert(beginner.has(e.name),e.name);
          if(/barbell|bench press|deadlift/i.test(e.name)){
            assert.equal(experience,'regular');assert.match(e.technique,/coach/i);
          }
          if(e.pattern==='carry'||/hold|plank/i.test(e.name))assert.doesNotMatch(e.repetitions,/rep/i);
          if(e.name==='Glute bridge')assert.match(e.technique,/on your back/);
          if(equipment==='bodyweight')assert.doesNotMatch(e.name,/machine|dumbbell|barbell|cable/i);
        }
        checked++;
      }
  assert.equal(checked,3456);
});
test('the same gym profile produces three different difficulty levels in the rendered PDF',()=>{
  for(const [experience,label,example] of [['new','Beginner','Chair sit-to-stand'],['some','Intermediate','Leg press machine'],['regular','Advanced','Barbell squat']]){
    const plan=build({experience,equipment:'gym',minutes:45});
    const text=Buffer.from(pdf.exportDocument(plan)).toString('latin1');
    assert(text.includes(label)&&text.includes(example));
    assert(text.includes(plan.food.days[0].dinner));
    if(experience!=='regular')assert.doesNotMatch(text,/barbell|bench press|deadlift/i);
    assert.deepEqual(pdf.exportDocument(plan),pdf.exportDocument(build({experience,equipment:'gym',minutes:45})));
  }
});
