'use strict';
/* V2 ten-step browser questionnaire; no storage/AI/checkout in preview mode. */
(function(){
  const S=window.LeanV2Schema,V=window.LeanPlanV2;
  if(!S||!V)return;
  const $=id=>document.getElementById(id);
  const esc=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
  let answers=S.initial(),step=1,editing=null,customTime=false,opened=new Set(),model=null;
  const live=window.LEAN_LIVE_CHECKOUT===true;
  const items=field=>S.choices[field];
  const heading=(name,body)=>'<h2 id="question-title" tabindex="-1">'+esc(name)+'</h2><p class="step-description">'+esc(body)+'</p>';
  const note=(content)=>'<p class="field-help">'+esc(content)+'</p>';
  const select=(field,title,options=items(field),multi=false,compact=false)=>{
    const current=answers[field];
    return '<fieldset class="v2-fieldset"><legend>'+esc(title)+'</legend><div class="'+(compact?'compact-options':'options')+'">'+options.map(([value,label,description])=>{
      const selected=multi?current.includes(value):String(current)===String(value);
      return '<label class="choice '+(multi?'v2-check':'')+'"><input type="'+(multi?'checkbox':'radio')+'" name="'+esc(field)+'" value="'+esc(value)+'" '+(selected?'checked ':'')+'><span class="choice-indicator" aria-hidden="true"></span><span><span class="choice-title">'+esc(label)+'</span>'+(description?'<span class="choice-description">'+esc(description)+'</span>':'')+'</span></label>';
    }).join('')+'</div></fieldset>';
  };
  const number=(field,title,unit,min,max,optional=false,decimal=false)=>'<div class="field"><label class="field-label" for="v2-'+field+'">'+esc(title)+(optional?' <span class="optional">(optional)</span>':'')+'</label><div class="input-wrap"><input id="v2-'+field+'" type="number" name="'+field+'" min="'+min+'" max="'+max+'" step="'+(decimal?'0.1':'1')+'" inputmode="'+(decimal?'decimal':'numeric')+'" value="'+esc(answers[field]??'')+'" autocomplete="off"><span class="unit">'+esc(unit)+'</span></div></div>';
  const input=(field,title,placeholder,max=120)=>'<div class="field"><label class="field-label" for="v2-'+field+'">'+esc(title)+'</label><input class="text-input" id="v2-'+field+'" name="'+field+'" maxlength="'+max+'" value="'+esc(answers[field])+'" placeholder="'+esc(placeholder)+'" autocomplete="off"></div>';
  const days=S.weekdays.map(d=>[d,d]);
  const times=S.durations.map(n=>[String(n),n+' min']);
  const group=(key,title,body)=>'<details class="v2-group" data-group="'+key+'" '+(opened.has(key)?'open':'')+'><summary>'+esc(title)+'</summary>'+body+'</details>';
  function getEquipment(){
    if(!['home','gym'].includes(answers.equipment))return '';
    const free=items('freeWeights'),cardio=items('cardioEquipment');
    const none=select('equipmentItems','No confirmed equipment',[['none','Not sure / no confirmed equipment']],true);
    if(answers.equipment==='gym')return note('Select only equipment actually available. Some specialist equipment may remain unused if the reviewed exercise library does not support it.')+
      group('free','Free weights and support equipment',select('equipmentItems','Free weights',free,true))+
      group('machines','Resistance machines',select('equipmentItems','Machines',items('machines'),true))+
      group('cardioEquipment','Cardiovascular equipment',select('equipmentItems','Cardio machines',cardio,true))+none;
    return select('equipmentItems','Select all equipment you have',[...free,...items('machines'),...cardio,['none','None confirmed']],true);
  }
  function dumbbells(){return S.canDumbbell(answers)?select('dumbbellCount','How many dumbbells are available?')+select('dumbbellType','What type of dumbbells?')+
    input('dumbbellWeights','Available weights (optional)','e.g. 2 x 5 kg, or 2–10 kg')+note('Leave blank if unsure. The available weight is not a prescribed lifting load.'):'';}
  function review(){
    const {profile}=S.normalize(answers);
    const groups=S.review(profile);
    return heading('Does this sound like you?','Check each section before confirming. Edit any answer before your one plan is created.')+
      groups.map((rows,i)=>'<details class="v2-review" '+(opened.has('review-'+i)?'open':'')+' data-group="review-'+i+'"><summary><span>'+esc(S.topics[i])+'</span><span class="v2-review-short">'+esc(rows[0][1])+'</span></summary><dl>'+rows.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl><button class="edit-button" type="button" data-edit="'+(i+1)+'">Edit '+esc(S.topics[i])+'</button></details>').join('')+
      '<div class="v2-final-card"><h3>Personalised Workout Plan &amp; Preference-Based Meal Ideas</h3><p>Seven days of workouts, rest and optional meal ideas. Swap or skip any meal. We do not prescribe a diet or guarantee nutritional adequacy.</p><p><strong>₹99 once · No subscription</strong></p>'+
      '<label class="choice v2-check v2-consent"><input type="checkbox" name="confirmed" '+(answers.confirmed?'checked':'')+'><span class="choice-indicator" aria-hidden="true"></span><span>I confirm that I reviewed my answers and they are accurate to the best of my knowledge. I understand that predefined rules generate one workout plan and optional meal ideas from these answers.</span></label>'+
      '<p class="field-help">General fitness guidance and meal ideas do not replace individual medical, dietetic or exercise assessment. '+(live?'Compatibility will be checked before checkout.':'This is a development preview only; no payment can be taken.')+'</p></div>';
  }
  function content(){
    switch(step){
      case 1:return heading('Tell us about yourself.','Let’s understand your starting point and whether our standard plan is supported.')+
        number('age','What is your age?','years',12,110)+note('Ages 12–110 can be entered. The current automatic library supports profiles aged 18–64 only, subject to further checks.')+
        '<div class="info-box"><strong>Do any of these concerns apply?</strong><ul><li>Ongoing injury, joint pain or recurring discomfort.</li><li>Unexplained dizziness, fainting or chest discomfort during physical activity.</li><li>A medical condition that affects exercise.</li><li>Recent surgery or ongoing recovery.</li><li>Professional instructions to avoid or modify exercise.</li></ul></div>'+
        select('limitations','Do any of the above apply to you?')+((answers.age&&(+answers.age<18||+answers.age>=65))||['yes','unsure'].includes(answers.limitations)?'<div class="info-box"><strong>Individual review needed.</strong> Our current automated product cannot provide a standard plan for this profile. No purchase should be made until the appropriate review.</div>':'');
      case 2:return heading('What would you like your training to focus on?','Select one or more areas of fitness.')+
        select('goals','Your training areas',items('goals'),true)+(answers.goals.length>1?select('priority','Which is your highest priority?',[...items('goals').filter(([v])=>answers.goals.includes(v)),['equal','Give them equal priority']]):'');
      case 3:return heading('Let’s understand your starting point.','Measurements are optional. Movement preferences help us select compatible exercises.')+
        '<div class="input-grid">'+number('height','Height','cm',50,300,true,true)+number('weight','Weight','kg',10,500,true,true)+'</div>'+
        note('Height and weight are optional. They appear in your review here and are left out of the saved plan.')+
        select('impact','Are you comfortable with jumping or repeated impact?')+select('floor','Are floor exercises comfortable for you?')+note('If pain, injury or a medical condition affects your preference, disclose it in Step 1.');
      case 4:return heading('What best describes your current training experience?','Choose by current routine, confidence and exercise familiarity.')+
        select('experience','Your training experience')+(answers.experience&&answers.experience!=='new'&&answers.goals.length?
          select('familiar','Which selected areas have you practised regularly before?',items('goals').filter(([g])=>answers.goals.includes(g)),true)+note('Leave all unchecked if none are familiar. Unfamiliar areas use easier starting movements.'):'');
      case 5:return heading('Let’s build a routine around your schedule.','Select realistic availability. Every session includes preparation, exercise, rest and recovery.')+
        select('days','How many days per week are you available?',Array.from({length:7},(_,i)=>[String(i+1),String(i+1)]),false,true)+
        note('Availability is not a requirement to train on every day.')+
        select('weekdays','Preferred days (optional)',days,true)+note('Leave all unchecked for a flexible schedule; otherwise select the number of days chosen above.')+
        select('minutes','Total time per session',times,false,true)+
        (answers.weekdays.length?'<button type="button" class="secondary-button" data-custom-time>'+ (customTime?'Hide individual session times':'Customise time for individual days')+'</button>'+
        (customTime?'<div class="v2-time-grid">'+answers.weekdays.map(d=>'<label>'+esc(d)+'<select name="dayMinutes" data-day="'+esc(d)+'"><option value="">Use standard time</option>'+times.map(([t,l])=>'<option value="'+t+'" '+(String(answers.dayMinutes[d])===t?'selected':'')+'>'+esc(l)+'</option>').join('')+'</select></label>').join('')+'</div>':''):'');
      case 6:return heading('Where will you be training?','Your plan uses only equipment you confirm is available.')+
        select('equipment','Training setup')+getEquipment()+dumbbells()+(answers.equipment?select('supports','Optional support surfaces',items('supports'),true):'');
      case 7:return heading('What does your normal day look like?','Think about a typical day outside the workouts you want us to plan.')+
        select('movement','How much do you move during a typical day?')+select('effort','How physically demanding are your daily activities?')+
        select('existing','Do you already participate in regular sports or other workouts?')+
        (answers.existing==='yes'?select('activityTypes','Select your existing activities',items('activityTypes'),true)+select('frequency','How often per week?')+
          select('activityDays','Existing activity days (optional)',days,true)+number('activityMinutes','Usual duration per activity','min',5,600,true):'');
      case 8:return heading('Preference-Based Meal Suggestions','Choose foods you eat or avoid. The seven days of ideas are optional. Your height, weight and goals do not set calories, protein targets or portions.')+
        select('foods','Which animal-derived foods can be included?',items('foods'),true)+
        select('allergyStatus','Any known or suspected food allergy, intolerance or medical dietary restriction?')+
        (['yes','unsure'].includes(answers.allergyStatus)?'<div class="info-box"><strong>Individual food review needed.</strong> The standard automated plan cannot safely address these concerns.</div>':'')+
        select('exclusions','Foods you avoid for personal, cultural or religious reasons',items('exclusions'),true)+
        note('Use the health-restriction question above for medical concerns. Personal exclusions do not provide an allergy-safe guarantee.')+
        (answers.exclusions.includes('other')?input('otherExclusion','Other ingredients to exclude','Separate specific ingredients with commas',160):'')+
        select('staple','Preferred staple foods (optional)');
      case 9:return heading('Let’s make your plan practical.','Help us understand your living arrangements, budget and main challenge.')+
        select('mealSource','Where do most of your meals come from?')+
        (S.cooks(answers)?select('facilities','Which cooking facilities are available?',items('facilities'),true)+
          (answers.facilities.includes('none')?'':select('prep','Time available to prepare and cook one meal')):'')+
        number('budget','Approximate daily food budget','₹',1,100000,true,true)+note('One person, per day, including meals and snacks. Leave blank if unsure. Prices are not guaranteed.')+
        select('obstacle','What is your biggest challenge?');
      case 10:return review();
      default:return '';
    }
  }
  function glance(){
    if(!$('glance-values'))return;
    const list=[['Goals',S.labels('goals',answers.goals)||'Choose your focus'],['Training',answers.days&&answers.minutes?answers.days+' days · '+answers.minutes+' min':'Your schedule'],['Equipment',S.label('equipment',answers.equipment)||'Your setup'],['Food',answers.foods.length?S.labels('foods',answers.foods):'Your preferences']];
    $('glance-values').innerHTML=list.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join('');
  }
  function render(focus=false){
    document.body.classList.remove('showing-outline');
    $('step-content').innerHTML=content();$('step-count').textContent='Step '+step+' of 10';$('step-topic').textContent=S.topics[step-1];
    $('progress').setAttribute('aria-valuenow',String(step));$('progress-fill').style.width=step*10+'%';
    $('back-button').disabled=step===1&&!editing;$('back-button').textContent=editing?'Cancel edit':'Back';
    $('next-button').textContent=editing?'Save changes':step===10?(live?'Continue to secure checkout — ₹99':'Check & generate preview'):'Continue';
    document.querySelector('.form-actions').hidden=false;
    $('form-error').hidden=true;
    glance();
    if(focus){$('question-title').focus({preventScroll:true});$('step-count').scrollIntoView({block:'start'});}
  }
  function error(message,field){
    $('form-error').textContent=message;$('form-error').hidden=false;
    const target=Array.from($('intake-form').querySelectorAll('[name]')).find(x=>x.name===field);
    if(target){const details=target.closest('details');if(details)details.open=true;target.focus();}
    else $('form-error').scrollIntoView({block:'center'});
  }
  function rememberGroups(){for(const item of $('step-content').querySelectorAll('details[data-group]'))item.open?opened.add(item.dataset.group):opened.delete(item.dataset.group);}
  $('intake-form').addEventListener('input',e=>{
    const f=e.target;
    if(f.type==='number'||f.type==='text'){
      if(Object.hasOwn(answers,f.name)){S.applyChange(answers,f.name,f.value);glance();}
    }
  });
  $('intake-form').addEventListener('change',e=>{
    const f=e.target,key=f.name;
    if(!Object.hasOwn(answers,key))return;
    if(key==='confirmed'){answers.confirmed=f.checked;$('form-error').hidden=true;return;}
    if(f.type==='number'||f.type==='text'){// Refresh age suitability after editing the number.
      return;
    }
    if(key==='dayMinutes'){
      const next={...answers.dayMinutes};
      if(f.value)next[f.dataset.day]=f.value;else delete next[f.dataset.day];
      S.applyChange(answers,key,next);return;
    }
    rememberGroups();
    const value=Array.isArray(answers[key])?S.toggle(answers[key],key,f.value,f.checked):f.value;
    S.applyChange(answers,key,value);
    render();
    const replacement=Array.from($('intake-form').querySelectorAll('input')).find(x=>x.name===key&&x.value===f.value);
    replacement?.focus({preventScroll:true});
  });
  $('back-button').addEventListener('click',()=>{
    if(editing){answers=editing.snapshot;editing=null;step=10;render(true);return;}
    if(step>1){step--;render(true);}
  });
  $('intake-form').addEventListener('submit',e=>{
    e.preventDefault();
    if($('step-content').querySelector?.('#inline-plan'))return;
    const result=S.normalize(answers);
    const issue=result.errors.find(x=>x.step===step);
    if(issue){error(issue.message,issue.field);return;}
    if(editing){editing=null;step=10;render(true);return;}
    if(step<10){step++;render(true);return;}
    const earlier=result.errors[0];if(earlier){step=earlier.step;render(true);error(earlier.message,earlier.field);return;}
    if(!answers.confirmed){error('Review and confirm your answers.','confirmed');return;}
    model=V.build(answers);
    if(!V.eligible(model)){error(model.reviewReasons.join(' ')||model.errors.map(e=>e.message).join(' ')||'This profile needs individual review.','');return;}
    if(live){
      if(!window.LeanPurchaseLive||(!V.PROFESSIONALLY_REVIEWED&&window.LEAN_LIVE_CONFIG?.mode!=='test')){error('V2 checkout is not approved for real purchases.','');return;}
      document.querySelector('.form-actions').hidden=true;
      $('step-content').innerHTML='<section id="inline-plan"></section>';
      window.LeanPurchaseLive.start($('inline-plan'),structuredClone(answers));
      document.body.classList.add('showing-outline');$('inline-plan').scrollIntoView({block:'start'});return;
    }
    document.querySelector('.form-actions').hidden=true;
    $('step-content').innerHTML=heading('Your V2 preview is ready.','This fictional plan demonstrates the new questionnaire and PDF format. It is not approved for customer use.')+
      '<div class="info-box"><strong>No payment taken.</strong> The expanded exercise and meal content needs professional review.</div>'+
      '<div class="v2-calendar">'+model.workout.schedule.map(d=>'<div><strong>'+esc(d.day)+'</strong><span>'+esc(d.title)+(d.availableMinutes?' · '+d.availableMinutes+' min':'')+'</span></div>').join('')+'</div>'+
      '<div class="completion-actions"><button class="primary-button" type="button" data-download>Download preview PDF</button><button class="secondary-button" type="button" data-back-review>Review answers</button></div>';
    $('question-title').focus({preventScroll:true});
  });
  document.addEventListener('click',e=>{
    if(e.target.closest('#sample-toggle')){
      const menu=$('sample-menu');menu.hidden=!menu.hidden;$('sample-toggle').setAttribute('aria-expanded',String(!menu.hidden));return;
    }
    const sample=e.target.closest('[data-v2-sample]');
    if(sample||(!live&&e.target.closest('[data-sample]'))){
      if(live)return;answers=V.sample(sample?.dataset.v2Sample||'home');step=10;editing=null;opened.clear();$('sample-menu').hidden=true;render(true);return;
    }
    const edit=e.target.closest('[data-edit]');
    if(edit){editing={snapshot:structuredClone(answers)};step=Number(edit.dataset.edit);answers.confirmed=false;render(true);return;}
    if(e.target.closest('[data-custom-time]')){customTime=!customTime;render();return;}
    if(e.target.closest('[data-back-review]')||e.target.closest('#back-to-profile')){step=10;answers.confirmed=false;render(true);return;}
    if(e.target.closest('[data-download]')){
      try{window.LeanPlanPDF.download(model,'Lean_Is_Law_V2_Preview.pdf',{preview:true});}
      catch{error('The preview PDF could not be generated.','');}
    }
  });
  if(live&&$('sample-toggle')){$('sample-toggle').hidden=true;}
  render();
})();
