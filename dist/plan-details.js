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
  const version='2026-12-16-review.2';
  const readiness={
    new:'Beginner. Start with stable, supported movements. Leave dumbbells aside while learning. Ask for guidance before using any machine.',
    some:'Intermediate. Use manageable resistance only for familiar movements. Try the easier option if control or balance changes.',
    regular:'Advanced. Only use technical lifts you have learned with a qualified coach. Choose the easier exercise whenever the setup, supervision or technique is uncertain.'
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
      swaps:'Choose plant-only breads, wraps and prepared foods. Check for milk, ghee, eggs and other animal ingredients.'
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
    return 'This budget selects an alternative dinner. Local prices vary and portion sizes are not specified.';
  }
  function foodNote(food,profile) {
    return {
      kind:'ideas-not-diet',
      variety:'Vary the main ingredients across breakfast, lunch and dinner. Include different vegetables, fruits, grains and protein sources. Exact portions require individual assessment.',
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
    if (model.workout.status==='example') {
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
