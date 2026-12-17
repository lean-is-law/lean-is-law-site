'use strict';

// This version keeps answers in memory only. Demonstration outlines use local rules.
// It does not call an AI, accept payment or enforce purchase entitlements.
const EMPTY = Object.freeze({age:'',limitations:'',goal:'',height:'',weight:'',experience:'',days:'',minutes:'',equipment:'',equipmentOther:'',activity:'',diet:'',allergyStatus:'',allergies:'',avoid:'',prep:'',budget:'',obstacle:''});
let answers = {...EMPTY};
let currentStep = 0;
let finished = false;
let editSnapshot = null;

const CHOICES = {
  limitations:[['none','No known limitations','Nothing I currently need to flag.'],['yes','Yes','A condition, injury, pain, or professional advice affects my activity.'],['unsure','I’m not sure','I would want someone to review this first.']],
  goal:[['muscle','Build muscle','Make building muscle my main focus.'],['strength','Get stronger','Focus on improving my strength.'],['fitness','Improve general fitness','Build a more active, consistent routine.'],['weight','Manage body weight','Make body-weight management my main focus.']],
  experience:[['new','Beginner','I am starting, returning after a break or still learning the basics.'],['some','Intermediate','I can perform the basics with control and use familiar equipment.'],['regular','Advanced','I train consistently and have learned more demanding lifts with a coach.']],
  equipment:[['bodyweight','Home, without equipment','Use the space and equipment I already have: just myself.'],['dumbbells','Home, with dumbbells','Dumbbells are my main equipment.'],['gym','At a gym','I have access to a range of gym equipment.'],['other','Something else','I’ll describe what is available.']],
  activity:[['sitting','Mostly sitting','Most of my day is spent seated.'],['mixed','Sitting and walking','A mixture of desk time and moving around.'],['standing','Mostly on my feet','I spend much of the day standing or walking.'],['physical','Physically demanding work','My day includes a lot of physical effort.']],
  diet:[['vegetarian','Vegetarian','Dairy is okay; no meat, fish, or eggs.'],['eggs','Vegetarian + eggs','Eggs and dairy are okay; no meat or fish.'],['vegan','Vegan','No animal products.'],['mixed','Mixed diet','Meat, fish, eggs, and dairy can be included.']],
  allergyStatus:[['none','None known','This fictional profile has no known food allergies.'],['yes','Yes','Food choices need an individual review.'],['unsure','I’m not sure','Hold food examples until this is checked.']],
  prep:[['10','Up to 10 minutes'],['20','Up to 20 minutes'],['40','Up to 40 minutes'],['flexible','Flexible']],
  obstacle:[['consistency','Staying consistent'],['time','Finding enough time'],['knowledge','Knowing what to do'],['food','Making food choices']]
};
const YOUTH_GOALS = [
  ['active','Build an active routine','Find activities I enjoy and can do consistently.'],
  ['strength','Build strength skills','Focus on learning movement and strength skills.'],
  ['fitness','Improve general fitness','Build confidence and a balanced activity routine.'],
  ['sport','Support my sport','Make activity fit around the sport I enjoy.']
];
const TOPICS=['About you','Your goal','Measurements','Experience','Your time','Equipment','Daily activity','Food choices','Practical needs','Review answers'];
const SAMPLE_PROFILES={
  home:{age:'26',limitations:'none',goal:'muscle',height:'172',weight:'70',experience:'new',days:'3',minutes:'30',equipment:'dumbbells',equipmentOther:'',activity:'sitting',diet:'vegetarian',allergyStatus:'none',allergies:'',avoid:'',prep:'20',budget:'200',obstacle:'consistency'},
  gym:{age:'34',limitations:'none',goal:'strength',height:'180',weight:'82',experience:'regular',days:'4',minutes:'45',equipment:'gym',equipmentOther:'',activity:'mixed',diet:'mixed',allergyStatus:'none',allergies:'',avoid:'',prep:'40',budget:'350',obstacle:'time'},
  six:{age:'28',limitations:'none',goal:'muscle',height:'175',weight:'75',experience:'regular',days:'6',minutes:'45',equipment:'gym',equipmentOther:'',activity:'mixed',diet:'mixed',allergyStatus:'none',allergies:'',avoid:'',prep:'40',budget:'350',obstacle:'consistency'}
};

