'use strict';
(function(){
  const form=document.querySelector('#controls');
  const $=id=>document.getElementById(id);
  const profile={
    age:'26',limitations:'none',goal:'muscle',height:'172',weight:'70',
    experience:'new',days:'3',minutes:'30',equipment:'dumbbells',
    equipmentOther:'',activity:'sitting',diet:'vegetarian',
    allergyStatus:'none',allergies:'',avoid:'',prep:'20',budget:'200',obstacle:'consistency'
  };
  const esc=value=>String(value??'').replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));
  let previous=null;
  function render(){
    const entries=new FormData(form);
    for(const [key,value] of entries)profile[key]=value;
    const result=window.LeanPlanPersonalizer.build(profile);
    if(result.status==='invalid')return;
    $('workout-note').textContent=result.workout.guidance||'No automatic workout drafted.';
    $('food-note').textContent=result.food.guidance||'No automatic food draft.';
    $('sessions').innerHTML=result.workout.schedule.map(session=>
      '<article class="session"><span class="tag">'+esc(session.day)+' · '+(session.kind==='recovery'?'Recovery':'Workout')+'</span><h3>'+esc(session.title)+'</h3><small>'+esc(session.availableMinutes)+' min available · '+esc(session.focus)+'</small>'+
      (session.kind==='recovery'?
        '<p>'+esc(session.activityOption)+'</p><p><small>'+esc(session.finish)+'</small></p>':
        '<p>Warm-up: '+esc(session.warmUpMinutes)+' min</p><ol>'+session.exercises.map(e=>
        '<li><strong>'+esc(e.name)+'</strong><div><small>'+esc(e.sets)+' sets · '+esc(e.repetitions)+' · '+esc(e.restSeconds)+' sec rest</small></div>'+
        (e.note?'<small>'+esc(e.note)+'</small>':'')+'</li>').join('')+'</ol>')+
      '</article>'
    ).join('');
    $('food-days').innerHTML=result.food.days.map(day=>
      '<article class="day"><h3>'+esc(day.day)+'</h3><dl><dt>Breakfast</dt><dd>'+esc(day.breakfast)+'</dd><dt>Lunch</dt><dd>'+esc(day.lunch)+'</dd><dt>Dinner</dt><dd>'+esc(day.dinner)+'</dd></dl></article>'
    ).join('');
    const habit=result.habit;
    $('habits').innerHTML=habit?'<p>'+esc(habit.dailyContext)+'</p><ol>'+habit.actions.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ol>':'Not available.';
    $('limits').textContent='Not yet personalised: height, weight, portion sizes, calorie targets, exercise technique validation, allergies, or medical conditions. Expert review and purchase protection are still required.';
    if(previous){
      const differs=(a,b)=>JSON.stringify(a)!==JSON.stringify(b);
      const differences=[];
      if(differs(previous.workout.schedule,result.workout.schedule))differences.push('workout changed');
      if(differs(previous.food.days,result.food.days))differences.push('meals changed');
      if(differs(previous.habit,result.habit))differences.push('habit guidance changed');
      $('difference').textContent=differences.length?'✓ '+differences.join(' · '):'This change did not affect the selected training or meal examples.';
    }
    previous=result;
  }
  form.addEventListener('submit',e=>{e.preventDefault();render()});
  form.addEventListener('change',render);
  $('print').addEventListener('click',()=>window.print());
  render();
})();
