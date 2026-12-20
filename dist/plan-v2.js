'use strict';
/* Versioned, deterministic candidate planner; no external APIs or clinical claims.
 * All new programming and meal content is deliberately unapproved until reviewed.
 */
(function(root,factory){
  const api=typeof module==='object'&&module.exports?factory(require('./plan-v2-schema.js'),require('./plan-v2-catalog.js')):factory(root.LeanV2Schema,root.LeanV2Catalog);
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.LeanPlanV2=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(S,C){
  const version=S.version;
  // An explicit future code review must update this flag and the reviewed version.
  // Changing a Worker environment variable cannot approve draft exercise or meal content.
  const PROFESSIONALLY_REVIEWED=false;
  const goalName={strength:'Strength',cardio:'Cardio',core:'Core',mobility:'Mobility'};
  const equipmentName=id=>S.label('equipmentItems',id)===id?S.label('supports',id):S.label('equipmentItems',id);
  const stringList=(items)=>items.join(', ');
  const lowNew=p=>['new','returning'].includes(p.experience);
  const levelFor=(p,g)=>lowNew(p)||!p.familiar.includes(g)?0:p.experience==='basic'?1:2;
  function allowedExercises(p){
    const available=new Set([...S.availableEquipment(p),...p.supports.filter(x=>x!=='none')]);
    if(available.has('adjustableBench'))available.add('bench');
    return C.exercises.filter(e=>e.requires.every(eq=>available.has(eq))&&
      (p.floor==='yes'||e.position!=='floor')&&(p.impact==='either'||e.impact==='low')&&e.level<=levelFor(p,e.goal));
  }
  function spacedDays(days,n,avoid){
    if(n===0)return [];
    const options=days.filter(d=>!avoid.includes(d));
    if(n>=options.length)return options;
    // Choose the most evenly spaced combination, deterministic tie-breaking.
    let best=[],score=-Infinity;
    function scan(i,chosen){
      if(chosen.length===n){
        const pos=chosen.map(d=>S.weekdays.indexOf(d));
        const gaps=pos.map((v,j)=>((pos[(j+1)%pos.length]-v+7)%7)||7);
        const metric=Math.min(...gaps)*100+gaps.reduce((sum,g)=>sum-Math.abs(g-7/n),0);
        if(metric>score){score=metric;best=chosen.slice();}return;
      }
      for(let j=i;j<options.length;j++)scan(j+1,[...chosen,options[j]]);
    }
    scan(0,[]);return best;
  }
  function training(p){
    const pool=allowedExercises(p),reasons=[];
    const known=p.activityDays||[],external=p.existing==='yes';
    let cap=lowNew(p)?3:p.experience==='basic'?4:5;
    if(p.goals.includes('strength'))cap=Math.min(cap,p.experience==='experienced'?4:3);
    if(p.effort==='frequent')cap=Math.min(cap,3);
    if(external)cap=Math.min(cap,p.frequency==='5+'?1:p.frequency==='3-4'?2:3);
    if(external&&p.activityMinutes!=null&&p.activityMinutes>=120)cap=Math.min(cap,2);
    const available=p.weekdays.length?p.weekdays:S.weekdays;
    const candidates=spacedDays(available,Math.min(p.days,available.length-known.filter(x=>available.includes(x)).length),known);
    const active=spacedDays(candidates,Math.min(cap,candidates.length),[]);
    if(!active.length)reasons.push('No new training day fits the confirmed availability and existing activities.');
    if(p.goals.some(g=>!pool.some(e=>e.goal===g)))reasons.push('A selected goal has no exercise compatible with your confirmed equipment and preferences.');
    if(reasons.length)return {status:'review',reasons,schedule:[]};
    const slots=active.map(day=>{
      const total=p.dayMinutes[day]||p.minutes;
      const warm=total>=45?7:5,cool=5;
      const main=total-warm-cool;
      return {day,total,warm,cool,main,blocks:Math.max(1,Math.min(total<=30||lowNew(p)?4:5,Math.floor(main/4)))};
    });
    if(slots.reduce((a,b)=>a+b.blocks,0)<p.goals.length)return {status:'review',reasons:['The confirmed session time and available days cannot cover every selected goal. Increase availability or select fewer priorities.'],schedule:[]};
    const frequency=Object.fromEntries(p.goals.map(g=>[g,0])),used={},byDay={};
    let strengthRegion='upper';
    for(const slot of slots){
      const selected=[],assigned=new Set();
      for(let i=0;i<slot.blocks;i++){
        // Cover each goal first; then honor the selected primary while retaining variety.
        const order=p.goals.slice().sort((a,b)=>{
          const score=g=>frequency[g]===0?-100:frequency[g]/(p.priority===g?1.7:1)+(assigned.has(g)?0.45:0);
          return score(a)-score(b)||((p.priority===a?-1:0)-(p.priority===b?-1:0));
        });
        const g=order[0];
        let choices=pool.filter(e=>e.goal===g&&!selected.some(s=>s.id===e.id));
        if(!choices.length)choices=pool.filter(e=>e.goal===g);
        if(g==='strength'){
          const next=strengthRegion==='upper'?'lower':'upper';
          if(choices.some(e=>e.region===next))choices=choices.filter(e=>e.region===next);
          strengthRegion=next;
        }
        const score=e=>(used[e.id]||0)*4-(e.requires.length?1.8:0)-(e.level>0?.15:0);
        choices.sort((a,b)=>score(a)-score(b)||a.id.localeCompare(b.id));
        const ex=choices[0];
        used[ex.id]=(used[ex.id]||0)+1;frequency[g]++;assigned.add(g);
        const blockMinutes=Math.floor(slot.main/slot.blocks)+(i<slot.main%slot.blocks?1:0);
        const level=levelFor(p,g);
        const simpler=pool.filter(e=>e.goal===g&&e.id!==ex.id&&e.region===ex.region&&e.level<=ex.level).sort((a,b)=>a.requires.length-b.requires.length||a.level-b.level)[0]||
          pool.find(e=>e.goal===g&&e.id!==ex.id&&e.level<=ex.level);
        const timed=['cardio','mobility','core'].includes(g);
        selected.push({...ex,blockMinutes,sets:timed?1:level===0?1:2,
          repetitions:timed?'Easy practice within the block; take breaks as needed':level===0?'6–8 controlled repetitions':'8–10 controlled repetitions',
          restSeconds:timed?null:60,technique:ex.how,
          alternative:simpler?{id:simpler.id,name:simpler.name,requires:simpler.requires,position:simpler.position,impact:simpler.impact,technique:simpler.how}:null});
      }
      const regions=[...new Set(selected.map(ex=>ex.region))];
      const prep={upper:'Gentle shoulder, elbow and wrist movement',lower:'Gentle hip, knee and ankle movement',trunk:'Easy standing trunk movement and breathing',cardio:'Slow walking or easy marching before aerobic activity'};
      const down={upper:'Relax shoulders and gently stretch arms within a comfortable range',lower:'Gentle ankle movement and comfortable calf or hip stretch',trunk:'Relax the trunk and breathe normally',cardio:'Keep moving slowly as breathing settles'};
      const warmup=[{name:'Easy walking or marching in place',minutes:Math.max(2,slot.warm-2),instructions:'Begin slowly in a clear space; keep effort comfortable.',requires:[],position:'standing',impact:'low'},{name:regions.map(r=>prep[r]).join('; '),minutes:2,instructions:'Practise the planned movement patterns without resistance where appropriate. For resistance work, use easy unloaded or light familiar practice before working sets; do not start with a heavy load.',requires:[],position:'standing',impact:'low'}];
      const cooldown=[{name:'Gradually slow your movement',minutes:3,instructions:'Easy walking or marching; do not abruptly stop vigorous activity.',requires:[],position:'standing',impact:'low'},{name:regions.map(r=>down[r]).join('; '),minutes:2,instructions:'Use gentle comfortable movements and relaxed breathing. Never force a stretch or continue through pain.',requires:[],position:'standing',impact:'low'}];
      byDay[slot.day]={day:slot.day,kind:'training',title:[...assigned].map(g=>goalName[g]).join(' + '),goals:[...assigned],availableMinutes:slot.total,warmUpMinutes:slot.warm,mainMinutes:slot.main,coolDownMinutes:slot.cool,warmup,exercises:selected,cooldown};
    }
    const schedule=S.weekdays.map(day=>byDay[day]||{day,kind:known.includes(day)?'existing':'recovery',title:known.includes(day)?'Existing activity':'Rest / recovery',availableMinutes:0,
      activityOption:known.includes(day)?'Your existing activity; do not add a new Lean Is Law workout here.':'Rest or comfortable everyday movement; no extra workout prescribed.'});
    return {status:'example',schedule,plannedDays:active.length,availableDays:p.days,coverage:frequency,level:S.label('experience',p.experience),
      guidance:'Availability is not a requirement to train hard on each day. '+(external&&!known.length?'Existing activity days are unspecified; rearrange the illustrative schedule around them, or use the conflicting day for rest instead. ':'')+
      (p.effort==='frequent'?'The calendar uses a conservative number of new sessions because of your daily physical workload. ':'')+
      'All time blocks include transitions and rest; finish early if you need more rest. Never rush to complete a block.'};
  }
  const alias={
    'onion':'onion','onions':'onion','garlic':'garlic','root vegetables':'root','mushroom':'mushroom','mushrooms':'mushroom','soy':'soy','soya':'soy','soy products':'soy','peanuts':'peanut','peanut':'peanut','tree nuts':'treeNut','nuts':'treeNut','wheat':'wheat','roti':'wheat','chapati':'wheat',
    'dairy':'animal:dairy','milk products':'animal:dairy','eggs':'animal:eggs','seafood':'animal:seafood','fish':'animal:fish','chicken':'animal:chicken','poultry':'animal:chicken','mutton':'animal:goat','pork':'animal:pork',
    'rice':'rice','urad':'urad','urad dal':'urad','idli':'idli','dosa':'dosa','poha':'poha','lentils':'lentil','dal':'lentil','chana':'chickpea','chickpeas':'chickpea','rajma':'rajma','beans':'beans','green beans':'beans','moong dal':'moong','milk':'milk','curd':'curd','paneer':'paneer','tofu':'tofu','almonds':'almond','potatoes':'potato','potato':'potato','carrots':'carrot','beetroot':'beet','tomatoes':'tomato','tomato':'tomato','capsicum':'capsicum','cucumber':'cucumber','spinach':'spinach','banana':'banana','bananas':'banana','apple':'apple','apples':'apple','guava':'guava','orange':'orange','papaya':'papaya','oats':'oats','millet':'millet','cumin':'cumin','turmeric':'turmeric','okra':'okra','cabbage':'cabbage','bottle gourd':'gourd','pumpkin':'pumpkin','salt':'salt','oil':'oil'
  };
  function foodRestrictions(p){
    const deny=new Set(p.exclusions.filter(x=>!['other','none'].includes(x)));
    const unknown=[];
    if(p.exclusions.includes('other')){
      for(const item of p.otherExclusion.toLowerCase().split(/[,;\n]+/).map(s=>s.trim()).filter(Boolean)){
        const key=Object.hasOwn(alias,item)?alias[item]:null;
        if(key)deny.add(key);else unknown.push(item);
      }
    }
    return {deny,unknown};
  }
  function food(p){
    const {deny,unknown}=foodRestrictions(p);
    if(unknown.length)return {status:'review',reasons:['Some requested ingredient exclusions are not supported by the automatic library. Contact support before purchasing.'],days:[]};
    const animal=new Set(p.foods.filter(x=>x!=='plant')),facilities=new Set(p.facilities.filter(x=>x!=='none'));
    const cooks=S.cooks(p),limit=p.prep==='flexible'?Infinity:Number(p.prep);
    const allowed=m=>m.ingredients.every(id=>{
      const definition=C.ingredients[id];if(!definition)return false;
      return (!definition.animal||animal.has(definition.animal))&&!deny.has(id)&&
        (!definition.animal||!deny.has('animal:'+definition.animal))&&!definition.tags.some(t=>deny.has(t));
    })&&m.facilities.every(x=>facilities.has(x))&&m.minutes<=limit;
    const pool=C.meals.filter(allowed).filter(m=>cooks||m.facilities.length===0);
    if(['breakfast','main','snack'].some(s=>!pool.some(m=>m.slot===s)))
      return {status:'review',reasons:['The combination of food exclusions and cooking facilities leaves too few compatible meal choices.'],days:[]};
    const usage={},proteinUsage={},stapleUsage={},vegUsage={},days=[];
    const lowBudget=p.budget!=null&&p.budget<200;
    function choose(slot,index,usedToday){
      const options=pool.filter(m=>m.slot===slot);
      const protein=m=>m.ingredients.find(id=>['lentil','moong','chickpea','rajma','tofu','soy','roastedChana','paneer','curd','milk','egg','chicken','fish','prawn','goat','pork','peanut','almond'].includes(id))||'';
      const preferred=m=>['none','variety'].includes(p.staple)||p.staple==='both'&&['rice','roti'].includes(m.staple)||p.staple===m.staple;
      const veg=m=>m.ingredients.find(id=>['spinach','cucumber','tomato','cabbage','capsicum','beans','gourd','pumpkin','okra','potato','carrot','beet','mushroom'].includes(id));
      const score=m=> {
        const pr=protein(m);
        return (usage[m.id]||0)*15+(proteinUsage[pr]||0)*2.4+(usedToday.has(pr)?8:0)
          +(preferred(m)?0:10)+((slot==='main'&&['both','variety','none'].includes(p.staple))?(stapleUsage[m.staple]||0)*2:0)+(vegUsage[veg(m)]||0)*1.6+(lowBudget?(m.cost-1)*7:0)
          +(cooks&&facilities.has('utensils')&&m.facilities.length===0?3:0)
          +(p.mealSource==='mixed'&&index%2===0&&m.facilities.length?2:0)
          -(m.ingredients.some(id=>C.ingredients[id].animal)?0.6:0);
      };
      options.sort((a,b)=>score(a)-score(b)||a.id.localeCompare(b.id));
      const m=options[0],pr=protein(m);usage[m.id]=(usage[m.id]||0)+1;proteinUsage[pr]=(proteinUsage[pr]||0)+1;if(pr)usedToday.add(pr);if(slot==='main'){stapleUsage[m.staple]=(stapleUsage[m.staple]||0)+1;if(veg(m))vegUsage[veg(m)]=(vegUsage[veg(m)]||0)+1;}
      return {id:m.id,name:m.name,ingredients:m.ingredients.map(id=>C.ingredients[id].name),ingredientIds:[...m.ingredients],facilities:[...m.facilities],minutes:m.minutes,method:m.method,staple:m.staple,costTier:m.cost,
        source:m.facilities.length?'Preparation at home':'Prepared / ready-to-eat choice'};
    }
    for(let i=0;i<7;i++){
      const usedToday=new Set(),meals={breakfast:choose('breakfast',i,usedToday),lunch:choose('main',i,usedToday),snack:choose('snack',i,usedToday),dinner:choose('main',i,usedToday)};
      days.push({day:S.weekdays[i],meals,...Object.fromEntries(Object.entries(meals).map(([k,m])=>[k,m.name]))});
    }
    // Use actual permitted ingredients to present useful, compatible swaps.
    const actual=new Set(days.flatMap(d=>Object.values(d.meals).flatMap(m=>m.ingredientIds)));
    const featured=new Set(days.flatMap(d=>[d.meals.lunch.name,d.meals.dinner.name]));
    const compatible=pool.filter(m=>m.slot==='main'&&!featured.has(m.name));
    const unique=[];
    for(const m of compatible){if(!unique.some(x=>x.name===m.name)){unique.push(m);if(unique.length===4)break;}}
    const swaps=unique.map(m=>({name:m.name,ingredients:m.ingredients.map(id=>C.ingredients[id].name),ingredientIds:[...m.ingredients],method:m.method,facilities:m.facilities,minutes:m.minutes}));
    return {status:'example',days,swaps,shopping:[...actual].map(id=>C.ingredients[id].name).sort(),
      guidance:(p.mealSource==='prepared'?'Look for these combinations at your mess, canteen or food service; confirm actual ingredients and availability. ':p.mealSource==='family'?'Discuss these ideas with the person preparing your meals; confirm actual ingredients and facilities. ':'Check the preparation notes, facilities and ingredients; ready-cooked components must be obtained or safely prepared in advance. ')+
      (p.budget==null?'No daily food budget was entered. ':lowBudget?'Value-oriented staples are prioritised; no food amount is reduced to meet the budget. ':'Budget is a preference, not a priced shopping list. ')+
      'Actual prices, preparation time and availability vary.'};
  }
  function build(raw){
    const {profile:p,errors}=S.normalize(raw);
    const details={version,reviewStatus:'NOT PROFESSIONALLY REVIEWED',suitableForSale:PROFESSIONALLY_REVIEWED,boundaries:'General workout and meal examples, not medical or dietetic assessment.'};
    const model={status:'invalid',rulesVersion:version,profile:p,errors,reviewReasons:[],workout:{status:'not-built',schedule:[]},food:{status:'not-built',days:[]},details,habit:null};
    if(errors.length)return model;
    if(!p.confirmed){model.errors=[{step:10,field:'confirmed',message:'Review and confirm your answers.'}];return model;}
    if(p.age<18||p.age>=65)model.reviewReasons.push('Our current automatic plan library supports ages 18–64 only. Other age groups need separately reviewed content.');
    if(p.limitations!=='none')model.reviewReasons.push('Your health or exercise concern needs individual professional guidance before a standard plan.');
    if(p.allergyStatus!=='none')model.reviewReasons.push('Food-related health concerns need professional review before a standard automated plan.');
    if(model.reviewReasons.length){model.status='review';return model;}
    model.workout=training(p);
    // Only practical meal inputs cross this boundary. Suitability checks run first.
    const {foods,exclusions,otherExclusion,staple,mealSource,facilities,prep,budget}=p;
    model.food=food({foods,exclusions,otherExclusion,staple,mealSource,facilities,prep,budget});
    model.reviewReasons.push(...(model.workout.reasons||[]),...(model.food.reasons||[]));
    if(model.reviewReasons.length){model.status='review';model.workout={status:'review',schedule:[]};model.food={status:'review',days:[]};return model;}
    model.status='draft';
    // Keep optional measurements on the review screen only, as promised in the privacy policy.
    model.profileSummary=S.review(p).map((rows,i)=>({title:S.topics[i],
      rows:rows.filter(([key])=>key!=='Height'&&key!=='Weight')}));
    const actions={
      time:'Keep the planned session within the confirmed total time. If time runs short, end early rather than skip the preparation or recovery phases.',
      knowledge:'Use the session order and technique notes; practise unfamiliar movements with a qualified trainer before using resistance.',
      progress:'Record movement quality and comfortable effort. Discuss changes in resistance or complexity with a trainer; do not increase all demands at once.',
      food:'Use the compatible meal ideas to plan shopping or discuss available options with your household or food service.',
      none:'Use a simple weekly record of sessions and meals that fit your routine.'
    };
    model.habit={dailyContext:S.label('movement',p.movement)+'; '+S.label('effort',p.effort)+'. '+(p.movement==='seated'?'Consider comfortable movement breaks during your normal day. ':p.movement==='standing'?'Account for time already spent on your feet when planning rest. ':'Work with your normal movement pattern. ')+(p.existing==='yes'?'Existing activities count toward weekly commitments.':'No existing activities disclosed.'),
      actions:[actions[p.obstacle],'Plan around your actual schedule. Rest or end a session early if needed; do not compensate by doubling the next session.']};
    model.details.exerciseGuidance={startingLevel:S.label('experience',p.experience)+'. Only use movements you understand and can perform comfortably.',effort:'Use controllable effort. Stop for pain, dizziness, chest discomfort or unusual symptoms and seek appropriate guidance.',progress:'Begin with familiar technique and manageable resistance. A qualified trainer should confirm form, load, progression and recovery. No lifting weight is prescribed from your body weight or available dumbbells.'};
    model.details.foodGuidance={warning:'No calorie targets, prescribed portions, weight goals or allergy-safe guarantees. Check ingredients and safe preparation.'};
    return model;
  }
  function eligible(model){return model?.rulesVersion===version&&model.status==='draft'&&model.workout?.status==='example'&&model.food?.status==='example'&&model.workout.schedule.length===7&&model.food.days.length===7&&model.reviewReasons?.length===0;}
  function sample(kind='home'){
    const p={...S.initial(),age:'27',limitations:'none',goals:['strength','core','cardio'],priority:'strength',height:'175',weight:'70',impact:'low',floor:'yes',experience:'basic',familiar:['strength','core'],days:'4',weekdays:['Monday','Wednesday','Friday','Sunday'],minutes:'30',dayMinutes:{Friday:20,Sunday:45},equipment:'dumbbells',supports:['mat'],dumbbellCount:'two',dumbbellType:'fixed',dumbbellWeights:'2 x 5 kg',movement:'seated',effort:'light',existing:'no',foods:['dairy','eggs','chicken'],allergyStatus:'none',exclusions:['onion','garlic'],staple:'both',mealSource:'self',facilities:['stove','fridge','utensils'],prep:'20',budget:'180',obstacle:'time',confirmed:false};
    if(kind==='gym')Object.assign(p,{goals:['strength','cardio','mobility'],priority:'equal',experience:'experienced',familiar:['strength','cardio','mobility'],equipment:'gym',equipmentItems:['dumbbells','bench','legPress','chestPress','bike','latPulldown'],minutes:'45',dayMinutes:{},foods:['dairy','eggs','fish'],exclusions:['none'],mealSource:'family',facilities:[],prep:'',budget:'300',obstacle:'progress'});
    if(kind==='hostel')Object.assign(p,{goals:['cardio','core','mobility'],priority:'equal',experience:'new',familiar:[],equipment:'bodyweight',supports:['none'],floor:'standing',dumbbellCount:'',dumbbellType:'',dumbbellWeights:'',days:'3',weekdays:[],minutes:'20',dayMinutes:{},foods:['plant'],exclusions:['root','wheat'],staple:'rice',mealSource:'prepared',facilities:[],prep:'',budget:'120',obstacle:'food'});
    return p;
  }
  return Object.freeze({version,PROFESSIONALLY_REVIEWED,build,eligible,sample,allowedExercises,foodRestrictions});
});