const $ = id => document.getElementById(id);
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const choiceText = (name,value=answers[name]) => (name==='goal'?goalChoices():CHOICES[name])?.find(item=>item[0]===value)?.[1] || 'Not answered';
const validNumber = (value,min,max) => value!=='' && Number.isFinite(Number(value)) && Number(value)>=min && Number(value)<=max;
const ageIsInRange = () => /^\d+(?:\.0+)?$/.test(String(answers.age).trim()) && validNumber(answers.age,12,110) && Number.isInteger(Number(answers.age));
const isYouth = () => ageIsInRange() && Number(answers.age)<18;
const goalChoices = () => isYouth()?YOUTH_GOALS:CHOICES.goal;
const needsReview = () => answers.limitations==='yes' || answers.limitations==='unsure';
function youthNote() {
  if(!isYouth())return '';
  return `<div class="info-box"><strong>A plan for a growing person.</strong>The 12–17 route needs its own activity and food content, with guardian involvement. This first adult starter library does not produce a youth workout or dieting plan. This preview uses fictional answers only.</div>`;
}
function olderNote() {
  return ageIsInRange() && Number(answers.age)>=65 ? '<div class="info-box"><strong>A different starting point.</strong>The first draft library covers ages 18–64. Ages 65–110 remain accepted, but need a separate approach that accounts for balance, mobility and individual ability. This is a limit of our current library, not a statement that older people cannot exercise.</div>' : '';
}

