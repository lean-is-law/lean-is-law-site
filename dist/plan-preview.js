'use strict';
// Presentation only: the shared engine chooses the draft; no AI or external service.
(() => {
  const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const profiles = Object.freeze({
    home:Object.freeze({age:'26',limitations:'none',goal:'muscle',height:'172',weight:'70',experience:'new',days:'3',minutes:'30',equipment:'dumbbells',equipmentOther:'',activity:'sitting',diet:'vegetarian',allergyStatus:'none',allergies:'',avoid:'',prep:'20',budget:'200',obstacle:'consistency'}),
    gym:Object.freeze({age:'34',limitations:'none',goal:'strength',height:'180',weight:'82',experience:'regular',days:'4',minutes:'45',equipment:'gym',equipmentOther:'',activity:'mixed',diet:'mixed',allergyStatus:'none',allergies:'',avoid:'',prep:'40',budget:'350',obstacle:'time'}),
    busy:Object.freeze({age:'29',limitations:'none',goal:'fitness',height:'165',weight:'62',experience:'some',days:'2',minutes:'20',equipment:'bodyweight',equipmentOther:'',activity:'standing',diet:'vegan',allergyStatus:'none',allergies:'',avoid:'',prep:'10',budget:'180',obstacle:'time'})
  });
  const fieldNames = {age:'Age',limitations:'Activity limitations',goal:'Main goal',height:'Height',weight:'Weight',experience:'Training experience',days:'Available days',minutes:'Session length',equipment:'Equipment',equipmentOther:'Other equipment',activity:'Everyday activity',diet:'Eating pattern',allergyStatus:'Allergy information',allergies:'Allergy details',avoid:'Food exclusions',prep:'Preparation time',budget:'Food budget',obstacle:'Main difficulty'};
  const coverageNames = {used:'Used in the draft',recorded:'Recorded',review:'Needs review'};
  const factsMarkup = facts => '<dl class="plan-facts">' + facts.map(item => '<div><dt>'+escape(item.label)+'</dt><dd>'+escape(item.value)+'</dd></div>').join('')+'</dl>';
  function notice(title,body) {
    return '<section class="notice-block"><h3>'+escape(title)+'</h3><p>'+escape(body)+'</p></section>';
  }
  function sessionMarkup(session) {
    return '<article class="builder-session"><header><span class="session-day">'+escape(session.day)+'</span><div><h4>'+escape(session.title)+'</h4><p>'+escape(session.focus)+'</p></div><span class="session-length">'+escape(session.minutes)+' min available</span></header>'+
      '<ul class="session-blocks" aria-label="Illustrative time allocation">'+session.blocks.map(block=>'<li><strong>'+escape(block.minutes)+' min</strong><span>'+escape(block.label)+'</span></li>').join('')+'</ul>'+
      '<details class="movement-details"><summary>Explore the movement examples</summary><ul>'+session.movements.map(item=>'<li><strong>'+escape(item.category)+'</strong><span>'+escape(item.example)+'</span><small>'+escape(item.note)+'</small></li>').join('')+'</ul></details></article>';
  }
  function coverageMarkup(m) {
    return '<details class="answer-coverage"><summary>How every answer was used</summary><p>Some answers select content. Others are recorded for checks that are still to be developed.</p><dl>'+m.coverage.map(item=>'<div><dt>'+escape(fieldNames[item.field]||item.label)+'<span class="coverage-status">'+escape(coverageNames[item.status]||item.status)+'</span></dt><dd>'+escape(item.detail)+'</dd></div>').join('')+'</dl></details>';
  }
  function actionsMarkup(mode) {
    return '<div class="plan-actions"><button class="button dark-button" type="button" data-plan-download>Download this draft</button><button class="button outline-button" type="button" data-plan-print>Print / save PDF</button>'+
      (mode==='profile'?'<button class="button outline-button" type="button" id="back-to-profile">Back to my answers</button>':'<a class="button outline-button" href="start.html">Try your own profile</a>')+
      '</div><p class="download-status" role="status" aria-live="polite"></p>';
  }
  function markup(m,mode) {
    if (m.status==='invalid') {
      return '<section class="notice-block"><h2 tabindex="-1" data-outline-heading>Check the profile first.</h2><p>The builder needs valid answers before it can make a draft.</p><ul>'+m.errors.map(item=>'<li>'+escape(item.message)+'</li>').join('')+'</ul></section>'+
        (mode==='profile'?'<button class="button outline-button" type="button" id="back-to-profile">Back to my answers</button>':'<a class="button" href="start.html">Open the questionnaire</a>');
    }
    const a=m.profile;
    let html='<div class="plan-notice"><strong>Personalised plan draft</strong>Built from prepared content and your answers. This is a working draft for review, not a finished exercise or food plan.</div>';
    html+='<header class="plan-heading"><p class="eyebrow">LEAN IS LAW / YOUR STARTING POINT</p><h2 tabindex="-1" data-outline-heading>'+escape(m.title)+'</h2><p>'+escape(m.summary)+'</p><div class="plan-meta"><span>'+escape(window.LeanPlanEngine.labels.goal[a.goal])+'</span><span>Age '+escape(a.age)+'</span><span>'+escape(a.height)+' cm · '+escape(a.weight)+' kg</span></div></header>';
    html+=factsMarkup(m.facts);
    if(m.status==='review') {
      html+=m.reviewReasons.map(reason=>notice(reason.title,reason.body)).join('');
      html+='<p class="plan-boundary">No automatic exercise or meal draft is supplied for this profile. This preview does not send a review request to anyone.</p>';
    } else {
      html+='<section class="plan-block"><h3>Why this starting point fits your answers</h3><ul class="decision-list">'+m.decisions.filter(item=>!['measurements','budget','obstacle'].includes(item.id)).map(item=>'<li><strong>'+escape(item.title)+'</strong>'+escape(item.body)+'</li>').join('')+'</ul></section>';
      if(m.training.status==='review') {
        html+=notice('Your equipment needs a closer look.',m.training.notice);
      } else {
        html+='<section class="plan-block"><div class="builder-section-heading"><div><p class="eyebrow red">YOUR STARTING WEEK</p><h3>'+escape(m.training.layout)+'</h3></div><span class="builder-count">'+escape(m.training.plannedDays)+' draft sessions</span></div><p>'+escape(m.training.description)+' Days are illustrative and can move.</p><div class="training-outline">'+m.sessions.map(sessionMarkup).join('')+'</div><p class="plan-boundary">'+escape(m.training.notice)+'</p></section>';
      }
      html+='<section class="plan-block"><p class="eyebrow red">FOOD THAT FITS YOUR PREFERENCES</p><h3>Everyday meal starting points</h3>';
      if(m.food.status==='review') html+=notice('Food choices need review.',m.food.notice);
      else html+='<p>'+escape(m.food.notice)+'</p><div class="nutrition-grid">'+m.food.meals.map(meal=>'<article class="meal-card"><small>'+escape(meal.slot)+'</small><h4>'+escape(meal.title)+'</h4><p>'+escape(meal.description)+'</p><p class="meal-ingredients"><strong>Example ingredients</strong> '+meal.ingredients.map(escape).join(', ')+'.</p><p class="meal-prep">'+escape(meal.prepNote)+'</p></article>').join('')+'</div>';
      html+='</section>';
      const budget=m.decisions.find(item=>item.id==='budget');
      if(budget)html+='<p class="plan-boundary"><strong>'+escape(budget.title)+'.</strong> '+escape(budget.body)+'</p>';
      if(m.habit)html+='<section class="plan-block habit-block"><h3>'+escape(m.habit.title)+'</h3><p>'+escape(m.habit.body)+'</p></section>';
    }
    html+=coverageMarkup(m);
    html+='<section class="draft-next"><h3>Before this becomes a finished plan</h3><ul>'+m.notices.map(note=>'<li>'+escape(note)+'</li>').join('')+'</ul></section>';
    html+='<p class="plan-boundary">Answers stay in this page. Refreshing the questionnaire clears them. Downloading creates a copy on your device.</p>';
    return html+actionsMarkup(mode);
  }
  function asText(m) {
    const a=m.profile;
    const lines=['LEAN IS LAW','PERSONALISED PLAN DRAFT','Prepared content and rules — no AI generation.','Draft for review, not a finished exercise or food plan.','Builder version: '+m.rulesVersion,'',m.title,m.summary,''];
    if(!a)return lines.concat(m.errors.map(item=>item.message)).join('\n');
    lines.push('PROFILE',...Object.keys(a).map(key=>(fieldNames[key]||key)+': '+(a[key]===null||a[key]===''?'Not supplied':a[key])),'');
    if(m.status==='review')lines.push('REVIEW ROUTE',...m.reviewReasons.map(item=>item.title+' '+item.body),'No automatic exercise or food plan is supplied. No review request has been sent.','');
    else {
      lines.push('WHY THESE CHOICES',...m.decisions.map(item=>item.title+': '+item.body),'');
      lines.push('DRAFT TRAINING STRUCTURE',m.training.description,m.training.notice,'');
      m.sessions.forEach(session=>{
        lines.push(session.day+' — '+session.title+' — '+session.minutes+' minutes available',session.focus,...session.blocks.map(block=>block.minutes+' min: '+block.label),'Movement examples:',...session.movements.map(item=>item.category+': '+item.example+'. '+item.note),'');
      });
      lines.push('FOOD STARTING POINTS',m.food.notice,'');
      m.food.meals.forEach(meal=>lines.push(meal.slot+': '+meal.title,meal.description,'Example ingredients: '+meal.ingredients.join(', ')+'.',meal.prepNote,''));
      if(m.habit)lines.push(m.habit.title,m.habit.body,'');
    }
    lines.push('HOW EACH ANSWER WAS USED',...m.coverage.map(item=>(fieldNames[item.field]||item.label)+' ['+(coverageNames[item.status]||item.status)+']: '+item.detail),'','BEFORE CUSTOMER USE',...m.notices,'','Refresh clears the in-page answers. This file stays on your device until you delete it.');
    return lines.join('\n');
  }
  const states=new WeakMap();
  let printDetails=[];
  window.addEventListener('beforeprint',()=>{
    printDetails=Array.from(document.querySelectorAll('.plan-container details')).map(element=>({element,open:element.open}));
    printDetails.forEach(item=>{item.element.open=true;});
  });
  window.addEventListener('afterprint',()=>{
    printDetails.forEach(item=>{item.element.open=item.open;});printDetails=[];
  });
  function render(container,profile,options={}) {
    if(!container)return;
    const model=window.LeanPlanEngine.build(profile);
    states.set(container,model);
    container.innerHTML=markup(model,options.mode);
    if(!container.dataset.planBound) {
      container.dataset.planBound='true';
      container.addEventListener('click',event=>{
        if(event.target.closest('[data-plan-print]'))window.print();
        if(event.target.closest('[data-plan-download]')) {
          const blob=new Blob([asText(states.get(container))],{type:'text/plain;charset=utf-8'});
          const url=URL.createObjectURL(blob);
          const link=document.createElement('a');
          link.href=url;link.download='lean-is-law-plan-draft.txt';document.body.appendChild(link);link.click();link.remove();
          setTimeout(()=>URL.revokeObjectURL(url),1000);
          const status=container.querySelector('.download-status');
          if(status)status.textContent='Your personalised draft is ready to save as a text file.';
        }
      });
    }
  }
  window.LeanPlanPreview=Object.freeze({profiles,render});
})();
