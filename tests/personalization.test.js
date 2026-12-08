'use strict';
const assert = require('node:assert/strict');
const personalizer = require('../dist/personalization-v1.js');

const example = {
  age:'26',limitations:'none',goal:'muscle',height:'172',weight:'70',experience:'new',
  days:'3',minutes:'30',equipment:'dumbbells',equipmentOther:'',activity:'sitting',
  diet:'vegetarian',allergyStatus:'none',allergies:'',avoid:'',prep:'20',budget:'200',obstacle:'consistency'
};
const build = edits => personalizer.build({...example,...edits});
const baseline=build({});
assert.equal(baseline.status,'draft');
assert.equal(baseline.workout.status,'example');
assert.equal(baseline.food.status,'example');
assert.equal(baseline.food.days.length,7);
assert.equal(baseline.workout.schedule.length,3);
assert(baseline.workout.schedule.every(s=>s.exercises.length>0&&s.exercises.every(x=>x.sets>=1&&x.name)));
assert(baseline.food.days.every(day=>day.breakfast&&day.lunch&&day.dinner));
const different = (edits,select,label) => assert.notDeepEqual(select(build(edits)),select(baseline),label);
different({equipment:'gym'},x=>x.workout.schedule.map(s=>s.exercises),'Changing equipment should change exercises');
different({days:'2'},x=>x.workout.schedule,'Changing days should change weekly training');
different({minutes:'60'},x=>x.workout.schedule,'Changing time should change workout');
different({experience:'regular'},x=>x.workout.schedule,'Changing experience should change workout');
different({goal:'fitness'},x=>x.workout.schedule,'Changing goal should change workout');
different({activity:'physical'},x=>x.workout.schedule,'Physical work should change workouts');
different({diet:'vegan'},x=>x.food.days,'Diet should change meals');
different({prep:'40'},x=>x.food.days,'Prep time should change meals');
different({budget:'120'},x=>x.food.days,'Food budget tier should change meals');
different({budget:'350'},x=>x.food.days,'Higher food budget should change meal selection');
different({obstacle:'time'},x=>x.habit,'Main obstacle should change guidance');

// Regression: the chosen availability is 1-6 days, never silently capped at 3.
for (const experience of ['new','some','regular']) {
  for (let n=1;n<=6;n++) {
    const plan=build({experience,days:String(n)});
    assert.equal(plan.workout.schedule.length,n,experience+' with '+n+' available days');
    assert.equal(new Set(plan.workout.schedule.map(session=>session.day)).size,n,'Distinct selected days');
    assert(plan.workout.schedule.every(session=>
      session.kind==='resistance' || session.kind==='recovery'),'Every day has a type');
    assert(plan.workout.schedule.every(session=>
      session.kind==='recovery' ? session.exercises.length===0 :
      (session.exercises.length>0 && session.exercises.every(exercise=>exercise.sets>=1))
    ),'No unlabelled hard sessions on recovery days');
  }
}
const sixBeginner=build({experience:'new',days:'6'});
assert.equal(sixBeginner.workout.schedule.filter(s=>s.kind==='resistance').length,3,'Beginner should not receive 6 intense sessions');
assert.equal(sixBeginner.workout.schedule.filter(s=>s.kind==='recovery').length,3);
const sixRegular=build({experience:'regular',days:'6'});
assert.equal(sixRegular.workout.schedule.length,6);
assert.equal(sixRegular.workout.schedule.filter(s=>s.kind==='resistance').length,6);
assert(sixRegular.workout.schedule.some(s=>s.title==='Push A'));
assert(sixRegular.workout.schedule.some(s=>s.title==='Legs B'));
const sixWithDemandingWork=build({experience:'regular',activity:'physical',days:'6'});
assert.equal(sixWithDemandingWork.workout.schedule.length,6);
assert.equal(sixWithDemandingWork.workout.schedule.filter(s=>s.kind==='resistance').length,4);
const sixBodyweight=build({experience:'regular',equipment:'bodyweight',days:'6'});
assert.equal(sixBodyweight.workout.schedule.length,6);
assert.equal(sixBodyweight.workout.schedule.filter(s=>s.kind==='resistance').length,4);
const sixShortBeginner=build({experience:'new',minutes:'20',days:'6'});
assert.equal(sixShortBeginner.workout.schedule.length,6);
assert.equal(sixShortBeginner.workout.schedule.filter(s=>s.kind==='resistance').length,2);

const allergy=build({allergyStatus:'yes',allergies:'peanuts'});
assert.equal(allergy.food.status,'review');
assert.equal(allergy.food.days.length,0);
assert.equal(allergy.workout.status,'example');

const exclusion=build({avoid:'gluten'});
assert.equal(exclusion.food.status,'review');
assert.equal(exclusion.food.days.length,0);

const injury=build({limitations:'yes'});
assert.equal(injury.status,'review');
assert.equal(injury.workout.schedule.length,0);
assert.equal(injury.food.days.length,0);

for(const youth of [
  {age:'17',goal:'active'},
  {age:'65'}
]) {
  const result=build(youth);
  assert.equal(result.status,'review');
  assert.equal(result.food.days.length,0);
  assert.equal(result.workout.schedule.length,0);
}
const unrecognizedGear=build({equipment:'other',equipmentOther:'Unlisted device'});
assert.equal(unrecognizedGear.workout.status,'review');
assert.equal(unrecognizedGear.workout.schedule.length,0);

assert(baseline.diagnostics.fieldsHeld.includes('height'));
assert(baseline.diagnostics.fieldsHeld.includes('weight'));
assert(baseline.warnings.some(t=>/test engine/.test(t)));
assert.equal(build({age:'11'}).status,'invalid');

console.log('Personalization checks passed: meaningful substitutions, 1-6 day schedules and safety holds.');
