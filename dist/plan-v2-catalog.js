'use strict';
/* Editorial candidate content. Not clinically assessed or approved for sale.
 * Every exercise and meal has machine-readable requirements.
 */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.LeanV2Catalog=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const e=(id,name,goal,region,requires,position,impact,level,how)=>({id,name,goal,region,requires,position,impact,level,how});
  const exercises=[
    e('squat','Comfortable bodyweight squat','strength','lower',[],'standing','low',0,'Bend at the hips and knees in a comfortable range; stand smoothly.'),
    e('hinge','Unloaded hip hinge','strength','lower',[],'standing','low',0,'Keep knees soft and move hips back; stand tall without forcing the range.'),
    e('calf','Standing calf raise','strength','lower',[],'standing','low',0,'Raise heels a little and lower slowly; choose a stable stance.'),
    e('wallPress','Wall push-up','strength','upper',['wall'],'standing','low',0,'Place hands on the confirmed wall; bend and straighten elbows with control.'),
    e('chairSquat','Chair sit-to-stand','strength','lower',['chair'],'standing','low',0,'Use a stable chair; rise and sit with control.'),
    e('scapular','Standing shoulder-blade squeeze','strength','upper',[],'standing','low',0,'Gently draw shoulder blades back and release; do not force your shoulders.'),
    e('press','Knee or full push-up','strength','upper',[],'floor','low',1,'Choose the familiar variation; keep the movement controlled.'),
    e('bridge','Glute bridge','strength','lower',[],'floor','low',0,'Lie with knees bent; raise hips gently, then lower.'),
    e('prone','Prone arm reach','strength','upper',[],'floor','low',0,'Lie comfortably face down; reach arms forward and return gently.'),
    e('goblet','Single-dumbbell squat','strength','lower',['dumbbells'],'standing','low',1,'Hold one manageable dumbbell securely; move through a comfortable squat.'),
    e('dbCurl','Single-dumbbell curl','strength','upper',['dumbbells'],'standing','low',0,'Keep elbow near your side and curl without swinging; alternate sides.'),
    e('dbRow','Single-arm dumbbell row with bench support','strength','upper',['dumbbells','bench'],'standing','low',1,'Use the confirmed stable bench; keep torso steady and draw elbow back. Switch sides.'),
    e('dbFloor','Single-dumbbell floor press','strength','upper',['dumbbells'],'floor','low',1,'Use a familiar one-arm floor-press setup; keep torso stable and alternate sides.'),
    e('dbHinge','Single-dumbbell hip hinge','strength','lower',['dumbbells'],'standing','low',1,'Use only if familiar with the hinge; move hips back with control and return.'),
    e('bandCurl','Resistance-band curl','strength','upper',['bands'],'standing','low',0,'Use a suitable intact band under the feet; curl gently without letting it snap back.'),
    e('bandPull','Band pull-apart','strength','upper',['bands'],'standing','low',1,'Hold the band in both hands at a comfortable height; pull apart gently.'),
    e('kbSquat','Kettlebell goblet squat','strength','lower',['kettlebell'],'standing','low',1,'Hold one manageable kettlebell securely near your chest; squat with control.'),
    e('kbCarry','Kettlebell suitcase hold','core','trunk',['kettlebell'],'standing','low',0,'Stand upright and hold a manageable weight at one side; switch sides.'),
    e('chest','Chest press machine','strength','upper',['chestPress'],'standing','low',1,'Ask staff to confirm the seat and handles; press smoothly and return with control.'),
    e('pulldown','Lat pulldown machine','strength','upper',['latPulldown'],'standing','low',1,'Ask staff to set the machine and grip; draw the handle down with control.'),
    e('row','Seated row machine','strength','upper',['seatedRow'],'standing','low',1,'Use a confirmed comfortable setup; draw the handles back without jerking.'),
    e('leg','Leg press machine','strength','lower',['legPress'],'standing','low',1,'Ask staff to check seat and range; move smoothly without locking knees.'),
    e('extension','Leg extension machine','strength','lower',['legExtension'],'standing','low',1,'Have staff verify the seat and pad; extend in a comfortable range.'),
    e('legCurl','Leg curl machine','strength','lower',['legCurl'],'standing','low',1,'Ask staff to confirm the pad and range; use controlled movement.'),
    e('march','Comfortable marching in place','cardio','cardio',[],'standing','low',0,'March at a comfortable pace in a clear space. You should be able to speak.'),
    e('step','Gentle side steps','cardio','cardio',[],'standing','low',0,'Step to each side with control; keep the pace comfortable.'),
    e('walk','Comfortable walking','cardio','cardio',[],'standing','low',0,'Walk in a clear safe space at a conversational pace.'),
    e('tread','Treadmill walking','cardio','cardio',['treadmill'],'standing','low',0,'Use a familiar machine setup and an easy walking pace; follow the safety controls.'),
    e('cycle','Stationary cycling','cardio','cardio',['bike'],'standing','low',0,'Ask staff to adjust saddle if needed; pedal at a comfortable effort.'),
    e('elliptical','Elliptical practice','cardio','cardio',['elliptical'],'standing','low',1,'Use only if familiar with the equipment; keep a comfortable rhythm.'),
    e('rowing','Rowing-machine practice','cardio','cardio',['rower'],'standing','low',1,'Use familiar technique at an easy pace; ask staff to check setup.'),
    e('stair','Stair machine at easy pace','cardio','cardio',['stairs'],'standing','low',1,'Use only if familiar with the machine and can step comfortably; keep effort easy.'),
    e('rope','Easy jump-rope practice','cardio','cardio',['rope'],'standing','impact',2,'Use only if already confident with the movement, in a clear space; short easy practice.'),
    e('brace','Standing trunk brace and relaxed breathing','core','trunk',[],'standing','low',0,'Stand tall, lightly brace your trunk and breathe normally; relax between efforts.'),
    e('knee','Slow standing alternating knee lift','core','trunk',[],'standing','low',0,'Lift one knee a comfortable amount while keeping torso steady; alternate sides.'),
    e('side','Standing side reach','core','trunk',[],'standing','low',0,'Reach one arm gently to the side without forcing the movement; switch sides.'),
    e('deadbug','Dead bug practice','core','trunk',[],'floor','low',0,'Lie on your back, move opposite arm and leg gently, and return with control.'),
    e('bird','Bird dog practice','core','trunk',[],'floor','low',0,'From hands and knees, reach a comfortable arm or leg; keep your trunk steady.'),
    e('wallPlank','Wall plank','core','trunk',['wall'],'standing','low',0,'Lean into the wall with feet stable and breathe normally.'),
    e('suitcase','Single-dumbbell suitcase hold','core','trunk',['dumbbells'],'standing','low',0,'Hold one manageable dumbbell at your side; avoid leaning and switch sides.'),
    e('shoulder','Gentle shoulder circles','mobility','upper',[],'standing','low',0,'Make easy shoulder circles within a comfortable range; reverse direction.'),
    e('ankle','Ankle movement and heel-toe rocking','mobility','lower',[],'standing','low',0,'Use a steady stance; gently rock from heels to toes without forcing balance.'),
    e('hip','Controlled standing hip movement','mobility','lower',[],'standing','low',0,'Make small comfortable hip movements; keep your feet steady.'),
    e('reach','Gentle arm reach','mobility','upper',[],'standing','low',0,'Reach arms forward and up only as far as comfortable; return slowly.'),
    e('cat','Gentle hands-and-knees spine movement','mobility','trunk',[],'floor','low',0,'Move the spine gently between comfortable positions, breathing normally.'),
    e('rotate','Gentle standing trunk turn','mobility','trunk',[],'standing','low',0,'Turn a little side to side with control; do not force the range.')
  ];
  // Ingredient identifiers are the source of truth for strict non-medical filters.
  // Tags cover ingredient groups; display labels are never used as a safety filter.
  const i=(name,tags=[],animal=null)=>({name,tags,animal});
  const ingredients={
    rice:i('rice'),wheat:i('whole-wheat roti',['wheat']),millet:i('millet'),oats:i('oats'),poha:i('flattened rice',['rice']),idli:i('rice-and-urad idli',['rice','urad']),dosa:i('rice-and-urad dosa',['rice','urad']),urad:i('urad dal'),
    lentil:i('dal/lentils'),chickpea:i('chickpeas'),rajma:i('kidney beans'),moong:i('moong dal'),roastedChana:i('roasted chana'),peanut:i('peanuts',['peanut']),almond:i('almonds',['treeNut']),tofu:i('tofu',['soy']),soy:i('soy chunks',['soy']),
    milk:i('milk',[],'dairy'),curd:i('curd',[],'dairy'),paneer:i('paneer',[],'dairy'),egg:i('egg',[],'eggs'),chicken:i('chicken',[],'chicken'),fish:i('fish',[],'fish'),prawn:i('prawns',[],'seafood'),goat:i('goat/mutton',[],'goat'),pork:i('pork',[],'pork'),
    spinach:i('spinach'),cucumber:i('cucumber'),tomato:i('tomato'),cabbage:i('cabbage'),capsicum:i('capsicum'),beans:i('green beans'),gourd:i('bottle gourd'),pumpkin:i('pumpkin'),okra:i('okra'),potato:i('potato',['root']),carrot:i('carrot',['root']),beet:i('beetroot',['root']),onion:i('onion',['onion','root']),garlic:i('garlic',['garlic','root']),mushroom:i('mushrooms',['mushroom']),
    banana:i('banana'),apple:i('apple'),guava:i('guava'),orange:i('orange'),papaya:i('papaya'),lemon:i('lemon'),cumin:i('cumin'),turmeric:i('turmeric'),salt:i('salt'),oil:i('cooking oil'),water:i('water')
  };
  const meal=(id,name,slot,items,facilities,minutes,cost,staple,method)=>({id,name,slot,ingredients:items,facilities,minutes,cost,staple,method});
  const meals=[
    meal('oatsBanana','Banana oats','breakfast',['oats','banana','water'],['stove','utensils'],10,1,'variety','Cook the oats in water until ready; add banana.'),
    meal('microwaveOats','Microwave banana oats','breakfast',['oats','banana','water'],['microwave','utensils'],10,1,'variety','Cook according to the oats package in a microwave-safe bowl; add banana.'),
    meal('kettleOats','Instant oats with banana','breakfast',['oats','banana','water'],['kettle','utensils'],10,1,'variety','Use instant oats whose directions permit hot-water preparation; heat water only in the kettle, then prepare in a heat-safe bowl.'),
    meal('milkOats','Milk oats with apple','breakfast',['oats','milk','apple'],['stove','utensils'],10,2,'variety','Cook oats with milk; add sliced apple.'),
    meal('poha','Vegetable poha','breakfast',['poha','capsicum','beans','oil','cumin','salt'],['stove','utensils'],20,1,'rice','Prepare flattened rice and cook with the listed vegetables.'),
    meal('idli','Idli with dal and tomato','breakfast',['idli','lentil','tomato','water','salt'],[],0,1,'rice','Choose freshly prepared idli and dal with these ingredients.'),
    meal('dosa','Dosa with moong and spinach','breakfast',['dosa','moong','spinach','oil','water','salt'],[],0,1,'rice','Choose freshly prepared dosa with a suitable cooked accompaniment.'),
    meal('eggRoti','Egg and roti breakfast','breakfast',['egg','wheat','tomato'],[],0,2,'roti','Choose fully cooked egg and freshly prepared roti; use tomato as an accompaniment.'),
    meal('chanaRoti','Roti with cooked chana','breakfast',['wheat','chickpea','cucumber'],[],0,1,'roti','Choose ready-cooked chana and roti with cucumber.'),
    meal('curdFruit','Curd, fruit and roasted chana','breakfast',['curd','banana','roastedChana'],[],0,1,'variety','Use fresh curd, a banana and ready-to-eat roasted chana.'),
    meal('fruitChana','Fruit, roasted chana and roti','breakfast',['banana','roastedChana','wheat'],[],0,1,'roti','Choose freshly prepared roti and ready-to-eat chana and fruit.'),
    meal('milletBreakfast','Millet preparation with cooked dal','breakfast',['millet','moong','pumpkin'],[],0,1,'variety','Choose a freshly prepared millet dish with cooked dal and pumpkin.'),
    meal('fruitOats','Oats with fruit and peanuts','breakfast',['oats','apple','peanut','water'],['stove','utensils'],10,1,'variety','Cook oats and serve with apple and peanuts.'),
    meal('tofuRoti','Tofu and roti breakfast','breakfast',['tofu','wheat','capsicum'],[],0,2,'roti','Choose freshly prepared tofu and roti with capsicum.'),
    meal('snackChana','Guava and roasted chana','snack',['guava','roastedChana'],[],0,1,'variety','Choose ready-to-eat roasted chana and washed guava.'),
    meal('snackFruit','Banana and orange','snack',['banana','orange'],[],0,1,'variety','Choose fresh fruit.'),
    meal('snackApple','Apple and roasted chana','snack',['apple','roastedChana'],[],0,1,'variety','Choose washed apple and ready-to-eat chana.'),
    meal('snackCurd','Fresh curd and papaya','snack',['curd','papaya'],[],0,1,'variety','Choose fresh curd and papaya.'),
    meal('snackNuts','Orange and almonds','snack',['orange','almond'],[],0,3,'variety','Choose fruit and almonds.'),
    meal('snackPeanut','Guava and peanuts','snack',['guava','peanut'],[],0,1,'variety','Choose ready-to-eat peanuts and washed fruit.'),
    meal('snackEgg','Fully cooked egg and fruit','snack',['egg','apple'],[],0,2,'variety','Choose a freshly cooked egg and washed apple.'),
    meal('snackMilk','Milk and banana','snack',['milk','banana'],[],0,2,'variety','Choose appropriately stored milk and fresh banana.')
  ];
  // Compose a finite catalog of ingredient-complete meal combinations. Ready-cooked
  // entries are suggestions to obtain them, not claims that preparation takes zero minutes.
  const proteins=[
    ['lentil','dal/lentils',1],['moong','moong dal',1],['chickpea','chana',1],['rajma','rajma',1],['tofu','tofu',2],['soy','soy chunks',1],
    ['paneer','paneer',2],['egg','fully cooked egg',2],['chicken','fully cooked chicken',2],['fish','fully cooked fish',3],['prawn','fully cooked prawns',3],
    ['goat','fully cooked mutton/goat',3],['pork','fully cooked pork',3]
  ];
  const staples=[['rice','Rice','rice'],['wheat','Roti','roti'],['millet','Millet','variety']];
  const vegetables=[['spinach','spinach'],['beans','green beans'],['gourd','bottle gourd'],['pumpkin','pumpkin'],['cabbage','cabbage'],['okra','okra'],['capsicum','capsicum'],['carrot','carrot'],['mushroom','mushrooms'],['potato','potato']];
  for(const [pid,pname,cost] of proteins)for(const [sid,sname,staple] of staples)for(const [vid,vname] of vegetables){
    const title=sname+' with '+pname+' and '+vname,parts=[sid,pid,vid,'oil','cumin','turmeric','salt','water',...(['beans','capsicum'].includes(vid)?['onion']:['okra','mushroom'].includes(vid)?['garlic']:[])];
    meals.push(meal([sid,pid,vid,'ready'].join('-'),title,'main',parts,[],0,cost,staple,
      'Choose freshly prepared or safely stored '+sname.toLowerCase()+', '+pname+' and '+vname+'. Confirm the actual ingredients; do not assume the canteen or packaged version uses this list.'));
    // Home-cooking versions use precooked staple and protein for an honest quick time.
    meals.push(meal([sid,pid,vid,'assemble'].join('-'),title,'main',parts,['utensils'],10,cost,staple,
      'Assemble ready-to-eat, fully cooked and safely stored '+sname.toLowerCase()+', '+pname+' and '+vname+'. The cooking time of these ingredients is not included; obtain them ready or prepare in advance only if you have suitable facilities.'));
    if(['lentil','moong','tofu','paneer','egg','soy'].includes(pid)&&sid!=='wheat'){
      meals.push(meal([sid,pid,vid,'cook'].join('-'),title,'main',parts,['stove','utensils'],40,cost,staple,
        'Cook the staple, '+pname+' and vegetables thoroughly as appropriate; season using the listed ingredients. Cooking times vary; choose a prepared alternative if needed.'));
    }
  }
  return Object.freeze({exercises,ingredients,meals});
});
