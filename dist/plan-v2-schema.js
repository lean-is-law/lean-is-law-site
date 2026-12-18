'use strict';
/* Shared browser/server V2 intake schema. Only explicitly confirmed choices survive. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.LeanV2Schema=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const version='lean-v2-2026-12-draft';
  const choices={
    limitations:[['none','None of the above','I am not aware of these concerns applying to me.'],['yes','One or more apply to me','I may need individual professional guidance.'],['unsure','I’m not sure','I am uncertain whether the standard plan is suitable.']],
    goals:[['strength','Strength & Muscle Development','Resistance-based training and muscular development.'],['cardio','Cardiovascular Endurance','Stamina and aerobic activity.'],['core','Core Strength & Stability','Trunk strength, stability and body control.'],['mobility','Mobility & Flexibility','Comfortable range of motion and flexibility.']],
    impact:[['low','Prefer low-impact exercises','Avoid jumping and repeated impact.'],['either','Open to both','Use movements suitable for my training experience.']],
    floor:[['yes','Floor exercises are fine'],['standing','Prefer standing or supported exercises','Avoid getting down onto the floor.']],
    experience:[['new','New to training','Little or no experience with structured workouts.'],['returning','Returning after a break','I trained regularly before but took an extended break.'],['basic','Currently training — comfortable with the basics','I exercise regularly and can follow familiar movements independently.'],['experienced','Experienced with structured training','I understand technique and how to adapt training difficulty.']],
    equipment:[['bodyweight','Home — Bodyweight only','No dedicated exercise equipment.'],['dumbbells','Home — Dumbbells only','One or more dumbbells; no additional workout equipment.'],['home','Home — Other or multiple equipment','Select the equipment you actually have.'],['gym','Gym — Equipment access','Select the actual facilities at your gym.']],
    supports:[['wall','Clear wall space'],['chair','Stable chair without wheels'],['mat','Exercise mat'],['none','None of these']],
    freeWeights:[['dumbbells','Dumbbells'],['bands','Resistance bands'],['pullup','Pull-up bar'],['kettlebell','Kettlebells'],['barbell','Barbell and weight plates'],['rack','Squat rack'],['bench','Flat workout bench'],['adjustableBench','Adjustable bench'],['rope','Jump rope'],['mat','Exercise mat']],
    machines:[['chestPress','Chest press machine'],['latPulldown','Lat pulldown machine'],['seatedRow','Seated row machine'],['legPress','Leg press machine'],['legExtension','Leg extension machine'],['legCurl','Leg curl machine'],['cable','Cable machine']],
    cardioEquipment:[['treadmill','Treadmill'],['bike','Stationary exercise bike'],['elliptical','Elliptical trainer'],['rower','Rowing machine'],['stairs','Stair climbing machine']],
    dumbbellCount:[['one','One dumbbell'],['two','Two dumbbells'],['multiple','Three or more dumbbells']],
    dumbbellType:[['fixed','Fixed-weight'],['adjustable','Adjustable-weight'],['both','Both']],
    movement:[['seated','Mostly seated','Most of the day sitting, studying, working or travelling.'],['mixed','Regularly alternating between sitting and moving'],['standing','Mostly standing or walking','Most of the day on my feet.']],
    effort:[['light','Light physical effort','Little strenuous physical work.'],['occasional','Occasional physical effort','Occasional carrying, stairs or demanding tasks.'],['frequent','Frequent physical effort','Regular lifting, carrying, climbing or demanding tasks.']],
    existing:[['no','No'],['yes','Yes']],
    activityTypes:[['outdoor','Outdoor sports (football, cricket, basketball)'],['racquet','Racquet sports'],['walkRunCycle','Walking, running or cycling'],['swim','Swimming'],['martial','Martial arts or combat sports'],['classes','Fitness classes or gym sessions'],['other','Other physical activities']],
    frequency:[['1-2','1–2 days'],['3-4','3–4 days'],['5+','5 or more days']],
    foods:[['dairy','Milk and dairy products (milk, curd, paneer, ghee)'],['eggs','Eggs'],['chicken','Chicken and other poultry'],['fish','Fish'],['seafood','Other seafood'],['goat','Mutton and goat meat'],['pork','Other supported meat (pork)'],['plant','None of these — Plant-based foods only']],
    allergyStatus:[['none','No known restrictions'],['yes','Yes — a health-related food restriction'],['unsure','I’m not sure']],
    exclusions:[['onion','Onion'],['garlic','Garlic'],['root','Root vegetables and bulbs'],['mushroom','Mushrooms'],['soy','Soy products'],['peanut','Peanuts'],['treeNut','Tree nuts'],['wheat','Wheat-based foods'],['other','Other specific ingredients'],['none','No additional food exclusions']],
    staple:[['rice','Rice-based meals'],['roti','Roti-based meals'],['both','Rice and roti'],['variety','A variety of staples'],['none','No particular preference']],
    mealSource:[['self','I prepare my own meals'],['family','Someone at home prepares most of my meals'],['prepared','I rely on prepared meals','Mess, canteen, tiffin, cafeteria or restaurant.'],['mixed','A combination of home-prepared and purchased meals']],
    facilities:[['stove','Gas stove or induction cooktop'],['microwave','Microwave'],['fridge','Refrigerator'],['kettle','Electric kettle'],['utensils','Basic cooking utensils'],['none','No cooking facilities']],
    prep:[['10','10 minutes or less'],['20','11–20 minutes'],['40','21–40 minutes'],['flexible','More than 40 minutes / flexible']],
    obstacle:[['time','Limited time to exercise','Work, studies or daily responsibilities leave limited time.'],['knowledge','Unsure how to structure workouts','I don’t know which exercises, sets or repetitions to include.'],['progress','Unsure how to progress','I already follow a routine but don’t know how to increase difficulty.'],['food','Difficulty planning everyday meals','I struggle to choose meals around my preferences, budget and schedule.'],['none','None of these / skip']]
  };
  choices.equipmentItems=[...choices.freeWeights,...choices.machines,...choices.cardioEquipment,['none','Not sure / no confirmed equipment']];
  const weekdays=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
  const durations=[15,20,30,45,60];
  const topics=['About you','Fitness goals','Your starting point','Training experience','Training schedule','Equipment','Daily activity','Food preferences','Practical needs','Review & confirmation'];
  const initial=()=>({version,age:'',limitations:'',goals:[],priority:'',height:'',weight:'',impact:'',floor:'',experience:'',familiar:[],days:'',weekdays:[],minutes:'',dayMinutes:{},equipment:'',supports:[],equipmentItems:[],dumbbellCount:'',dumbbellType:'',dumbbellWeights:'',movement:'',effort:'',existing:'',activityTypes:[],frequency:'',activityDays:[],activityMinutes:'',foods:[],allergyStatus:'',exclusions:[],otherExclusion:'',staple:'',mealSource:'',facilities:[],prep:'',budget:'',obstacle:'',confirmed:false});
  const has=(field,value)=>choices[field]?.some(([id])=>id===value)===true;
  const label=(field,id)=>choices[field]?.find(([key])=>key===id)?.[1]||String(id??'');
  const labels=(field,values)=>values.map(v=>label(field,v)).join(', ');
  const availableEquipment=p=>p.equipment==='bodyweight'?[]:p.equipment==='dumbbells'?['dumbbells']:p.equipmentItems.filter(x=>x!=='none');
  const cooks=p=>['self','mixed'].includes(p.mealSource);
  const otherDays=p=>p.existing==='yes';
  const canDumbbell=p=>availableEquipment(p).includes('dumbbells');
  const exclusives={supports:'none',equipmentItems:'none',foods:'plant',exclusions:'none',facilities:'none'};
  function normalize(raw){
    const errors=[],p=initial();
    const a=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{};
    const fail=(step,field,message)=>errors.push({step,field,message});
    const choose=(step,field,optional=false,allowed=choices[field])=>{
      const v=a[field];
      if(optional&&(v==null||v==='')){p[field]='';return;}
      if(!allowed?.some(([k])=>k===v))fail(step,field,'Choose an option for '+field.replace(/([A-Z])/g,' $1').toLowerCase()+'.');
      else p[field]=v;
    };
    const list=(step,field,allowed,min=0,exclusive=exclusives[field])=>{
      const v=a[field];
      if(!Array.isArray(v)||v.length>allowed.length||v.some(x=>typeof x!=='string'||!allowed.includes(x))||new Set(v).size!==v.length||v.length<min||(exclusive&&v.includes(exclusive)&&v.length>1)){
        fail(step,field,'Check the selections for '+field.replace(/([A-Z])/g,' $1').toLowerCase()+'.');return;
      }
      p[field]=allowed.filter(x=>v.includes(x));
    };
    const number=(step,field,min,max,optional=false,integer=false,allowed=null)=>{
      const r=a[field];
      if(r==null||r===''){if(optional){p[field]=null;return;}fail(step,field,'Enter '+field+'.');return;}
      const n=typeof r==='number'?r:typeof r==='string'&&/^\d+(?:\.\d+)?$/.test(r.trim())?Number(r):NaN;
      if(!Number.isFinite(n)||n<min||n>max||(integer&&!Number.isInteger(n))||(allowed&&!allowed.includes(n)))fail(step,field,'Check '+field+' (allowed '+min+'–'+max+').');
      else p[field]=n;
    };
    const text=(step,field,max=120)=>{
      const value=a[field]??'';
      if(typeof value!=='string'||value.length>max||/[\u0000-\u001f\u007f]/.test(value))fail(step,field,'Use a short plain-text answer.');
      else p[field]=value.trim();
    };
    if(a.version!==version)fail(1,'version','This questionnaire version is not supported.');
    number(1,'age',12,110,false,true);choose(1,'limitations');
    list(2,'goals',choices.goals.map(x=>x[0]),1);
    if(p.goals.length===1)p.priority=p.goals[0];
    else if(p.goals.length>1){
      if(a.priority==='equal'||p.goals.includes(a.priority))p.priority=a.priority;
      else fail(2,'priority','Choose your highest priority or equal priority.');
    }
    number(3,'height',50,300,true);number(3,'weight',10,500,true);
    choose(3,'impact');choose(3,'floor');
    choose(4,'experience');
    if(p.experience!=='new')list(4,'familiar',p.goals,0);
    number(5,'days',1,7,false,true);number(5,'minutes',15,60,false,true,durations);
    list(5,'weekdays',weekdays,0);
    if(p.weekdays.length&&p.weekdays.length!==p.days)fail(5,'weekdays','Select the same number of preferred days as your availability, or leave all unchecked for a flexible schedule.');
    const times=a.dayMinutes??{};
    if(!times||typeof times!=='object'||Array.isArray(times)||Object.keys(times).length>7)fail(5,'dayMinutes','Check your individual session times.');
    else for(const day of Object.keys(times)){
      if(!p.weekdays.includes(day)||!durations.includes(Number(times[day])))fail(5,'dayMinutes','Only customise confirmed weekdays using the available time options.');
      else p.dayMinutes[day]=Number(times[day]);
    }
    choose(6,'equipment');list(6,'supports',choices.supports.map(x=>x[0]),0);
    if(['home','gym'].includes(p.equipment))list(6,'equipmentItems',choices.equipmentItems.map(x=>x[0]),1);
    if(canDumbbell(p)){
      choose(6,'dumbbellCount');choose(6,'dumbbellType');text(6,'dumbbellWeights');
      if(p.dumbbellWeights&&!/^[0-9xX kgKG.,;:+–—\-/]+$/.test(p.dumbbellWeights))fail(6,'dumbbellWeights','Use weights in kg, or leave blank if unsure.');
    }
    choose(7,'movement');choose(7,'effort');choose(7,'existing');
    if(otherDays(p)){
      list(7,'activityTypes',choices.activityTypes.map(x=>x[0]),1);
      choose(7,'frequency');list(7,'activityDays',weekdays,0);
      if(p.activityDays.length&&!(p.frequency==='1-2'?p.activityDays.length<=2:p.frequency==='3-4'?p.activityDays.length>=3&&p.activityDays.length<=4:p.activityDays.length>=5))fail(7,'activityDays','Check that the listed days match your activity frequency.');
      number(7,'activityMinutes',5,600,true,true);
    }else p.activityMinutes=null;
    list(8,'foods',choices.foods.map(x=>x[0]),1);choose(8,'allergyStatus');
    list(8,'exclusions',choices.exclusions.map(x=>x[0]),1);
    if(p.exclusions.includes('other')){text(8,'otherExclusion',160);if(!p.otherExclusion)fail(8,'otherExclusion','Name the ingredients you want to exclude.');}
    choose(8,'staple',true);if(!p.staple)p.staple='none';
    choose(9,'mealSource');
    if(cooks(p)){list(9,'facilities',choices.facilities.map(x=>x[0]),1);if(!p.facilities.includes('none'))choose(9,'prep');else p.prep='flexible';}
    else p.prep='flexible';
    number(9,'budget',1,100000,true);choose(9,'obstacle',true);if(!p.obstacle)p.obstacle='none';
    p.confirmed=a.confirmed===true;
    return {profile:p,errors};
  }
  function applyChange(a,key,value){
    a[key]=value;a.confirmed=false;
    if(key==='goals'){
      a.familiar=a.familiar.filter(x=>a.goals.includes(x));
      if(a.goals.length===1)a.priority=a.goals[0];
      else if(a.priority!=='equal'&&!a.goals.includes(a.priority))a.priority='';
    }
    if(key==='experience'&&value==='new')a.familiar=[];
    if(key==='days'&&a.weekdays.length!==Number(value)){a.weekdays=[];a.dayMinutes={};}
    if(key==='weekdays')a.dayMinutes=Object.fromEntries(Object.entries(a.dayMinutes).filter(([d])=>a.weekdays.includes(d)));
    if(key==='equipment'){a.equipmentItems=[];a.supports=[];a.dumbbellCount='';a.dumbbellType='';a.dumbbellWeights='';}
    if(key==='equipmentItems'&&!canDumbbell(a)){a.dumbbellCount='';a.dumbbellType='';a.dumbbellWeights='';}
    if(key==='existing'&&value==='no'){a.activityTypes=[];a.frequency='';a.activityDays=[];a.activityMinutes='';}
    if(key==='frequency'){a.activityDays=[];}
    if(key==='exclusions'&&!value.includes('other'))a.otherExclusion='';
    if(key==='mealSource'&&!cooks(a)){a.facilities=[];a.prep='';}
    return a;
  }
  function toggle(values,key,value,checked){
    const exclusive=exclusives[key];if(!checked)return values.filter(x=>x!==value);
    if(value===exclusive)return [value];return [...new Set([...values.filter(x=>x!==exclusive),value])];
  }
  function review(p){
    const val=(field)=>label(field,p[field])||'Not provided';
    const ls=(field,v)=>v.length?labels(field,v):'None specified';
    return [
      [['Age',p.age+' years'],['Suitability',val('limitations')]],
      [['Selected goals',ls('goals',p.goals)],['Priority',p.priority==='equal'?'Equal priority':label('goals',p.priority)]],
      [['Height',p.height!=null&&p.height!==''?p.height+' cm':'Not provided'],['Weight',p.weight!=null&&p.weight!==''?p.weight+' kg':'Not provided'],['Impact',val('impact')],['Floor movements',val('floor')]],
      [['Experience',val('experience')],['Familiar areas',ls('goals',p.familiar)]],
      [['Availability',p.days+' days / week'],['Preferred days',p.weekdays.join(', ')||'Flexible'],['Total session duration',p.minutes+' min'],['Individual times',Object.entries(p.dayMinutes).map(([d,m])=>d+' '+m+' min').join(', ')||'Standard duration']],
      [['Training setup',val('equipment')],['Confirmed equipment',ls('equipmentItems',availableEquipment(p))],['Support surfaces',ls('supports',p.supports)],...(canDumbbell(p)?[['Dumbbells',val('dumbbellCount')+' · '+val('dumbbellType')],['Available weights',p.dumbbellWeights||'Not provided']]:[])],
      [['Daily movement',val('movement')],['Physical effort',val('effort')],['Existing activities',val('existing')],...(otherDays(p)?[['Types',ls('activityTypes',p.activityTypes)],['Frequency',val('frequency')],['Scheduled days',p.activityDays.join(', ')||'Unspecified'],['Usual duration',p.activityMinutes?p.activityMinutes+' min':'Unspecified']]:[])],
      [['Permitted animal foods',ls('foods',p.foods)],['Food health concerns',val('allergyStatus')],['Personal exclusions',ls('exclusions',p.exclusions)],...(p.otherExclusion?[['Other exclusions',p.otherExclusion]]:[]),['Staple preference',val('staple')]],
      [['Meal source',val('mealSource')],...(cooks(p)?[['Facilities',ls('facilities',p.facilities)],['Meal preparation',p.facilities.includes('none')?'No cooking facilities':val('prep')]]:[]),['Daily food budget',p.budget?'₹'+p.budget:'Not provided'],['Main challenge',val('obstacle')]]
    ];
  }
  return Object.freeze({version,choices,weekdays,durations,topics,initial,normalize,applyChange,toggle,label,labels,availableEquipment,canDumbbell,cooks,review});
});
