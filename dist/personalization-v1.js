/*
 * Lean is Law - personalisation engine experiment v1
 *
 * Shared by the questionnaire, checkout and review explorer.
 *
 * Curated fitness and food EXAMPLES, not individual medical or dietetic advice.
 * Only uncomplicated profiles aged 18-64 are eligible for an automatic draft.
 * Needs expert content review before any commercial launch.
 */
(function (root, factory) {
  'use strict';
  const legacy = typeof module === 'object' && module.exports
    ? require('./plan-engine.js') : root.LeanPlanEngine;
  const api = factory(legacy);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LeanPlanPersonalizer = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (legacy) {
  'use strict';
  if (!legacy || typeof legacy.build !== 'function') throw new Error('Load plan-engine.js first.');
  const version = '1.1.0-review';

  // Each move carries its own coaching cue and fallback. Keep them together when substituting.
  const moves = {
    chair: ['Chair sit-to-stand','Use a sturdy chair against a wall. Stand slowly with feet planted and sit back gently.','Use the armrests or a higher stable chair.'],
    bridge: ['Glute bridge','Lie on your back with knees bent and feet flat. Lift your hips a little without arching your back.','Keep hips down and gently squeeze your glutes.'],
    wall: ['Wall push-up','Place hands on a sturdy wall at chest height. Bend your elbows slowly, then press away.','Stand closer to the wall.'],
    wallSlide: ['Wall shoulder-blade slide','Face the wall with forearms resting on it. Slide them up a little, then down without shrugging.','Use a smaller range or squeeze shoulder blades seated.'],
    blades: ['Seated shoulder-blade squeeze','Sit tall with relaxed shoulders. Draw your shoulder blades gently together, then release.','Reduce the movement and keep arms relaxed.'],
    slide: ['Heel slide','Lie on your back, knees bent. Slide one heel away and back without shifting your hips. Alternate sides.','Shorten the slide.'],
    tap: ['Supported step-back tap','Hold a stable support. Tap one foot behind you and return. Alternate sides without dipping into a lunge.','Move the foot a shorter distance.'],
    squat: ['Bodyweight squat','Keep feet planted. Bend at hips and knees together and stand back up with control.','Sit down to a stable chair.'],
    hinge: ['Bodyweight hip hinge','Keep knees soft. Move your hips back with a steady spine, then stand tall.','Use a small range and practise with a coach.'],
    incline: ['Incline push-up','Use a fixed, sturdy surface. Keep your body in line as you lower your chest and press away.','Use a wall.'],
    prone: ['Prone shoulder-blade raise','Lie face down with forehead supported. Draw shoulder blades together, raising arms slightly without arching.','Use a seated shoulder-blade squeeze.'],
    bird: ['Bird-dog','On hands and knees, reach the opposite arm and leg away slowly. Keep hips level and alternate.','Move one limb at a time.'],
    supported: ['Supported split squat','Hold a fixed support. Use a staggered stance and bend both knees slightly. Repeat on the other side.','Use a step-back tap with support.'],
    march: ['March in place','Stand tall and lift alternate feet slowly. Keep a steady pace and stop if unsteady.','Hold a fixed support or march seated.'],
    split: ['Bodyweight split squat','Set a staggered stance. Bend both knees in a controlled range and rise. Switch sides.','Hold a support and shorten the range.'],
    oneBridge: ['Single-leg bridge','Lie on your back with one foot planted. Keep hips level during a small lift. Switch sides.','Keep both feet on the ground.'],
    push: ['Floor push-up','Keep your trunk steady, bend your elbows with control and press up without letting hips sag.','Use a fixed incline.'],
    reverse: ['Reverse lunge','Step back into a comfortable lunge and press through the front foot to stand. Alternate sides.','Use a supported split squat.'],
    plank: ['Side plank','Support yourself on a forearm with elbow under shoulder. Lift hips in line, breathe and change sides.','Bend knees and support your lower body on them.'],
    slowMarch: ['Slow marching balance','Lift one knee at a time with a steady torso. Pause only while balanced and keep support nearby.','Hold a sturdy support and keep feet low.'],
    lowRow: ['Seated row machine with guidance','Ask gym staff to set up the machine and demonstrate first. Use easy resistance and return slowly.','Use a seated shoulder-blade squeeze if unsure.'],
    goblet: ['Light goblet squat','Hold one light dumbbell at your chest. Bend hips and knees together with feet planted.','Practise without the weight.'],
    weightedBridge: ['Glute bridge with a light dumbbell','Lie on your back with knees bent. Secure a light padded weight across your hips. Lift smoothly.','Leave the weight out.'],
    row: ['Supported dumbbell row','Brace one hand on a stable bench. Draw the weight towards your hip without rotating. Switch sides.','Use less resistance and a smaller range.'],
    suitcase: ['Suitcase hold','Stand upright with a light weight at one side. Breathe normally without leaning. Switch hands.','Use a lighter weight.'],
    carry: ['Farmer carry','Use manageable weights on both sides. Walk slowly on a clear path and set weights down before grip tires.','Practise a short march without weights.'],
    dbSquat: ['Dumbbell squat','Hold familiar weights at your sides. Squat with feet stable and rise without swinging the weights.','Use a bodyweight squat.'],
    rdl: ['Dumbbell Romanian deadlift','Only if coached. Keep weights close, knees soft and spine steady. Stop before losing control.','Use an unloaded glute bridge if unfamiliar.'],
    singlePress: ['Alternating dumbbell floor press','Use a familiar floor setup. Press one weight at a time and keep the torso from rolling.','Use an incline push-up.'],
    dbLunge: ['Dumbbell reverse lunge','Step back with weights steady at your sides. Return without pushing off forcefully. Alternate sides.','Use a supported split squat without weights.'],
    suitcaseWalk: ['Suitcase carry','Walk with one manageable weight at your side. Stay upright, breathe steadily and switch hands.','Practise a light stationary hold.'],
    press: ['Leg press machine','Ask staff to check the seat. Keep hips supported, feet planted and knees soft at the top.','Use a chair sit-to-stand.'],
    chest: ['Chest press machine','Ask staff to set handles at chest height. Keep your back supported and control the return.','Use a wall push-up.'],
    cable: ['Seated cable row','Sit tall and draw the handle towards your ribs without rocking. Return slowly.','Use a supported row machine with guidance.'],
    deadbug: ['Dead bug','Lie on your back. Extend opposite arm and leg slowly, keeping the trunk steady. Alternate sides.','Slide one heel at a time.'],
    step: ['Supported low step-up','Use a secure low step and rail. Place your whole foot on the step and lower slowly. Switch sides.','Practise supported toe taps.'],
    barSquat: ['Barbell squat (coached only)','Use only with coaching and correctly set rack safeties. Keep feet planted and stop before form changes.','Use a bodyweight squat if setup or form is uncertain.'],
    bench: ['Bench press (coached only)','Use only with coaching, a spotter and safety supports. Lower under control without bouncing.','Use an incline push-up instead if unsure.'],
    anti: ['Cable anti-rotation press','Use a familiar cable setup. Stand side-on and press the handle away without rotating. Switch sides.','Use a light load or a dead bug.']
  };
  // Columns are beginner, intermediate and advanced. Beginners never receive a carry session.
  const exerciseLibrary = {
    bodyweight: {
      squat:['chair','squat','split'], hinge:['bridge','hinge','oneBridge'],
      push:['wall','incline','push'], pull:['wallSlide','prone','prone'],
      trunk:['slide','bird','plank'], lunge:['tap','supported','reverse'], carry:[null,'march','slowMarch']
    },
    dumbbells: {
      squat:['chair','goblet','dbSquat'], hinge:['bridge','weightedBridge','rdl'],
      push:['wall','incline','singlePress'], pull:['blades','row','row'],
      trunk:['slide','bird','suitcase'], lunge:['tap','supported','dbLunge'], carry:[null,'carry','suitcaseWalk']
    },
    gym: {
      squat:['chair','press','barSquat'], hinge:['bridge','hinge','rdl'],
      push:['wall','chest','bench'], pull:['lowRow','cable','cable'],
      trunk:['slide','deadbug','anti'], lunge:['tap','step','split'], carry:[null,'carry','carry']
    }
  };
  const levels={new:'Beginner',some:'Intermediate',regular:'Advanced'};
  const practice = {
    slide:'Slow alternating practice',bird:'Slow alternating practice',deadbug:'Slow alternating practice',
    plank:'Brief comfortable hold on each side',suitcase:'Brief comfortable hold on each side',
    march:'Short comfortable march',slowMarch:'Short comfortable march',
    carry:'Short controlled walk',suitcaseWalk:'Short controlled walk per side'
  };
  const trainingFoci = {
    muscle: 'Repeatable resistance-training practice',
    strength: 'Quality practice of major movement patterns',
    fitness: 'Strength movement practice and comfortable everyday activity',
    weight: 'A sustainable movement routine, not calorie punishment'
  };
  // Keep a whole day together. Each flexible row also offers an alternative dinner
  // for the higher budget. Never shift one meal independently of the others.
  const foodIdeas = {
    vegetarian:{
      value:[
        ['Vegetable poha with curd','Rajma, rice and cucumber','Moong dal, roti and spinach'],
        ['Besan chilla with tomato','Lemon rice with curd and carrots','Masoor dal and vegetable roti'],
        ['Oats with milk and banana','Chana, roti and salad','Vegetable moong dal khichdi'],
        ['Idli with sambar','Cabbage roti rolls and curd','Rajma rice with carrots'],
        ['Dalia with milk and apple','Toor dal, rice and greens','Chole, roti and tomato salad'],
        ['Peanut upma with vegetables','Moong dal, roti and okra','Vegetable rice with cucumber raita'],
        ['Curd and fruit with oats','Rajma and vegetable roti','Chickpea pulao with salad']
      ],
      flexible:[
        ['Paneer and vegetable sandwich','Rajma rice with salad','Moong dal and spinach roti','Tofu and peppers with millet'],
        ['Oats with curd and berries','Chickpea salad with millet','Tofu vegetable stir-fry and rice','Masoor dal and pumpkin roti'],
        ['Paneer bhurji with roti','Lemon rice with chickpeas and greens','Masoor dal with vegetable millet','Tofu and broccoli noodles'],
        ['Vegetable dosa with sambar','Tofu and cucumber roti wrap','Rajma rice and cabbage','Chickpea quinoa salad'],
        ['Peanut poha with peas','Dal, rice and carrot salad','Paneer tikka with vegetables and roti','Rajma and millet bowl'],
        ['Besan chilla with mint chutney','Tofu and vegetable rice bowl','Roti with curd and pumpkin','Paneer and spinach with millet'],
        ['Fruit and milk with oats','Moong dal, roti and okra','Chana rice with salad','Chickpeas and mixed peppers with quinoa']
      ]
    },
    eggs:{
      value:[
        ['Boiled eggs, toast and fruit','Dal, rice and greens','Chana masala with roti'],
        ['Vegetable poha and curd','Egg curry with rice','Rajma and vegetable roti'],
        ['Besan chilla with tomato','Moong dal khichdi and greens','Egg bhurji and roti'],
        ['Vegetable omelette and toast','Rajma rice and cucumber','Roti with curd and cabbage'],
        ['Milk oats with banana','Chana and spinach roti','Egg curry with vegetable rice'],
        ['Peanut upma with vegetables','Egg and tomato roti roll','Dal, rice and okra'],
        ['Idli with sambar','Vegetable pulao with raita','Egg and cabbage stir-fry with roti']
      ],
      flexible:[
        ['Vegetable omelette with toast','Rajma rice and carrot salad','Tofu and spinach with roti','Paneer and peppers with millet'],
        ['Oats with milk and fruit','Egg rice bowl with vegetables','Chickpea and cucumber roti wrap','Tofu and broccoli noodles'],
        ['Besan chilla and mint chutney','Spinach and curd roti wrap','Egg curry and rice','Egg and vegetable quinoa bowl'],
        ['Egg bhurji with roti','Chana rice with tomato salad','Moong dal with vegetable millet','Paneer and zucchini with quinoa'],
        ['Curd, fruit and seeds','Dal, roti and greens','Tofu and vegetable rice','Rajma with millet and salad'],
        ['Egg and tomato sandwich','Tofu, rice and green beans','Rajma and spinach roti','Chickpeas and roasted vegetable quinoa'],
        ['Vegetable dosa with sambar','Egg salad roti roll','Paneer and vegetable rice bowl','Rajma and pumpkin millet bowl']
      ]
    },
    vegan:{
      value:[
        ['Peanut poha with vegetables','Dal, rice and greens','Chana with cabbage and roti'],
        ['Oats with banana and peanuts','Chole, roti and salad','Moong dal khichdi with carrots'],
        ['Besan chilla with tomato','Rajma rice with salad','Masoor dal and spinach roti'],
        ['Vegetable upma with peanuts','Moong dal, roti and okra','Rajma and vegetable rice'],
        ['Dalia with fruit and peanuts','Chana rice with cucumber','Toor dal, roti and cabbage'],
        ['Idli with sambar','Rajma, spinach and roti','Chickpea pulao with carrots'],
        ['Moong dal chilla and chutney','Soy chunks with vegetable rice','Chole and tomato roti']
      ],
      flexible:[
        ['Tofu scramble and toast','Chickpea quinoa bowl','Masoor dal and spinach roti','Rajma with vegetable millet'],
        ['Oats with peanuts and banana','Tofu and vegetable rice bowl','Chana masala with roti','Moong dal and pumpkin with millet'],
        ['Besan chilla and vegetables','Rajma rice with salad','Tofu and greens with roti','Tofu and pepper noodles'],
        ['Vegetable dosa with sambar','Peanut and cabbage roti roll','Chickpeas with lemon rice','Rajma quinoa salad'],
        ['Oats with fruit and pumpkin seeds','Dal, roti and okra','Rajma with carrot rice','Chickpeas with roasted squash and millet'],
        ['Peanut poha with peas','Chana and vegetable roti','Rajma with vegetable rice','Lentils, carrots and quinoa'],
        ['Moong dal chilla with mint','Rajma and cucumber rice bowl','Chickpeas and spinach with roti','Peanut and pumpkin millet bowl']
      ]
    },
    mixed:{
      value:[
        ['Eggs, toast and banana','Dal rice with cabbage','Chicken and vegetable roti'],
        ['Poha with peanuts and peas','Egg curry and rice','Rajma and spinach roti'],
        ['Oats with milk and fruit','Chicken with roti and cucumber','Moong dal khichdi with carrots'],
        ['Egg bhurji and roti','Chickpea rice and greens','Dal soup with vegetable toast'],
        ['Idli with sambar','Rajma and cabbage roti','Egg curry with vegetable rice'],
        ['Curd with fruit and oats','Egg and vegetable roti roll','Chana masala with rice'],
        ['Besan chilla with tomato','Dal, roti and spinach','Chicken rice with vegetables']
      ],
      flexible:[
        ['Egg and tomato sandwich','Chicken and vegetable rice bowl','Dal, roti and greens','Fish curry and millet'],
        ['Oats with milk and banana','Fish curry and rice','Chickpea and salad roti roll','Chicken with peppers and quinoa'],
        ['Vegetable omelette with toast','Rajma rice with salad','Chicken and spinach roti','Tofu vegetable noodles'],
        ['Paneer and vegetable roti wrap','Dal and vegetable rice','Fish with greens and millet','Chicken with roasted vegetables and quinoa'],
        ['Peanut poha with vegetables','Chicken roti roll with cabbage','Egg curry with rice','Tofu and spinach with quinoa'],
        ['Curd bowl with fruit and seeds','Chickpea and cucumber roti','Fish with lemon rice','Chicken and vegetable millet bowl'],
        ['Moong dal chilla with mint','Egg salad and rice','Tofu and spinach roti','Fish and vegetable quinoa bowl']
      ]
    }
  };

  const habitActions = {
    consistency: ['Choose fixed workout days and a backup day.', 'Keep workout clothes ready beforehand.', 'Mark each finished session on a calendar.'],
    time: ['Pick a short session slot you can repeat.', 'Have the equipment ready before starting.', 'Keep one shorter fallback session available.'],
    knowledge: ['Review technique demonstrations before each new movement.', 'Begin with light, controlled practice.', 'Record questions and ask a qualified professional when unsure.'],
    food: ['Choose two simple breakfast options.', 'Batch-prepare a safe staple when possible.', 'Make a short ingredient shopping list.']
  };
  const activityNotes = {
    sitting:'Include comfortable movement breaks around long seated periods when feasible.',
    mixed:'Your routine already mixes sitting and walking; allow for daily variation.',
    standing:'Allow recovery for time spent standing; keep the training schedule adjustable.',
    physical:'Physically demanding work may reduce the number of sessions and total sets; prioritise recovery.'
  };
  const safeDays = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
  const workoutDays = {
    1:['Monday'],
    2:['Monday','Thursday'],
    3:['Monday','Wednesday','Friday'],
    4:['Monday','Tuesday','Thursday','Saturday'],
    5:['Monday','Tuesday','Wednesday','Friday','Saturday'],
    6:['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']
  };
  // Space out strength examples when a profile selects more available days
  // than it can reasonably use for resistance workouts.
  const preferredStrengthSlots = {
    '3:2':[0,2], '4:2':[0,2], '4:3':[0,2,3],
    '5:2':[0,3], '5:3':[0,2,4], '5:4':[0,1,3,4],
    '6:2':[0,3], '6:3':[0,2,4], '6:4':[0,1,3,4],
    '6:5':[0,1,2,4,5]
  };
  function strengthPositions(available, count) {
    if (count === available) return Array.from({length:available},(_,i)=>i);
    if (count===1) return [0];
    return preferredStrengthSlots[available+':'+count] ||
      Array.from({length:count},(_,i)=>Math.round(i*(available-1)/(count-1)));
  }
  function structure(count, index, goal) {
    const full = [
      ['Full-body A',['squat','push','pull','hinge','trunk']],
      ['Full-body B',['hinge','pull','push','lunge','trunk']],
      ['Full-body C',['lunge','push','pull','squat','trunk']]
    ];
    const upper = [
      ['Upper A',['push','pull','trunk','carry']],
      ['Lower A',['squat','hinge','lunge','trunk']],
      ['Upper B',['pull','push','carry','trunk']],
      ['Lower B',['hinge','squat','lunge','trunk']]
    ];
    const five = [
      upper[0],upper[1],full[2],upper[2],upper[3]
    ];
    // Only experienced strength/muscle profiles with suitable equipment
    // are eligible for the six resistance-training example.
    const six = [
      ['Push A',['push','trunk','carry']],
      ['Pull A',['pull','carry','trunk']],
      ['Legs A',['squat','hinge','lunge','trunk']],
      ['Push B',['push','carry','trunk']],
      ['Pull B',['pull','trunk','carry']],
      ['Legs B',['hinge','squat','lunge','trunk']]
    ];
    if (count===6 && (goal==='muscle'||goal==='strength')) return six[index];
    if (count===5) return five[index];
    if (count===4) return upper[index];
    return full[index%full.length];
  }

  function build(raw) {
    const base = legacy.build(raw);
    const result = {
      rulesVersion:version,
      status:base.status,
      profile:base.profile,
      warnings:base.notices ? [...base.notices] : [],
      errors:base.errors ? [...base.errors] : [],
      workout:{status:'not-ready',schedule:[],guidance:''},
      food:{status:'not-ready',days:[],guidance:''},
      habit:null,
      diagnostics:{fieldsUsed:[],fieldsHeld:[]},
      legacy:base
    };
    if (base.status === 'invalid' || base.status === 'review') {
      result.workout.status='review';
      result.food.status='review';
      result.warnings.push('No automatic paid plan for this profile. A separate review process is required.');
      return result;
    }
    const a=base.profile;
    if (!a || !trainingFoci[a.goal] || !foodIdeas[a.diet]) {
      result.status='review';
      result.warnings.push('Unsupported profile: a suitable plan requires review.');
      return result;
    }
    if (base.training.status==='draft') {
      result.workout.status='example';
      result.workout.level=levels[a.experience];
      const level=a.experience==='new'?0:a.experience==='some'?1:2;
      const physical=a.activity==='physical';
      const focus=trainingFoci[a.goal];
      const maxEx=a.minutes<=20?3:a.minutes<=30?4:5;
      const sets=Math.max(1,(level===2?3:2)-(physical?1:0));
      const restSec=(a.goal==='strength'&&level===2)?120:75;
      const reps=a.goal==='strength'&&level===2?'6-8 controlled repetitions':a.goal==='muscle'?'8-12 controlled repetitions':'8-10 controlled repetitions';
      // The previous implementation mapped base.sessions, which was capped
      // at 2-4 days. Generate a complete schedule from the actual answer.
      const resistanceLimit = a.experience==='new'?3:a.experience==='some'?4:6;
      const goalLimit = (a.goal==='fitness'||a.goal==='weight')?4:6;
      const workLimit = a.activity==='physical'?(level===2?4:level===1?3:2):6;
      const shortBeginnerLimit = a.minutes===20 && level===0 ? 2 : 6;
      const homeLimit = a.equipment==='bodyweight'?4:6;
      const resistanceCount = Math.min(a.days,resistanceLimit,goalLimit,workLimit,shortBeginnerLimit,homeLimit);
      const activeSlots = new Set(strengthPositions(a.days,resistanceCount));
      const days = workoutDays[a.days];
      let resistanceIndex=0;
      result.workout.guidance =
        'Your '+a.days+' selected days are shown below: '+resistanceCount+
        ' resistance-training example'+(resistanceCount===1?'':'s')+
        ' and '+(a.days-resistanceCount)+' light-activity/recovery day'+(a.days-resistanceCount===1?'':'s')+
        '. Available time is an upper limit, not a requirement. New lifters and physically demanding work may need more recovery. Stop for pain and seek technique guidance. This schedule needs professional review before customer use.';
      result.workout.schedule = days.map((day,index) => {
        if (!activeSlots.has(index)) {
          const activityOption=(a.goal==='fitness'||a.goal==='weight') ?
            'Optional comfortable walk or other enjoyable light activity; full rest is also fine.' :
            'Optional gentle mobility or comfortable walking; full rest is also fine.';
          return {
            kind:'recovery',
            day,title:'Light activity / recovery',
            availableMinutes:a.minutes,
            focus:'Recovery matters; this is not another resistance workout.',
            warmUpMinutes:0,
            exercises:[],
            finish:'Avoid turning this into another intense workout.',
            activityOption
          };
        }
        const [title,patterns] = structure(resistanceCount,resistanceIndex++,a.goal);
        const selected=patterns.slice(0,maxEx);
        const exercises=selected.map((pattern,slot) => {
          const id=exerciseLibrary[a.equipment][pattern][level];
          const [name,technique,easier]=moves[id];
          const actualSets=(a.minutes<=20 || (physical && slot>1))?Math.min(sets,2):sets;
          const note=['blades','wallSlide','prone'].includes(id)?
            'Shoulder-blade practice does not replace a loaded row.':null;
          return {pattern,name,technique,easier,sets:actualSets,
            repetitions:practice[id]||reps,restSeconds:restSec,note};
        });
        return {
          kind:'resistance',
          day,title,
          availableMinutes:a.minutes,
          focus,
          warmUpMinutes:a.minutes===20?3:5,
          exercises,
          finish:'Finish gently and note how the session felt.',
          activityOption:null
        };
      });
      result.diagnostics.fieldsUsed.push('age','limitations','goal','experience','days','minutes','equipment','activity');
    } else {
      result.workout.status='review';
      result.warnings.push('Training requires review of the equipment described.');
    }
    if (base.food.status==='draft') {
      result.food.status='example';
      const value=a.budget!==null && a.budget<200;
      const moreFlexible=a.budget!==null && a.budget>=300;
      const budgetTier=value?'value':'flexible';
      const quick=a.prep==='10'||a.prep==='20';
      result.food.guidance='Illustrative meal ideas only. These are not portion prescriptions, allergy-clearance statements, calorie targets, or a guarantee of daily prices. '+(quick?'Short-prep choices may require safe batch cooking or prepared ingredients in advance. ':'')+(value?'Value-oriented staples selected, but local food costs must still be checked.':moreFlexible?'Higher-flexibility examples selected; higher budgets do not require eating more.':'');
      const week=foodIdeas[a.diet][budgetTier];
      const firstRow={'10':0,'20':2,'40':3,flexible:1}[a.prep];
      result.food.days=safeDays.map((day,index) => {
        const [breakfast,lunch,standard,alternative]=week[(index+firstRow)%7];
        const dinner=moreFlexible?alternative:standard;
        return {day,breakfast,lunch,dinner,prepNote:quick?'Use pre-prepared ingredients if cooking would exceed the available time.':'Allow time to prepare ingredients safely.'};
      });
      result.diagnostics.fieldsUsed.push('diet','prep','budget','allergyStatus','allergies','avoid');
    } else {
      result.food.status='review';
      result.food.guidance='Do not produce an automatic food plan when allergy or exclusion answers need review.';
    }
    result.habit={focus:a.obstacle,actions:[...habitActions[a.obstacle]],dailyContext:activityNotes[a.activity]};
    result.diagnostics.fieldsUsed.push('obstacle');
    result.diagnostics.fieldsHeld=['height','weight'].concat(a.equipment==='other'?['equipmentOther']:[]);
    result.warnings.push('Height and weight are stored, but this test build does not calculate calories, protein grams, meal portions or medical risk from them.');
    result.warnings.push('This is a test engine, not a finished paid fitness or nutrition product.');
    return result;
  }
  return Object.freeze({build,version});
});