function choices(name,items,legend,{columns=false,compact=false}={}) {
  return `<fieldset><legend>${escapeHTML(legend)}</legend><div class="${compact?'compact-options':'options'+(columns?' two-col':'')}">${items.map(([value,title,description])=>`<label class="choice"><input type="radio" name="${name}" value="${escapeHTML(value)}" ${answers[name]===value?'checked':''}><span class="choice-indicator" aria-hidden="true"></span><span><span class="choice-title">${escapeHTML(title)}</span>${description?`<span class="choice-description">${escapeHTML(description)}</span>`:''}</span></label>`).join('')}</div></fieldset>`;
}
function numberField(name,label,unit,{min,max,step='1',help='',optional=false}={}) {
  return `<div class="field"><label class="field-label" for="${name}">${escapeHTML(label)}${optional?' <span class="optional">(optional)</span>':''}</label><div class="input-wrap ${name==='age'?'age':''} ${name==='budget'?'budget':''}"><input id="${name}" name="${name}" type="number" inputmode="${step==='1'?'numeric':'decimal'}" ${min!==undefined?`min="${min}"`:''} ${max!==undefined?`max="${max}"`:''} step="${step}" value="${escapeHTML(answers[name])}" autocomplete="off" ${help?`aria-describedby="${name}-help"`:''}><span class="unit">${escapeHTML(unit)}</span></div>${help?`<p class="field-help" id="${name}-help">${escapeHTML(help)}</p>`:''}</div>`;
}
function textField(name,label,placeholder,help='') {
  return `<div class="field"><label class="field-label" for="${name}">${escapeHTML(label)}</label><input class="text-input" type="text" id="${name}" name="${name}" value="${escapeHTML(answers[name])}" maxlength="200" placeholder="${escapeHTML(placeholder)}" autocomplete="off" ${help?`aria-describedby="${name}-help"`:''}>${help?`<p class="field-help" id="${name}-help">${escapeHTML(help)}</p>`:''}</div>`;
}
function heading(title,description) {
  return `<h2 id="question-title" tabindex="-1">${escapeHTML(title)}</h2><p class="step-description">${escapeHTML(description)}</p>`;
}
function reviewSection(title,step,rows,{warning=false,editable=true}={}) {
  return `<section class="review-section ${warning?'review-group-warning':''}"><div class="review-heading"><h3>${escapeHTML(title)}</h3>${editable?`<button type="button" class="edit-button" data-edit="${step}" aria-label="Edit ${escapeHTML(title.toLowerCase())}">Edit</button>`:''}</div><dl>${rows.map(([label,value])=>`<div><dt>${escapeHTML(label)}</dt><dd>${escapeHTML(value)}</dd></div>`).join('')}</dl></section>`;
}
function reviewMarkup(editable=true) {
  return [
    reviewSection('About you',0,[['Age',`${answers.age} years`],['Plan approach',isYouth()?'Separate youth review route':Number(answers.age)>=65?'Separate older-adult review route':'Adult fitness and nutrition'],['Limitations',choiceText('limitations')]],{warning:needsReview(),editable}),
    reviewSection('Your goal',1,[['Main focus',choiceText('goal')]],{editable}),
    reviewSection('Measurements',2,[['Height',`${answers.height} cm`],['Weight',`${answers.weight} kg`]],{editable}),
    reviewSection('Experience',3,[['Current training',choiceText('experience')]],{editable}),
    reviewSection('Your time',4,[['Training days',`${answers.days} per week`],['Session length',`${answers.minutes} minutes`]],{editable}),
    reviewSection('Equipment',5,[['Training setup',choiceText('equipment')],...(answers.equipment==='other'?[['Available equipment',answers.equipmentOther]]:[])],{editable}),
    reviewSection('Daily activity',6,[['Typical day',choiceText('activity')]],{editable}),
    reviewSection('Food choices',7,[['Eating pattern',choiceText('diet')],['Allergy information',choiceText('allergyStatus')],['Allergy details',answers.allergies.trim()||'No details entered'],['Foods to avoid',answers.avoid.trim()||'None entered']],{editable}),
    reviewSection('Practical needs',8,[['Time to prepare a meal',choiceText('prep')],['Daily food budget',answers.budget!==''?`₹${answers.budget}`:'Not specified'],['Biggest difficulty',choiceText('obstacle')]],{editable})
  ].join('');
}
function stepMarkup() {
  switch(currentStep) {
    case 0:return heading('Let’s start with you.','Use a fictional profile for this first preview. There is no need to enter a name or contact details.')+
      numberField('age','Age','years',{min:12,max:110,help:'Enter an age from 12 to 110. Younger people need their own approach to activity and nutrition.'})+
      `<div id="youth-note">${youthNote()}${olderNote()}</div>`+
      choices('limitations',CHOICES.limitations,'Does anything affect the activity you can do?')+
      `<div class="info-box" id="scope-message" ${needsReview()?'':'hidden'}><strong>This profile needs a review.</strong>You can finish the sample questionnaire. A future live service would need to check suitability before offering a standard plan.</div>`;
    case 1:return heading('What is your main goal?',isYouth()?'Choose an activity goal you enjoy. The youth version will focus on skills, confidence, and balanced habits.':'Choose the focus that matters most right now. It will help us decide what the plan should prioritise.')+choices('goal',goalChoices(),'Your main focus');
    case 2:return heading('A little more specific.','Use actual numbers for your fictional profile, so small differences are captured accurately.')+
      `<div class="input-grid">${numberField('height','Height','cm',{min:50,max:300,step:'0.1'})}${numberField('weight','Weight','kg',{min:10,max:500,step:'0.1'})}</div>`+
      `<p class="field-help">Measurements will be used only in the calculations that need them. This preview does not calculate calorie targets.</p>`;
    case 3:return heading('Where are you starting from?','Choose by technique and confidence. If unsure, choose the easier level.')+choices('experience',CHOICES.experience,'Training experience');
    case 4:return heading('Make room for real life.','A useful plan needs to fit the time you actually have.')+
      choices('days',Array.from({length:6},(_,i)=>[String(i+1),String(i+1)]),'Training days per week',{compact:true})+
      choices('minutes',[['20','20 min'],['30','30 min'],['45','45 min'],['60','60 min']],'Time per session',{compact:true});
    case 5:return heading('What can you work with?','Your plan should use equipment you can actually access.')+choices('equipment',CHOICES.equipment,'Your training setup')+
      `<div id="equipment-extra" ${answers.equipment==='other'?'':'hidden'}>${textField('equipmentOther','What equipment is available?','For example: resistance bands and a bench')}</div>`;
    case 6:return heading('What happens outside workouts?','Think about a typical day at work, home, or university.')+choices('activity',CHOICES.activity,'Your usual daily activity');
    case 7:return heading('Food that fits your life.','Start with your usual eating pattern, then add any exclusions for this sample profile.')+
      choices('diet',CHOICES.diet,'Eating pattern',{columns:true})+
      choices('allergyStatus',CHOICES.allergyStatus,'Any known food allergies?')+
      textField('allergies','Allergy details (optional)','For example: peanuts','Use made-up details. Yes, unsure, or any written exclusion will hold meal examples for review.')+
      textField('avoid','Other foods to avoid (optional)','For example: mushrooms');
    case 8:return heading('Let’s make it practical.',isYouth()?'Think about your family’s usual meals. A parent or guardian can help with these answers; the budget is optional.':'Time, budget, and daily habits matter when putting a plan together.')+
      choices('prep',CHOICES.prep,'Time available to prepare one meal',{columns:true})+
      numberField('budget','Approximate daily food budget','₹',{min:0,max:100000,optional:true,help:'For one person, per day. Leave blank if you are not sure.'})+
      choices('obstacle',CHOICES.obstacle,'What is the biggest difficulty?',{columns:true});
    case 9:return heading('Does this sound like you?','Review the sample profile. Use Edit to change an answer before finishing.')+
      youthNote()+olderNote()+
      (needsReview()?`<div class="info-box"><strong>Suitability review flagged.</strong>This profile includes a possible limitation. No exercise or nutrition advice is generated in this preview.</div>`:'')+
      reviewMarkup()+`<p class="review-note">In the paid version, we will add a separate confirmation before creating the one plan included with a purchase. That purchase restriction is not active in this preview.</p>`;
    default:return '';
  }
}
function updateGlance() {
  const fields=[['Goal',answers.goal?choiceText('goal'):'Still to choose'],['Training',answers.days&&answers.minutes?`${answers.days} days · ${answers.minutes} min`:'Your schedule'],['Equipment',answers.equipment?choiceText('equipment'):'Your setup'],['Food',answers.diet?choiceText('diet'):'Your preferences']];
  $('glance-values').innerHTML=fields.map(([label,value])=>`<div><dt>${escapeHTML(label)}</dt><dd>${escapeHTML(value)}</dd></div>`).join('');
}
function render(focus=false) {
  document.body.classList.remove('showing-outline');
  $('sample-menu').hidden=true;
  $('sample-toggle').setAttribute('aria-expanded','false');
  $('form-error').hidden=true;
  $('form-error').textContent='';
  $('step-content').innerHTML=finished?completedMarkup():stepMarkup();
  $('step-count').textContent=finished?'Preview complete':`Step ${currentStep+1} of 10`;
  $('step-topic').textContent=finished?'Sample profile':TOPICS[currentStep];
  $('progress').setAttribute('aria-valuenow',String(finished?10:currentStep+1));
  $('progress-fill').style.width=`${finished?100:(currentStep+1)*10}%`;
  $('back-button').disabled=currentStep===0&&!editSnapshot;
  $('back-button').textContent=editSnapshot?'Cancel edit':'Back';
  $('next-button').textContent=editSnapshot?'Save changes':currentStep===9?'Review my profile':'Continue';
  document.querySelector('.form-actions').hidden=finished;
  updateGlance();
  if(focus){$('question-title').focus({preventScroll:true});$('step-count').scrollIntoView({block:'start',behavior:'auto'});}
}
function errorForStep(step) {
  switch(step) {
    case 0:if(!ageIsInRange())return {name:'age',message:'Enter a whole-number age from 12 to 110.'};if(!answers.limitations)return {name:'limitations',message:'Choose whether this sample profile has a limitation to flag.'};break;
    case 1:if(!goalChoices().some(option=>option[0]===answers.goal))return {name:'goal',message:'Choose a main goal for this age group to continue.'};break;
    case 2:if(!validNumber(answers.height,50,300))return {name:'height',message:'Enter a height between 50 and 300 cm. Check the unit is centimetres.'};if(!validNumber(answers.weight,10,500))return {name:'weight',message:'Enter a weight between 10 and 500 kg. Check the unit is kilograms.'};break;
    case 3:if(!answers.experience)return {name:'experience',message:'Choose the experience level for this profile.'};break;
    case 4:if(!answers.days)return {name:'days',message:'Choose the number of training days.'};if(!answers.minutes)return {name:'minutes',message:'Choose the time available for each session.'};break;
    case 5:if(!answers.equipment)return {name:'equipment',message:'Choose the equipment available.'};if(answers.equipment==='other'&&!answers.equipmentOther.trim())return {name:'equipmentOther',message:'Add a short description of the available equipment.'};break;
    case 6:if(!answers.activity)return {name:'activity',message:'Choose a typical daily activity level.'};break;
    case 7:if(!answers.diet)return {name:'diet',message:'Choose an eating pattern.'};if(!CHOICES.allergyStatus.some(option=>option[0]===answers.allergyStatus))return {name:'allergyStatus',message:'Choose whether this sample profile has any known food allergies.'};break;
    case 8:if(!answers.prep)return {name:'prep',message:'Choose the time available to prepare a meal.'};if(answers.budget!==''&&!validNumber(answers.budget,0,100000))return {name:'budget',message:'Enter a budget from ₹0 to ₹100,000, or leave it blank.'};if(!answers.obstacle)return {name:'obstacle',message:'Choose the biggest difficulty for this profile.'};break;
  }
  return null;
}
function showError(error) {
  $('form-error').textContent=error.message;
  $('form-error').hidden=false;
  const field=document.querySelector(`[name="${error.name}"]`);
  if(field){field.setAttribute('aria-invalid','true');field.focus();}
}
function completedMarkup() {
  return `<div class="complete-intro"><div class="completion-symbol" aria-hidden="true">✓</div><p class="complete-kicker">Your answers, together</p>${heading('Ready to build your draft.','The plan builder combines your answers using our prepared content and rules. You can explore the result or check your profile below.')}</div>`+
    `<div class="completion-note"><strong>Built from your choices.</strong><br>Experience, available time, equipment and food preferences shape the draft. It is a working example for review, not a finished paid plan.</div>`+
    `<div class="completion-actions"><button type="button" id="view-outline" class="primary-button">${window.LEAN_LIVE_CHECKOUT?'Continue to secure ₹99 checkout':window.LEAN_STAGING_ONLY?'Continue to ₹99 TEST checkout':'Build my personalised plan draft'}</button><button type="button" id="edit-profile" class="secondary-button">Review or edit answers</button><button type="button" id="print-profile" class="secondary-button">Print sample answers</button></div>`+
    youthNote()+olderNote()+
    (needsReview()?`<div class="info-box"><strong>Suitability review flagged.</strong>The sample includes a possible health or activity limitation. It would need review before a live plan could be offered.</div>`:'')+
    reviewMarkup(false)+`<button type="button" class="clear-button" id="clear-profile">Start a new sample</button><section class="plan-container" id="inline-plan" aria-label="Personalised plan draft" hidden></section>`;
}

