/*
 * Lean is Law - personalisation engine experiment v1
 *
 * This lives alongside the existing draft engine for testing; it is NOT
 * connected to checkout or the public questionnaire.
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
  const version = '1.0.0-experiment';

  const exerciseLibrary = {
    bodyweight: {
      squat: ['Supported sit-to-stand', 'Bodyweight squat', 'Split-squat practice'],
      hinge: ['Glute bridge', 'Bodyweight hip hinge', 'Single-leg bridge practice'],
      push: ['Wall push-up', 'Incline push-up', 'Push-up variation'],
      pull: ['Wall shoulder-blade slide', 'Prone shoulder-blade raise', 'Prone shoulder-blade raise'],
      trunk: ['Bird-dog variation', 'Bird-dog', 'Side plank variation'],
      lunge: ['Supported step-back', 'Reverse lunge', 'Reverse lunge'],
      carry: ['Standing balance practice', 'March in place', 'Slow carry-style march']
    },
    dumbbells: {
      squat: ['Chair squat holding light dumbbell', 'Goblet squat', 'Dumbbell squat'],
      hinge: ['Light dumbbell hip hinge', 'Dumbbell Romanian deadlift', 'Dumbbell Romanian deadlift'],
      push: ['Light dumbbell floor press', 'Dumbbell floor press', 'Dumbbell floor press'],
      pull: ['Supported light dumbbell row', 'One-arm supported dumbbell row', 'One-arm dumbbell row'],
      trunk: ['Bird-dog', 'Suitcase hold', 'Suitcase carry'],
      lunge: ['Supported split squat', 'Dumbbell reverse lunge', 'Dumbbell reverse lunge'],
      carry: ['Suitcase hold', 'Farmer carry', 'Farmer carry']
    },
    gym: {
      squat: ['Leg press technique practice', 'Leg press', 'Squat or leg press'],
      hinge: ['Light hip-hinge practice', 'Romanian deadlift variation', 'Deadlift-pattern variation'],
      push: ['Chest-press machine', 'Chest-press machine', 'Bench or chest press'],
      pull: ['Seated-row machine', 'Cable row', 'Cable row'],
      trunk: ['Dead bug variation', 'Cable anti-rotation hold', 'Cable anti-rotation press'],
      lunge: ['Assisted split squat', 'Step-up', 'Split squat'],
      carry: ['Light farmer carry', 'Farmer carry', 'Farmer carry']
    }
  };
  const goalPatterns = {
    muscle: [['squat', 'push', 'pull', 'hinge', 'trunk'], ['hinge', 'pull', 'lunge', 'push', 'trunk']],
    strength: [['squat', 'hinge', 'push', 'pull', 'trunk'], ['hinge', 'squat', 'pull', 'push', 'trunk']],
    fitness: [['squat', 'pull', 'push', 'trunk', 'carry'], ['hinge', 'lunge', 'push', 'pull', 'trunk']],
    weight: [['squat', 'pull', 'push', 'trunk', 'carry'], ['hinge', 'lunge', 'push', 'pull', 'trunk']]
  };
  const trainingFoci = {
    muscle: 'Repeatable resistance-training practice',
    strength: 'Quality practice of major movement patterns',
    fitness: 'Strength movement practice and comfortable everyday activity',
    weight: 'A sustainable movement routine, not calorie punishment'
  };
  // All food options are illustrative. Each cell is a prepared meal idea, NOT a measured prescription.
  // Value lists favour everyday staples, but no prices or portions are guaranteed.
  const foodIdeas = {
    vegetarian: {
      breakfast: {
        value: ['Vegetable poha with curd','Oats with milk and banana','Besan chilla with curd','Vegetable upma with curd','Dalia with milk','Idli with sambar','Roti with curd and fruit'],
        flexible: ['Paneer and vegetable sandwich','Greek-style curd, oats and fruit','Paneer bhurji with roti','Overnight oats with nuts','Vegetable dosa with sambar','Paneer and vegetable wrap','Curd bowl with fruit and seeds']
      },
      lunch: {
        value: ['Dal, rice and vegetables','Rajma with rice','Chana with roti and salad','Khichdi with curd','Sambar rice with vegetables','Moong dal with roti','Chole, rice and cucumber'],
        flexible: ['Paneer, roti and vegetables','Rajma rice and a curd side','Paneer and vegetable rice bowl','Dal, roti and curd','Paneer bhurji and roti','Chickpea salad with rice','Mixed bean and paneer wrap']
      },
      dinner: {
        value: ['Moong dal khichdi with vegetables','Dal and vegetable roti','Chana masala and rice','Vegetable daliya with curd','Rajma and roti','Dal soup and roti','Vegetable pulao with curd'],
        flexible: ['Paneer stir-fry with roti','Dal, rice and curd','Paneer tikka and vegetables','Chickpea and paneer bowl','Vegetable pulao and raita','Paneer and vegetable wrap','Mixed bean curry and roti']
      }
    },
    eggs: {
      breakfast: {
        value: ['Boiled eggs, toast and fruit','Egg bhurji with roti','Oats with milk and eggs','Vegetable omelette and toast','Egg and tomato sandwich','Boiled eggs and poha','Egg bhurji and roti'],
        flexible: ['Vegetable omelette and toast','Egg wrap with vegetables','Scrambled eggs and oats','Egg and paneer sandwich','Egg bhurji with wholegrain roti','Egg and curd breakfast bowl','Egg and vegetable toast']
      },
      lunch: {
        value: ['Egg curry with rice','Dal, rice and vegetables','Egg bhurji with roti','Rajma rice and salad','Chana with rice','Egg and vegetable khichdi','Egg curry with roti'],
        flexible: ['Egg curry with roti and vegetables','Paneer and vegetable rice bowl','Egg and vegetable wrap','Dal, rice and curd','Egg salad sandwich','Paneer, roti and salad','Egg fried rice with vegetables']
      },
      dinner: {
        value: ['Egg curry and roti','Vegetable khichdi with eggs','Dal and rice','Egg bhurji with roti','Vegetable pulao and egg','Chana masala and rice','Egg and vegetable rice'],
        flexible: ['Vegetable egg stir-fry and roti','Paneer with rice and vegetables','Egg and vegetable wrap','Egg curry and rice','Paneer bhurji and roti','Omelette and vegetables','Mixed bean and egg bowl']
      }
    },
    vegan: {
      breakfast: {
        value: ['Vegetable poha and fruit','Oats with water and banana','Besan chilla and tomato','Vegetable upma','Dalia with fruit','Idli with sambar','Peanut-butter toast and fruit'],
        flexible: ['Oats with fortified soy drink and berries','Tofu scramble and toast','Overnight soy oats and fruit','Chickpea pancakes with vegetables','Soy curd with fruit and oats','Tofu breakfast wrap','Peanut-butter oats and fruit']
      },
      lunch: {
        value: ['Dal, rice and vegetables','Chana and rice','Rajma with rice','Moong dal khichdi','Chole with roti','Sambar rice and vegetables','Mixed lentils and roti'],
        flexible: ['Tofu rice bowl and vegetables','Chickpea and quinoa bowl','Tofu and vegetable wrap','Rajma rice with salad','Lentil and roasted vegetable bowl','Tofu stir-fry and rice','Chickpea salad and roti']
      },
      dinner: {
        value: ['Vegetable and dal khichdi','Chana with roti','Rajma rice and vegetables','Moong dal and roti','Sambar and idli','Vegetable pulao with chana','Lentil soup and roti'],
        flexible: ['Tofu and vegetables with roti','Chickpea and rice bowl','Lentil pasta and vegetables','Tofu stir-fry with rice','Rajma and vegetable wrap','Tofu vegetable curry and roti','Mixed bean bowl']
      }
    },
    mixed: {
      breakfast: {
        value: ['Eggs, toast and banana','Vegetable poha with eggs','Egg bhurji and roti','Oats and boiled eggs','Egg and vegetable sandwich','Idli, sambar and eggs','Vegetable omelette and toast'],
        flexible: ['Egg and paneer breakfast wrap','Scrambled eggs and oats','Egg sandwich and fruit','Vegetable omelette with toast','Egg and curd bowl','Oats with milk and eggs','Egg and vegetable roti wrap']
      },
      lunch: {
        value: ['Dal, rice and vegetables','Egg curry and roti','Chana and rice','Chicken curry and rice','Rajma with rice','Egg bhurji and roti','Dal and roti'],
        flexible: ['Chicken and vegetable rice bowl','Fish curry and rice','Chicken roti wrap','Egg and vegetable rice','Chicken and chickpea salad','Paneer, roti and vegetables','Fish and vegetable rice']
      },
      dinner: {
        value: ['Egg curry and rice','Dal with vegetables and roti','Chicken and rice','Rajma and roti','Vegetable khichdi and egg','Chana curry and rice','Egg bhurji with roti'],
        flexible: ['Chicken stir-fry with vegetables','Fish, rice and vegetables','Chicken and vegetable roti wrap','Egg curry and rice','Chicken with roti and vegetables','Fish curry and rice','Chicken and bean bowl']
      }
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

  const canonical = a => JSON.stringify(a);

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
          const item=exerciseLibrary[a.equipment][pattern];
          const name=item[level];
          const actualSets=(a.minutes<=20 || (physical && slot>1))?Math.min(sets,2):sets;
          const note=pattern==='pull' && a.equipment==='bodyweight'?
            'This is shoulder-blade practice, not equivalent to loaded back training.':null;
          return {pattern,name,sets:actualSets,repetitions:pattern==='trunk'?
            'Comfortable controlled practice':reps,restSeconds:restSec,note};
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
      result.food.days=safeDays.map((day,index) => {
        const menu=foodIdeas[a.diet];
        const options={};
        for (const slot of ['breakfast','lunch','dinner']) {
          const values=menu[slot][budgetTier];
          const offset=quick && a.prep==='10'?0:quick?2:a.prep==='40'?3:1;
          const varietyOffset=moreFlexible?(slot==='breakfast'?1:slot==='lunch'?2:3):0;
          options[slot]=values[(index+offset+varietyOffset)%values.length];
        }
        return {day,...options,prepNote:quick?'Use pre-prepared ingredients if cooking would exceed the available time.':'Allow time to prepare ingredients safely.'};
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
