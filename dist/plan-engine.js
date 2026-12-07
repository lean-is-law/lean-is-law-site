/* Lean is Law: deterministic draft plan builder. No network, storage or AI calls.
 * build(profile) returns data, never HTML. Renderers must escape all text.
 * This starter library is a planning prototype, not reviewed exercise/nutrition advice.
 */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LeanPlanEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const rulesVersion = '2026-12-06.1-draft';
  const labels = {
    goal: {muscle:'Build muscle', strength:'Build strength', fitness:'General fitness', weight:'Weight management', active:'An active routine', sport:'Support a sport'},
    equipment: {bodyweight:'Home · no equipment', dumbbells:'Home · dumbbells', gym:'Gym access', other:'Other equipment'},
    diet: {vegetarian:'Vegetarian', eggs:'Vegetarian + eggs', vegan:'Vegan', mixed:'Mixed diet'},
    experience: {new:'Just starting', some:'Some experience', regular:'Training regularly'},
    activity: {sitting:'Mostly sitting', mixed:'Sitting and walking', standing:'Mostly on your feet', physical:'Physically demanding work'},
    allergyStatus: {none:'No known food allergies', yes:'Food allergies reported', unsure:'Allergy information needs checking'}
  };
  const own = (o, key) => Object.prototype.hasOwnProperty.call(o, key);
  const dayNames = {1:['Mon'], 2:['Mon','Thu'], 3:['Mon','Wed','Fri'], 4:['Mon','Tue','Thu','Fri']};
  const goals = {
    muscle: {focus:'Repeatable strength patterns', detail:'The draft repeats a small set of strength patterns. Exercise loading and progression still need review.'},
    strength: {focus:'Movement practice and a training record', detail:'The draft leaves space to learn and record the main strength patterns. It does not prescribe a lifting weight or progression.'},
    fitness: {focus:'A varied, repeatable routine', detail:'The draft combines basic movement patterns with a separate space for an activity you enjoy.'},
    weight: {focus:'A consistent activity and eating routine', detail:'The draft focuses on a repeatable routine and practical food choices. It sets no calorie deficit, weight target or weight-loss deadline.'}
  };
  const movementLibrary = {
    bodyweight: {
      squat:['Squat pattern','Body-weight squat pattern','Range and support need to suit the person.'],
      hinge:['Hip movement','Unloaded hip-hinge practice','Technique needs checking before adding difficulty.'],
      push:['Pushing pattern','Wall push-up example','A suitable surface and comfortable position need checking.'],
      pull:['Upper-back movement','Unloaded shoulder-blade movement','This is not presented as equivalent to a loaded pulling exercise.'],
      trunk:['Trunk control','Standing trunk-control practice','The final exercise and progression need review.']
    },
    dumbbells: {
      squat:['Squat pattern','Dumbbell squat example','Choose the final variation and load after checking technique.'],
      hinge:['Hip movement','Dumbbell hip-hinge example','Choose the final variation and load after checking technique.'],
      push:['Pushing pattern','Dumbbell floor-press example','Floor access, technique and load need checking.'],
      pull:['Pulling pattern','Dumbbell row example','Support, position and load need checking.'],
      trunk:['Trunk control','Standing trunk-control practice','The final exercise and progression need review.']
    },
    gym: {
      squat:['Leg movement','Leg-press or squat-pattern example','Confirm equipment availability and suitable setup.'],
      hinge:['Hip movement','Hip-hinge example','Confirm the final variation, setup and load.'],
      push:['Pushing pattern','Chest-press example','Confirm equipment availability and suitable setup.'],
      pull:['Pulling pattern','Seated-row example','Confirm equipment availability and suitable setup.'],
      trunk:['Trunk control','Trunk-control practice','Choose the final exercise after checking ability.']
    }
  };
  const meals = {
    vegetarian: {
      quick:[['Breakfast idea','Curd, oats and fruit',['curd','oats','fruit']],['Lunch idea','Prepared dal, rice and vegetables',['cooked dal','cooked rice','vegetables']],['Dinner idea','Paneer and vegetable roti wrap',['paneer','prepared roti','vegetables']]],
      cooking:[['Breakfast idea','Vegetable poha with curd',['poha','vegetables','curd']],['Lunch idea','Dal, rice and cooked vegetables',['dal','rice','vegetables']],['Dinner idea','Paneer, roti and vegetables',['paneer','roti','vegetables']]]
    },
    eggs: {
      quick:[['Breakfast idea','Prepared eggs, toast and fruit',['cooked eggs','bread','fruit']],['Lunch idea','Prepared dal, rice and vegetables',['cooked dal','cooked rice','vegetables']],['Dinner idea','Egg and vegetable roti wrap',['cooked eggs','prepared roti','vegetables']]],
      cooking:[['Breakfast idea','Vegetable eggs and toast',['eggs','vegetables','bread']],['Lunch idea','Dal, rice and vegetables',['dal','rice','vegetables']],['Dinner idea','Egg curry, roti and vegetables',['eggs','roti','vegetables']]]
    },
    vegan: {
      quick:[['Breakfast idea','Oats, soy drink and fruit',['oats','soy drink','fruit']],['Lunch idea','Prepared chickpea and rice bowl',['cooked chickpeas','cooked rice','vegetables']],['Dinner idea','Tofu and vegetable roti wrap',['tofu','prepared dairy-free roti','vegetables']]],
      cooking:[['Breakfast idea','Vegetable poha and soy drink',['poha','vegetables','soy drink']],['Lunch idea','Chickpeas, rice and vegetables',['chickpeas','rice','vegetables']],['Dinner idea','Tofu, roti and vegetables',['tofu','dairy-free roti','vegetables']]]
    },
    mixed: {
      quick:[['Breakfast idea','Prepared eggs, toast and fruit',['cooked eggs','bread','fruit']],['Lunch idea','Prepared chicken, rice and vegetables',['cooked chicken','cooked rice','vegetables']],['Dinner idea','Prepared dal and vegetable roti wrap',['cooked dal','prepared roti','vegetables']]],
      cooking:[['Breakfast idea','Vegetable eggs and toast',['eggs','vegetables','bread']],['Lunch idea','Chicken, rice and vegetables',['chicken','rice','vegetables']],['Dinner idea','Dal, roti and vegetables',['dal','roti','vegetables']]]
    }
  };
  const habits = {
    consistency:{title:'Make the next session easy to find.',body:'Choose calendar times that fit the draft layout. Keep the equipment and the plan somewhere easy to find.'},
    time:{title:'Protect the time you already have.',body:'Keep the session inside the selected time limit. The layout leaves preparation and finishing space instead of filling every minute with more movements.'},
    knowledge:{title:'Give every movement a clear instruction.',body:'Before the final plan is released, each chosen movement needs a clear explanation, an appropriate demonstration and a way to ask for a substitution.'},
    food:{title:'Reduce repeat food decisions.',body:'Use the eating-pattern and preparation-time choices to narrow the meal options. Ingredient checks and suitable portions still come before a final food plan.'}
  };

  function normalise(input) {
    const errors = [];
    if (!input || typeof input !== 'object' || Array.isArray(input)) return {profile:null, errors:[{field:'profile',message:'Provide the questionnaire answers before building a draft.'}]};
    const get = key => own(input,key) ? input[key] : undefined;
    function number(key, min, max, whole=false, optional=false) {
      const raw=get(key);
      if (optional && (raw === undefined || raw === null || raw === '')) return null;
      const allowedType=typeof raw === 'number' || typeof raw === 'string';
      const text=allowedType?String(raw).trim():'';
      const value=Number(text);
      const numericText=whole?/^\d+(?:\.0+)?$/:/^\d+(?:\.\d+)?$/;
      if (!text || !numericText.test(text) || !Number.isFinite(value) || value<min || value>max || (whole && !Number.isInteger(value))) {
        errors.push({field:key,message:'Enter '+(whole?'a whole-number ':'')+key+' from '+min+' to '+max+'.'});
        return null;
      }
      return value;
    }
    function choice(key, options, fallback) {
      const raw=get(key);
      if ((raw===undefined || raw===null || raw==='') && fallback!==undefined) return fallback;
      if (!options.includes(raw)) {errors.push({field:key,message:'Choose a valid answer for '+key+'.'});return '';}
      return raw;
    }
    function text(key) {
      const raw=get(key);
      if (raw==null) return '';
      if (typeof raw!=='string' || raw.length>200 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(raw)) {errors.push({field:key,message:'Use a short text answer for '+key+'.'});return '';}
      return raw.trim();
    }
    const age=number('age',12,110,true);
    const profile={
      age,
      limitations:choice('limitations',['none','yes','unsure']),
      goal:choice('goal',age!==null && age<18?['active','strength','fitness','sport']:['muscle','strength','fitness','weight']),
      height:number('height',50,300), weight:number('weight',10,500),
      experience:choice('experience',['new','some','regular']),
      days:number('days',1,6,true), minutes:number('minutes',20,60,true),
      equipment:choice('equipment',['bodyweight','dumbbells','gym','other']),
      equipmentOther:text('equipmentOther'),
      activity:choice('activity',['sitting','mixed','standing','physical']),
      diet:choice('diet',['vegetarian','eggs','vegan','mixed']),
      allergyStatus:choice('allergyStatus',['none','yes','unsure'],'unsure'),
      allergies:text('allergies'), avoid:text('avoid'),
      prep:choice('prep',['10','20','40','flexible']),
      budget:number('budget',0,100000,false,true),
      obstacle:choice('obstacle',['consistency','time','knowledge','food'])
    };
    if (profile.minutes!==null && ![20,30,45,60].includes(profile.minutes)) errors.push({field:'minutes',message:'Choose a session length of 20, 30, 45 or 60 minutes.'});
    if (profile.equipment==='other' && !profile.equipmentOther) errors.push({field:'equipmentOther',message:'Describe the equipment available for this profile.'});
    if (profile.equipment!=='other') profile.equipmentOther='';
    return {profile,errors};
  }

  function base(profile, errors) {
    return {status:'invalid',rulesVersion,profile,title:'Check the questionnaire first.',summary:'Some answers need correcting before a draft can be built.',facts:[],decisions:[],coverage:[],training:{status:'not-built',availableDays:0,plannedDays:0,minutes:0,layout:'',description:'',notice:''},sessions:[],food:{status:'not-built',meals:[],notice:''},habit:null,notices:['This is a draft planning structure. Exercise choices, progression, food portions and suitability still need review before a paid service launches.'],reviewReasons:[],errors};
  }
  const decision = (id,title,body,fields) => ({id,title,body,fields});
  function build(input) {
    const checked=normalise(input);
    const out=base(checked.profile,checked.errors);
    if (out.errors.length) return out;
    const a=out.profile;
    out.facts=[{label:'Time available',value:a.days+' days × '+a.minutes+' min'},{label:'Training space',value:labels.equipment[a.equipment]},{label:'Eating pattern',value:labels.diet[a.diet]},{label:'Starting level',value:labels.experience[a.experience]}];
    out.training.availableDays=a.days;
    out.training.minutes=a.minutes;
    if (a.age<18) out.reviewReasons.push(decision('youth','A separate youth route.','This first starter library is for adults aged 18–64. A youth activity and balanced-eating service needs its own content, guardian involvement and review process. No adult routine or food plan is produced here.',['age']));
    if (a.age>=65) out.reviewReasons.push(decision('older-adult','A separate older-adult route.','This first starter library covers ages 18–64. Ages 65–110 remain accepted by the questionnaire, with a separate route to develop and review. This is a limit of the current library, not a claim that age alone prevents exercise.',['age']));
    if (a.limitations!=='none') out.reviewReasons.push(decision('limitations','Suitability needs a closer look.','A condition, injury, pain or uncertainty was flagged. This draft builder does not interpret it or supply a standard routine or meal outline.',['limitations']));
    if (out.reviewReasons.length) {
      out.status='review';out.title='This profile needs a different route.';
      out.summary='Your answers are retained in the profile. A suitable review process comes before a plan.';
      out.training.status='review';out.food.status='review';
      out.training.notice=out.food.notice='No automatic plan is provided for this profile.';
      out.decisions=out.reviewReasons.map(item=>({...item,fields:[...item.fields]}));
      out.coverage=Object.keys(a).map(field=>({field,label:field,status:'review',detail:'Recorded for the appropriate review route; not used to issue an automatic plan.'}));
      return out;
    }
    out.status='draft';
    const limitedFood=a.allergyStatus!=='none' || Boolean(a.allergies || a.avoid);
    let cap=a.experience==='regular'?4:3;
    if (a.goal==='fitness' || a.goal==='weight') cap=Math.min(cap,3);
    if (a.minutes===20 && a.experience==='new') cap=Math.min(cap,2);
    if (a.activity==='physical') cap=Math.min(cap,a.experience==='regular'?3:2);
    const count=Math.min(a.days,cap);
    const split=count===4 && a.experience==='regular' && a.equipment!=='bodyweight' && (a.goal==='strength'||a.goal==='muscle');
    const layout=split?'Upper / lower layout':'Full-body movement layout';
    const unused=a.days-count;
    out.title=a.equipment==='gym'?'A draft built around your gym routine.':'A draft with room for everyday life.';
    out.summary=labels.goal[a.goal]+', '+labels.equipment[a.equipment].toLowerCase()+', and '+a.minutes+' minutes available per session. Your answers select the structure below; the content is still a draft.';
    const equipmentHeld=a.equipment==='other';
    out.training={status:equipmentHeld?'review':'draft',availableDays:a.days,plannedDays:equipmentHeld?0:count,minutes:a.minutes,layout:equipmentHeld?'Pending equipment review':layout,description:equipmentHeld?'Training is held until the equipment description is reviewed. Your available days and time are retained.':count+' illustrative calendar slots from '+a.days+' available days.'+(unused?' '+unused+' available '+(unused===1?'day is':'days are')+' left unassigned.':''),notice:'This calendar is a design example, not a prescribed weekly exercise dose. The final exercises, sets, repetitions, load and progression need review.'};
    out.decisions.push(
      decision('goal','Your main focus',goals[a.goal].detail,['goal']),
      decision('time','Your time sets the boundary',a.days+' days and '+a.minutes+' minutes are your upper limits. '+(equipmentHeld?'No calendar slots are assigned until your equipment is reviewed.':'The draft uses '+count+' calendar slots; it does not turn every available day into a required workout.'),['days','minutes']),
      decision('experience','A starting structure for your experience',a.experience==='regular'?'Regular training allows this draft to consider a broader layout; a 4-day upper/lower format is used only when the other answers fit.':'This draft starts with at most 3 movement sessions for a new or returning profile, and uses fewer when the available time or daily demands call for it. This is a starter-template rule, not a universal training recommendation.',['experience']),
      decision('equipment','Use what is available',a.equipment==='other'?'Your equipment description needs review before selecting movements.':labels.equipment[a.equipment]+' selects the movement-example collection. No extra gym or bench access is assumed for a home profile.',['equipment','equipmentOther']),
      decision('activity','Account for the rest of the day',a.activity==='physical'?'Physically demanding work caps the draft workload and can reduce the number of sessions or movement examples. Where a layout is available, it leaves extra finishing space. Actual recovery needs still require review.':a.activity==='standing'?'Time on your feet is recorded. Where a layout is available, it leaves extra finishing space rather than assuming the rest of the day is sedentary.':a.activity==='sitting'?'A mostly seated day adds a reminder to plan ordinary movement outside the session; no daily step target is invented.':'A mixture of sitting and walking is recorded so the final review can consider activity beyond workouts.',['activity']),
      decision('food','Your eating pattern and preparation time',labels.diet[a.diet]+' selects the ingredient collection. '+(a.prep==='10'?'The shortest preparation choice uses assembly examples with ingredients already prepared.':a.prep==='20'?'The draft uses simple assembly formats and flags preparation that must happen beforehand.':a.prep==='40'?'The longer preparation choice allows examples involving cooking.':'Flexible preparation time allows cooking examples without a promised time limit.'),['diet','prep']),
      decision('measurements','Keep the measurements accurate',a.height+' cm and '+a.weight+' kg are retained without rounding. This draft has no calorie, portion or loading formula, so changing height alone does not invent a different workout.',['height','weight']),
      decision('budget','Keep the budget visible',a.budget===null?'No daily food budget was provided. Meal examples are not priced.':'The recorded food budget is ₹'+a.budget+' per day. Local ingredient prices and portions have not been checked; the example meals are not claimed to fit that amount.',['budget'])
    );
    if (a.equipment==='other') {
      out.training.notice='Equipment reported: '+a.equipmentOther+'. A reviewer needs to match movements to it before a training layout is supplied.';
    } else {
      const rawLimit=a.minutes===20?3:a.minutes===30?4:5;
      const movementLimit=Math.max(3,Math.min(rawLimit,a.experience==='new'?4:5)-(a.activity==='physical'?1:0));
      for(let i=0;i<count;i++) {
        const upper=split && i%2===0, lower=split && !upper;
        const keys=upper?['push','pull','trunk']:lower?['squat','hinge','trunk']:i%2===0?['squat','push','pull','hinge','trunk']:['hinge','pull','push','squat','trunk'];
        const preparation=a.minutes===20?4:a.minutes===30?5:6;
        const finishing=(a.activity==='physical'||a.activity==='standing')?6:4;
        const variety=a.goal==='fitness'||a.goal==='weight'?Math.floor(a.minutes/5):0;
        const blocks=[{label:'Preparation and technique space',minutes:preparation},{label:'Main movement examples',minutes:a.minutes-preparation-finishing-variety}];
        if(variety) blocks.push({label:'Space for an activity you enjoy',minutes:variety});
        blocks.push({label:'Finishing and notes',minutes:finishing});
        out.sessions.push({id:'session-'+(i+1),day:dayNames[count][i],title:upper?'Upper-body format '+(i<2?'A':'B'):lower?'Lower-body format '+(i<2?'A':'B'):'Full-body format '+(i%2===0?'A':'B'),minutes:a.minutes,focus:goals[a.goal].focus,blocks,movements:keys.slice(0,movementLimit).map(key=>{const [category,example,note]=movementLibrary[a.equipment][key];return {category,example,note};})});
      }
    }
    out.food.notice='Illustrative food formats only. Portions, ingredients, preparation, food safety and local prices still need checking. A no-known-allergies answer is not an allergy-safety guarantee.';
    if (limitedFood) {
      out.food.status='review';
      out.food.notice='Meal examples are held for review. '+(a.allergyStatus!=='none'?'Allergy information is reported or needs checking. ':'')+(a.allergies?'Allergies entered: '+a.allergies+'. ':'')+(a.avoid?'Foods to avoid: '+a.avoid+'. ':'')+'The builder does not guess how to interpret food restrictions.';
    } else {
      out.food.status='draft';
      const quick=a.prep==='10'||a.prep==='20';
      out.food.meals=meals[a.diet][quick?'quick':'cooking'].map(([slot,title,ingredients],i)=>{
        const prepared=ingredients.filter(ingredient=>/^(cooked|prepared)\b/.test(ingredient));
        const preparedList=prepared.length>1?prepared.slice(0,-1).join(', ')+' and '+prepared.at(-1):prepared[0];
        const prepNote=quick?(prepared.length?'Assembly assumes '+preparedList+' already prepared. Total preparation time is not guaranteed.':'Assembly example; preparation time depends on the ingredients and method.'):'Cooking example; preparation time depends on the ingredients and method.';
        return {id:'meal-'+(i+1),slot,title,ingredients:[...ingredients],description:'An example from the '+labels.diet[a.diet].toLowerCase()+' collection; quantities and substitutions are not prescribed.',prepNote};
      });
    }
    out.habit={...habits[a.obstacle]};
    out.decisions.push(decision('obstacle','Make the main difficulty visible',out.habit.body,['obstacle']));
    const coverageDetails={
      age:['used','Selects this first adult library (18–64); other accepted ages use a separate review route.'],
      limitations:['used','No limitation was flagged. This is a questionnaire answer, not medical clearance.'],
      goal:['used','Selects the focus and the layout priorities.'],
      height:['recorded','Exact measurement retained; this draft has no calculation that uses it.'],
      weight:['recorded','Exact measurement retained; this draft has no calorie or portion calculation.'],
      experience:['used','Limits starter frequency and the number of movement examples.'],
      days:['used','Sets the maximum available days, not a compulsory workout count.'],
      minutes:['used','Sets the time boundary and the number of movement examples.'],
      equipment:[a.equipment==='other'?'review':'used',a.equipment==='other'?'Training held until the equipment description is checked.':'Selects the equipment-specific movement collection.'],
      equipmentOther:[a.equipment==='other'?'review':'recorded',a.equipment==='other'?'Description retained for review.':'Not needed for the selected equipment category.'],
      activity:['used','Changes the explanation and, for demanding work, caps the draft workload.'],
      diet:[limitedFood?'review':'used',limitedFood?'Eating pattern retained while food examples await review.':'Selects the meal and ingredient collection.'],
      allergyStatus:[limitedFood?'review':'used',limitedFood?'Food examples withheld until allergy information and exclusions are checked.':'No known allergies reported; ingredient suitability still needs checking.'],
      allergies:[a.allergies?'review':'recorded',a.allergies?'Free-text allergies require review.':'No free-text allergy details entered; the separate allergy answer determines the route.'],
      avoid:[a.avoid?'review':'recorded',a.avoid?'Free-text food exclusions require review.':'No other food exclusions entered.'],
      prep:[limitedFood?'review':'used',limitedFood?'Preparation preference retained for the food review.':'Selects assembly or cooking examples and explains preparation assumptions.'],
      budget:['recorded','Budget retained, but ingredients and portions have not been costed.'],
      obstacle:['used','Selects the practical next-step note.']
    };
    out.coverage=Object.keys(a).map(field=>({field,label:field,status:coverageDetails[field][0],detail:coverageDetails[field][1]}));
    out.notices.push('The website still needs verified purchase access and saved plans before a paid launch. This draft does not enforce one use per purchase.');
    return out;
  }
  Object.values(labels).forEach(Object.freeze);
  Object.freeze(labels);
  return Object.freeze({build,labels,rulesVersion});
});
