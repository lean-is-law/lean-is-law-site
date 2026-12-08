'use strict';
/**
 * Independent, curated teaching notes for Lean is Law's rule-based demo.
 * These are illustrative explanations, not professional fitness or dietetic review.
 * Never supply clinical advice, calorie deficits, or food-allergy clearance.
 */
(function (root, factory) {
  const api=factory();
  if (typeof module==='object' && module.exports) module.exports=api;
  else root.LeanPlanDetails=api;
})(typeof globalThis!=='undefined'?globalThis:this,function() {
  'use strict';
  const version='2026-12-08-experimental.1';
  const cues={
    bodyweight:{
      squat:'Use a stable support if needed. Stand and sit with control, keeping your feet planted and range comfortable.',
      hinge:'Move your hips back gently, keep your spine comfortable, and return to standing without forcing the range.',
      push:'Use a stable wall or incline. Keep elbows comfortably angled and move through a controlled range.',
      pull:'Focus on shoulder-blade control and steady breathing. This practice is not a substitute for loaded pulling.',
      trunk:'Move slowly and keep the torso steady. Stop before position or breathing becomes difficult.',
      lunge:'Hold a steady support if needed and keep each step comfortable and balanced.',
      carry:'Maintain an upright posture and a comfortable pace. Stop if balance feels uncertain.'
    },
    dumbbells:{
      squat:'Start with a manageable weight. Keep feet stable and lower through a comfortable range.',
      hinge:'Move hips back and keep weights close. Use a controlled tempo; avoid forcing depth.',
      push:'Press with control while wrists stay comfortable. Make sure the floor setup is stable.',
      pull:'Support yourself securely and bring the dumbbell towards your hip without twisting the torso.',
      trunk:'Keep the torso steady and use a light load, or perform the movement without weight.',
      lunge:'Take a controlled step with a comfortable stance. Use support or no weights if balance is uncertain.',
      carry:'Stand tall and walk slowly with room to turn safely. Start light.'
    },
    gym:{
      squat:'Adjust the seat or setup to your proportions and stay within a comfortable range. Ask staff to check setup.',
      hinge:'Learn a comfortable hip-hinge pattern before loading. Keep the load close and avoid jerking.',
      push:'Set the seat and handles so pressing feels comfortable. Use a controlled return.',
      pull:'Set the seat and cable path comfortably. Pull with a steady torso rather than swinging.',
      trunk:'Use light resistance and steady breathing. Avoid twisting under heavy load.',
      lunge:'Use a stable step or support. Keep motion controlled and avoid chasing depth.',
      carry:'Pick a manageable weight with a clear walking path. Set it down safely if grip tires.'
    }
  };
  const easier={
    squat:'Use a chair or stable support and reduce the depth.',
    hinge:'Rehearse the motion without weight.',
    push:'Use a wall or lighter press variation.',
    pull:'Use lighter resistance or practise shoulder-blade movement.',
    trunk:'Shorten the hold or movement range.',
    lunge:'Hold a support and reduce step depth.',
    carry:'Shorten the distance or use less weight.'
  };
  const readiness={
    new:'Focus on learning movements comfortably. Do not increase load just to reach a number.',
    some:'Use steady, repeatable technique before considering a small change in difficulty.',
    regular:'Keep reps controlled and allow recovery. Avoid increasing multiple variables at once.'
  };
  const goalNotes={
    muscle:'The examples emphasise repeatable resistance-training patterns. This is not a muscle-gain guarantee.',
    strength:'Focus on comfortable movement quality and tracked practice, not maximal lifting.',
    fitness:'Consistency across movement and comfortable everyday activity matters more than intensity spikes.',
    weight:'Avoid using exercise as punishment or relying on unverified energy-deficit claims.'
  };
  const foodSources={
    vegetarian:{
      protein:'Dal, chickpeas, rajma, paneer, milk or curd, as appropriate.',
      staples:'Pulses, rice or roti, oats or poha, vegetables, fruit, dairy if suitable.',
      swaps:'Rotate pulses and dairy-based choices; check ingredients for personal restrictions.'
    },
    eggs:{
      protein:'Dal, chickpeas, eggs, paneer or curd, as appropriate.',
      staples:'Eggs, pulses, rice or roti, oats or poha, vegetables and fruit.',
      swaps:'Egg-based meals can be rotated with dal, beans or paneer if preferred.'
    },
    vegan:{
      protein:'Dal, chickpeas, rajma, tofu, soy foods and other legumes, as appropriate.',
      staples:'Pulses, beans, tofu or soy foods, rice or roti, oats, vegetables and fruit.',
      swaps:'Use soy or lentil alternatives in place of dairy and eggs; check packaged ingredients.'
    },
    mixed:{
      protein:'Dal, chickpeas, eggs, poultry or fish, as preferred and appropriate.',
      staples:'Pulses, rice or roti, eggs or other suitable proteins, vegetables and fruit.',
      swaps:'Alternate animal and plant proteins according to preference and availability.'
    }
  };
  const baseWeeks=[
    {
      title:'Week 1 - Learn and observe',
      action:'Focus on comfortable technique, setup and repeatable timing. Record which movements feel unclear or uncomfortable.'
    },
    {
      title:'Week 2 - Repeat the basics',
      action:'Repeat the selected examples with steady control. Use the same manageable difficulty while learning.'
    },
    {
      title:'Week 3 - Consider small adjustments',
      action:'Only if technique and recovery are comfortable, discuss a modest change in repetitions, resistance or movement variation with a qualified professional.'
    },
    {
      title:'Week 4 - Review and adapt',
      action:'Look back at consistency, technique and recovery. Keep or simplify what works; do not force a weekly increase.'
    }
  ];
  const cooking={
    '10':'Use already-cooked safe staples or assemble simple meals. Ten minutes does not include cooking dried beans, eggs or meat from raw.',
    '20':'Choose simple dishes and batch-prepared staples. Check actual preparation, cooking and food-safety times.',
    '40':'Allow time to prepare, cook and store ingredients safely; recipes may still take longer.',
    flexible:'Choose a preparation approach you can sustain; safe cooking and storage matter more than a timer.'
  };
  const goalMeals={
    muscle:'Include varied protein-containing foods through the day, but do not assume a fixed protein requirement from these answers.',
    strength:'Build meals around adequate, varied food choices that support regular activity; no precise nutrient target is calculated.',
    fitness:'Aim for diverse, regular meals without unnecessary restrictions or rigid timing.',
    weight:'Food examples are not a weight-loss diet; this generator does not prescribe calorie deficits or target body weight.'
  };
  function budgetNote(budget) {
    if (budget===null || budget===undefined) return 'No daily food budget entered. Meal examples are not priced.';
    if (budget<200) return 'Lower-budget staples were prioritised, but costs vary by city, season and serving size; no price guarantee.';
    if (budget<300) return 'This budget is recorded, but the ingredients are not costed or guaranteed affordable.';
    return 'A higher sample budget selects more varied examples; it does not mean larger portions are required.';
  }
  function foodNote(food,profile) {
    return {
      kind:'ideas-not-diet',
      variety:'Try to include a variety of vegetables, fruits, grains and appropriate protein sources across the week. Exact portions require individual assessment.',
      protein:foodSources[profile.diet].protein,
      staples:foodSources[profile.diet].staples,
      swaps:foodSources[profile.diet].swaps,
      prep:cooking[profile.prep] || cooking.flexible,
      budget:budgetNote(profile.budget),
      goal:goalMeals[profile.goal],
      foodSafety:'Wash produce; cook eggs, poultry, fish and legumes properly; refrigerate perishables and reheat safely. Check the ingredients of prepared foods.',
      warning:'No calorie target, portion amounts, allergy-safe substitutions, or nutrient-adequacy claim is provided. The menus need dietitian review before a paid launch.'
    };
  }
  function enrich(rawModel) {
    if (!rawModel || typeof rawModel!=='object') throw new Error('A generated plan model is required.');
    const model={...rawModel,workout:{...(rawModel.workout||{})},food:{...(rawModel.food||{})}};
    model.details={
      version,
      reviewStatus:'NOT PROFESSIONALLY REVIEWED',
      suitableForSale:false,
      boundaries:'Demo only. Not individual medical advice, not dietetic assessment, not an allergy-safe meal plan.',
      exerciseGuidance:null,
      foodGuidance:null,
      weeks:[]
    };
    if (model.status!=='draft' || !model.profile) return model;
    const p=model.profile;
    if (model.workout.status==='example' && cues[p.equipment]) {
      model.workout.schedule=(model.workout.schedule||[]).map(day=>{
        if(day.kind!=='resistance') return {...day,exercises:[]};
        return {...day,exercises:(day.exercises||[]).map(exercise=>{
          const type=exercise.pattern;
          return {
            ...exercise,
            technique:cues[p.equipment][type]||'Move comfortably and ask for a technique check.',
            easier:easier[type]||'Use a less demanding variation when needed.'
          };
        })};
      });
      model.details.exerciseGuidance={
        startingLevel:readiness[p.experience],
        focus:goalNotes[p.goal],
        warmup:'Before each workout, begin with a comfortable few minutes of easy movement and unweighted practice of the movements planned.',
        effort:'Use a controllable effort and stop for pain, dizziness or unusual symptoms. Avoid training through sharp discomfort.',
        progress:'Treat sets and repetitions as draft examples, not fixed instructions. A qualified trainer should confirm exercise selection, load, technique and progression.',
        schedule:'Chosen days are availability, not a requirement to train hard on each day. Recovery-labelled days can be complete rest.'
      };
      model.details.weeks=baseWeeks.map(week=>({...week}));
    }
    if (model.food.status==='example' && foodSources[p.diet]) {
      model.details.foodGuidance=foodNote(model.food,p);
      model.food.days=(model.food.days||[]).map(day=>({
        ...day,
        preparation:'Check ingredients, dietary suitability and safe preparation. These are meal ideas, not portion prescriptions.'
      }));
    }
    return model;
  }
  return Object.freeze({version,enrich});
});
