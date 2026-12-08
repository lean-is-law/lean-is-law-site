'use strict';
/*
 * Experimental questionnaire -> real rule engine -> formatted preview.
 * No payment unlock, browser storage, server upload, or AI calls.
 * Print uses the browser's built-in "Save as PDF" option.
 */
(function () {
  const escape = value => String(value == null ? '' : value).replace(/[&<>"']/g,
    c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  const article = (heading,body) =>
    '<section class="v1-restriction"><h3>'+escape(heading)+'</h3><p>'+escape(body)+'</p></section>';

  function workoutMarkup(model) {
    if (model.workout.status !== 'example')
      return article('A training review is needed',
        'Your equipment or suitability answers need individual review. No automated exercise schedule has been issued.');
    const days = model.workout.schedule || [];
    const resistance = days.filter(d=>d.kind==='resistance').length;
    const lighter = days.length-resistance;
    return '<section class="v1-part" aria-labelledby="v1-training">'+
      '<div class="v1-part-header"><div><p class="v1-kicker">YOUR WORKOUT WEEK</p>'+
      '<h3 id="v1-training">A schedule built from your answers</h3></div>'+
      '<span class="v1-count">'+escape(days.length)+' selected days</span></div>'+
      '<p>'+escape(resistance)+' resistance-training examples and '+escape(lighter)+
      ' light-activity/recovery days. This is a prototype schedule, not a personalised clinical prescription.</p>'+
      '<p class="v1-subtle">'+escape(model.workout.guidance)+'</p>'+
      '<div class="v1-workout-grid">'+days.map(day=>{
        const recovery=day.kind==='recovery';
        const exercises=day.exercises || [];
        return '<article class="v1-day '+(recovery?'v1-recovery':'')+'">'+
          '<div class="v1-day-top"><span>'+escape(day.day)+'</span>'+
          '<span class="v1-kind">'+(recovery?'LIGHT / RECOVERY':'RESISTANCE')+'</span></div>'+
          '<h4>'+escape(day.title)+'</h4>'+
          '<p class="v1-subtle">'+escape(day.focus)+'</p>'+
          (recovery ?
             '<p>'+escape(day.activityOption || 'Rest as needed.')+'</p>'+
             '<small>'+escape(day.finish || '')+'</small>' :
             '<p class="v1-small">Warm-up: '+escape(day.warmUpMinutes)+' min. Up to '+
               escape(day.availableMinutes)+' minutes available.</p>'+
             '<ol>'+exercises.map(exercise=>
               '<li><strong>'+escape(exercise.name)+'</strong>'+
               '<span>'+escape(exercise.sets)+' sets · '+escape(exercise.repetitions)+
               ' · '+escape(exercise.restSeconds)+' sec between sets</span>'+
               (exercise.note?'<small>'+escape(exercise.note)+'</small>':'')+'</li>'
             ).join('')+'</ol>')+'</article>';
      }).join('')+'</div></section>';
  }

  function foodMarkup(model) {
    if (model.food.status !== 'example')
      return '<section class="v1-part" aria-labelledby="v1-food"><p class="v1-kicker">FOOD IDEAS</p>'+
        '<h3 id="v1-food">Individual food review required</h3>'+
        article('Meal suggestions withheld',
          'The food allergy or exclusion answers need checking. This test generator does not guess what ingredients are safe.')+
        '</section>';
    const days=model.food.days || [];
    return '<section class="v1-part" aria-labelledby="v1-food"><div class="v1-part-header">'+
      '<div><p class="v1-kicker">YOUR FOOD WEEK</p><h3 id="v1-food">Seven days of meal ideas</h3></div>'+
      '<span class="v1-count">7 example days</span></div>'+
      '<p class="v1-subtle">'+escape(model.food.guidance)+'</p>'+
      '<div class="v1-food-grid">'+days.map(day=>
        '<article class="v1-meal-day"><h4>'+escape(day.day)+'</h4>'+
        '<dl><div><dt>Breakfast</dt><dd>'+escape(day.breakfast)+'</dd></div>'+
        '<div><dt>Lunch</dt><dd>'+escape(day.lunch)+'</dd></div>'+
        '<div><dt>Dinner</dt><dd>'+escape(day.dinner)+'</dd></div></dl></article>'
      ).join('')+'</div></section>';
  }

  function habitsMarkup(model) {
    const habit=model.habit;
    if (!habit) return '';
    return '<section class="v1-part" aria-labelledby="v1-habits"><p class="v1-kicker">BUILT AROUND YOUR LIFE</p>'+
      '<h3 id="v1-habits">Your next practical steps</h3>'+
      '<p>'+escape(habit.dailyContext)+'</p>'+
      '<ol class="v1-habits">'+(habit.actions || []).map(a=>'<li>'+escape(a)+'</li>').join('')+'</ol></section>';
  }

  function markup(model) {
    const root='<div class="v1-layout"><div class="v1-hero">'+
      '<p class="v1-kicker">LEAN IS LAW / YOUR PLAN DRAFT</p>'+
      '<h2 tabindex="-1" data-outline-heading>A plan shaped by your answers.</h2>'+
      '<p>These examples are generated automatically from the choices you just made—not from a paid AI service.</p>'+
      '</div>'+
      '<div class="v1-caution"><strong>Development preview — not the paid product.</strong> '+
      'Exercises, technique, progression, meal portions, nutritional adequacy and suitability need expert review. '+
      'Your answers are held only on this page, not saved to an account.</div>';
    const actions='<div class="v1-actions">'+
      '<button type="button" class="button dark-button" data-v1-print>Print / Save preview as PDF</button>'+
      '<button type="button" class="button outline-button" id="back-to-profile">Back to my answers</button>'+
      '</div><p class="v1-subtle v1-print-note">To create a PDF, choose “Save as PDF” in your browser’s print window. Automatic purchased-plan PDF downloads are not built yet.</p>';
    if (model.status==='invalid') {
      return root+article('Please check the answers',
        'Some required profile answers are invalid. Return to the questionnaire and correct them.')+
        '<ul>'+model.errors.map(e=>'<li>'+escape(e.message)+'</li>').join('')+'</ul>'+
        actions+'</div>';
    }
    if (model.status==='review') {
      const reasons=(model.legacy && model.legacy.reviewReasons) || [];
      return root+
        '<section class="v1-part"><h3>This profile needs an individual review</h3>'+
        '<p>This test engine does not automatically issue a workout or meal plan for this profile.</p>'+
        reasons.map(r=>article(r.title,r.body)).join('')+'</section>'+
        '<p class="v1-subtle">No review request is sent or stored. The website cannot currently fulfil a paid order for this profile.</p>'+
        actions+'</div>';
    }
    const p=model.profile || {};
    const summary='<section class="v1-facts" aria-label="Your chosen plan settings">'+
      '<span><strong>Goal:</strong> '+escape((model.legacy&&model.legacy.facts && model.legacy.facts[0]&&model.legacy.labels)?'':'')+escape(p.goal)+'</span>'+
      '<span><strong>Equipment:</strong> '+escape(p.equipment)+'</span>'+
      '<span><strong>Experience:</strong> '+escape(p.experience)+'</span>'+
      '<span><strong>Available:</strong> '+escape(p.days)+' days × '+escape(p.minutes)+' minutes</span>'+
      '<span><strong>Diet:</strong> '+escape(p.diet)+'</span>'+
      '</section>';
    return root+summary+workoutMarkup(model)+foodMarkup(model)+habitsMarkup(model)+
      '<section class="v1-part v1-boundary"><h3>Before this can be sold</h3>'+
      '<p>This prototype does not interpret health conditions, recommend calorie targets or meal portions, confirm food prices, or enforce paid single-use access. '+
      'Height and weight are recorded but not used to invent nutrition calculations. It requires independent exercise and dietetic review before customer launch.</p></section>'+
      actions+'</div>';
  }

  function render(container,profile) {
    if (!container) return;
    const engine=window.LeanPlanPersonalizer;
    if (!engine || typeof engine.build!=='function') {
      container.innerHTML=article('Preview temporarily unavailable','Please refresh the page and try again.');
      return;
    }
    const model=engine.build(profile);
    container.innerHTML=markup(model);
    if (!container.dataset.planV1Bound) {
      container.dataset.planV1Bound='true';
      container.addEventListener('click',event=>{
        if(event.target.closest('[data-v1-print]')) window.print();
      });
    }
  }

  window.LeanPlanOutputV1=Object.freeze({render});
})();