$('intake-form').addEventListener('input',event=>{
  const field=event.target;
  if(!Object.hasOwn(answers,field.name))return;
  answers[field.name]=field.value;
  if(field.name==='age'){
    if(!goalChoices().some(option=>option[0]===answers.goal))answers.goal='';
    if($('youth-note'))$('youth-note').innerHTML=youthNote()+olderNote();
  }
  field.removeAttribute('aria-invalid');
  $('form-error').hidden=true;
  updateGlance();
});
$('intake-form').addEventListener('change',event=>{
  const field=event.target;
  if(Object.hasOwn(answers,field.name))answers[field.name]=field.value;
  if(field.name==='limitations'&&$('scope-message'))$('scope-message').hidden=!needsReview();
  if(field.name==='equipment'&&$('equipment-extra'))$('equipment-extra').hidden=answers.equipment!=='other';
  updateGlance();
});
$('intake-form').addEventListener('submit',event=>{
  event.preventDefault();
  if(finished)return;
  if(currentStep===9){
    for(let i=0;i<9;i++){const issue=errorForStep(i);if(issue){currentStep=i;render(true);showError(issue);return;}}
    finished=true;render(true);return;
  }
  const issue=errorForStep(currentStep);
  if(issue){showError(issue);return;}
  if(editSnapshot){editSnapshot=null;currentStep=9;render(true);return;}
  currentStep++;render(true);
});
$('back-button').addEventListener('click',()=>{
  if(editSnapshot){answers={...editSnapshot};editSnapshot=null;currentStep=9;render(true);return;}
  if(currentStep>0){currentStep--;render(true);}
});
$('sample-toggle').addEventListener('click',()=>{
  $('sample-menu').hidden=!$('sample-menu').hidden;
  $('sample-toggle').setAttribute('aria-expanded',String(!$('sample-menu').hidden));
});
document.addEventListener('keydown',event=>{if(event.key==='Escape'){$('sample-menu').hidden=true;$('sample-toggle').setAttribute('aria-expanded','false');}});
document.addEventListener('click',event=>{
  const sample=event.target.closest('[data-sample]');
  if(sample){answers={...SAMPLE_PROFILES[sample.dataset.sample]};currentStep=9;finished=false;editSnapshot=null;render(true);return;}
  const edit=event.target.closest('[data-edit]');
  if(edit){editSnapshot={...answers};currentStep=Number(edit.dataset.edit);finished=false;render(true);return;}
  if(event.target.closest('#view-outline')){const target=$('inline-plan');target.hidden=false;
    if(window.LEAN_LIVE_CHECKOUT){
      if(window.LeanPurchaseLive && typeof window.LeanPurchaseLive.start==='function'){
        window.LeanPurchaseLive.start(target,{...answers});
      }else{
        target.innerHTML='<h2 tabindex="-1" data-outline-heading>Checkout unavailable</h2><p>No payment was started. Please return to the homepage.</p>';
      }
      document.body.classList.add('showing-outline');
      target.querySelector('[data-outline-heading]').focus({preventScroll:true});
      target.scrollIntoView({block:'start'});
      return;
    }
    if(window.LEAN_STAGING_ONLY){
      if(window.LeanPurchaseTest && typeof window.LeanPurchaseTest.start==='function'){
        window.LeanPurchaseTest.start(target,{...answers});
      } else {
        target.innerHTML='<h2 tabindex="-1" data-outline-heading>Test checkout unavailable</h2><p>Please refresh the staging page. No payment was started.</p>';
      }
      document.body.classList.add('showing-outline');
      target.querySelector('[data-outline-heading]').focus({preventScroll:true});
      target.scrollIntoView({block:'start'});
      return;
    }
    if (window.LeanPlanOutputV1 && typeof window.LeanPlanOutputV1.render==='function') {
      window.LeanPlanOutputV1.render(target,answers,{mode:'profile'});
    } else {
      window.LeanPlanPreview.render(target,answers,{mode:'profile'});
    }document.body.classList.add('showing-outline');target.querySelector('[data-outline-heading]').focus({preventScroll:true});target.scrollIntoView({block:'start'});return;}
  if(event.target.closest('#back-to-profile')){document.body.classList.remove('showing-outline');$('inline-plan').hidden=true;$('question-title').focus({preventScroll:true});$('question-title').scrollIntoView({block:'start'});return;}
  if(event.target.closest('#edit-profile')){currentStep=9;finished=false;editSnapshot=null;render(true);return;}
  if(event.target.closest('#clear-profile')){answers={...EMPTY};currentStep=0;finished=false;editSnapshot=null;render(true);return;}
  if(event.target.closest('#print-profile')){window.print();return;}
  if(!event.target.closest('#sample-menu')&&!event.target.closest('#sample-toggle')){$('sample-menu').hidden=true;$('sample-toggle').setAttribute('aria-expanded','false');}
});
const requestedSample=new URLSearchParams(window.location.search).get('sample');
if(Object.hasOwn(SAMPLE_PROFILES,requestedSample)){answers={...SAMPLE_PROFILES[requestedSample]};currentStep=9;}
render();
