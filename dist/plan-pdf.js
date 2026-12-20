'use strict';
/* No-CDN A4 PDF writer. English-text preview; never issues clinical or dietary clearance. */
(function(root,make){
  const api=make();
  if(typeof module==='object'&&module.exports) module.exports=api;
  else root.LeanPlanPDF=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const productTitle='Personalised Workout Plan & Preference-Based Meal Ideas';
  const founderNotice='This PDF is generated automatically from your answers using predefined rules. Rhythm Kumar founded and manages Lean Is Law. He has no formal personal training or nutrition certifications. No independently qualified trainer, dietitian or nutritionist has reviewed the content.';
  function mealNotice(w){
    w.title('Preference-Based Meal Suggestions');
    w.notice('These seven days of ideas are optional. Replace, rearrange or disregard any meal. Suggestions reflect food preferences, exclusions, budget, availability and cooking facilities. Check local availability, prices, ingredients and preparation yourself. No allergy safety is guaranteed.');
    w.lines('This is not a prescribed diet and does not guarantee nutritional adequacy. We do not calculate your calorie, protein, macronutrient or medical nutrition requirements. Your height, weight, BMI and fitness goals do not determine these suggestions. There are no calorie deficits, nutrient targets or prescribed portions.',{size:10,leading:14,after:12});
  }
  const W=595.28,H=841.89,M=45,END=785;
  const black=[31,29,30],red=[207,43,63],gray=[100,94,96],pale=[245,240,241],white=[255,255,255],line=[224,218,220];
  const clean=value=>String(value==null?'':value)
    .replace(/\u20b9/g,'Rs. ').replace(/[–—−]/g,'-')
    .replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"')
    .replace(/\u00d7/g,'x').replace(/\u2022/g,'-').replace(/\u00a0/g,' ')
    .normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^\x20-\x7e]/g,'?');
  const esc=value=>clean(value).replace(/\\/g,'\\\\').replace(/\(/g,'\\(').replace(/\)/g,'\\)');
  const n=value=>Number(value).toFixed(2);
  const rgb=color=>color.map(x=>(x/255).toFixed(3)).join(' ');
  const measure=(text,size)=>{
    let units=0;
    for(const c of clean(text)){
      if(c===' ')units+=.29;
      else if("il.,:;!|'".includes(c))units+=.26;
      else if('mwMW@#%'.includes(c))units+=.87;
      else if(/[A-Z]/.test(c))units+=.69;
      else if(/[0-9]/.test(c))units+=.57;
      else units+=.56;
    }
    return units*size*1.05;
  };
  const wrap=(text,width,size)=>{
    const words=clean(text).split(/\s+/).filter(Boolean),out=[];
    let row='';
    for(let word of words){
      if(measure(word,size)>width){
        if(row){out.push(row);row='';}
        let partial='';
        for(const letter of word){
          if(partial&&measure(partial+letter,size)>width){out.push(partial);partial='';}
          partial+=letter;
        }
        if(partial)out.push(partial);
      }else if(!row||measure(row+' '+word,size)<=width){
        row=row?row+' '+word:word;
      }else{out.push(row);row=word;}
    }
    if(row)out.push(row);
    return out.length?out:[''];
  };
  class Canvas{
    constructor(approved=false,testOrder=null){this.testOrder=testOrder;this.pages=[];this.ops=null;this.y=95;this.approved=approved;}
    box(x,top,width,height,color){
      this.ops.push(rgb(color)+' rg '+[x,H-top-height,width,height].map(n).join(' ')+' re f');
    }
    text(value,x,top,size=10,color=black,bold=false){
      this.ops.push('BT /'+(bold?'F2':'F1')+' '+n(size)+' Tf '+rgb(color)+
        ' rg 1 0 0 1 '+n(x)+' '+n(H-top-size)+' Tm ('+esc(value)+') Tj ET');
    }
    rule(top){
      this.ops.push(rgb(line)+' RG 0.7 w '+n(M)+' '+n(H-top)+
        ' m '+n(W-M)+' '+n(H-top)+' l S');
    }
    page(){
      this.ops=[];this.pages.push(this.ops);
      this.box(0,0,W,7,red);
      this.text('LL',M,29,17,red,true);
      this.text(this.approved?'LEAN IS LAW / PERSONALISED PLAN':'LEAN IS LAW / PERSONAL PLAN PREVIEW',M+33,35,8.5,black,true);
      if(this.testOrder){
        this.box(M,53,W-M*2,24,red);
        this.text('TEST - NOT FOR SALE',M+8,58,11,white,true);
        this.text('Test order '+this.testOrder,M+180,59,9,white);
      }else this.rule(64);
      this.y=86;
      if(this.continuation){this.text(this.continuation,M,this.y,10,red,true);this.y+=22;}
    }
    enough(height=20){
      if(!this.ops||this.y+height>END)this.page();
    }
    space(height=10){this.y+=height;if(this.y>END)this.page();}
    lines(value,{size=10,width=W-M*2,x=M,color=black,bold=false,leading=14,after=0}={}){
      const lines=wrap(value,width,size);
      for(const value of lines){
        this.enough(leading+3);
        this.text(value,x,this.y,size,color,bold);
        this.y+=leading;
      }
      this.y+=after;
    }
    heading(value){
      this.enough(65);
      this.space(12);
      this.text(value,M,this.y,18,black,true);
      this.y+=29;this.rule(this.y);this.y+=18;
    }
    notice(value){
      const data=wrap(value,W-M*2-24,9.3),height=data.length*13+20;
      this.enough(height+16);
      this.box(M,this.y,W-M*2,height,pale);
      let cursor=this.y+10;
      data.forEach(row=>{this.text(row,M+12,cursor,9.3,black);cursor+=13;});
      this.y+=height+15;
    }
    title(value){
      this.enough(38);this.text(value,M,this.y,12.2,black,true);this.y+=20;
    }
    info(label,value){
      this.enough(25);
      this.text(label.toUpperCase(),M,this.y,8.6,gray,true);
      this.lines(value,{size:10,x:M+164,width:W-M*2-164,leading:13,after:5});
    }
    footer(index,total){
      const a=[];
      a.push(rgb(line)+' RG 0.6 w '+n(M)+' 42 m '+n(W-M)+' 42 l S');
      const label=this.approved?'LEAN IS LAW - PERSONALISED PURCHASE':
        this.testOrder?'LEAN IS LAW - TEST COPY':'NOT FOR SALE - PLAN PREVIEW';
      a.push('BT /F1 8 Tf '+rgb(gray)+' rg 1 0 0 1 '+n(M)+' 26 Tm ('+label+') Tj ET');
      a.push('BT /F1 8 Tf '+rgb(gray)+' rg 1 0 0 1 '+n(W-M-61)+' 26 Tm (Page '+index+' / '+total+') Tj ET');
      return a.join('\n')+'\n';
    }
    bytes(){
      if(!this.ops)this.page();
      const streams=this.pages.map((p,i)=>p.join('\n')+'\n'+this.footer(i+1,this.pages.length));
      const objects=['',
        '<< /Type /Catalog /Pages 2 0 R >>',
        '<< /Type /Pages /Kids ['+streams.map((_,i)=>(6+2*i)+' 0 R').join(' ')+'] /Count '+streams.length+' >>',
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'
      ];
      streams.forEach((stream,i)=>{
        const content=5+2*i, page=content+1;
        objects[content]='<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream';
        objects[page]='<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+n(W)+' '+n(H)+
          '] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents '+content+' 0 R >>';
      });
      let pdf='%PDF-1.4\n',offsets=[0];
      for(let id=1;id<objects.length;id++){
        offsets[id]=pdf.length;
        pdf+=id+' 0 obj\n'+objects[id]+'\nendobj\n';
      }
      const start=pdf.length;
      pdf+='xref\n0 '+objects.length+'\n0000000000 65535 f \n';
      for(let id=1;id<objects.length;id++)pdf+=String(offsets[id]).padStart(10,'0')+' 00000 n \n';
      pdf+='trailer\n<< /Root 1 0 R /Size '+objects.length+' >>\nstartxref\n'+start+'\n%%EOF\n';
      return new TextEncoder().encode(pdf);
    }
  }
  const isV2=model=>model?.rulesVersion==='lean-v2-2026-12-draft';
  function eligible(model){
    const p=model&&model.profile;
    if(isV2(model))return Boolean(p&&model.status==='draft'&&p.age>=18&&p.age<65&&p.limitations==='none'&&p.allergyStatus==='none'&&model.workout?.status==='example'&&model.workout.schedule?.length===7&&model.food?.status==='example'&&model.food.days?.length===7&&Array.isArray(model.profileSummary)&&typeof model.details?.suitableForSale==='boolean');
    return Boolean(p&&model.status==='draft'&&
      model.workout&&model.workout.status==='example'&&
      model.food&&model.food.status==='example'&&
      model.details&&typeof model.details.suitableForSale==='boolean'&&
      p.age>=18&&p.age<65&&p.limitations==='none'&&
      p.allergyStatus==='none'&&!p.allergies&&!p.avoid&&p.equipment!=='other');
  }
  function exportDocument(model,{testOrder=model.testOrder,preview=false}={}){
    if(!eligible(model))throw Error('A complete preview PDF is unavailable for this profile. Review is needed.');
    // A test order or a free preview must never carry a purchase label.
    const approved=model.details.suitableForSale===true && !testOrder && !preview;
    if(isV2(model))return exportV2(model,approved,testOrder);
    const w=new Canvas(approved,testOrder),p=model.profile,guide=model.details;
    w.page();
    w.box(M,88,W-M*2,197,black);
    w.text('YOUR WEEK.',M+23,115,35,white,true);
    w.text('YOUR START.',M+23,162,35,white,true);
    w.box(M+23,230,65,4,red);
    w.text(approved?'LEAN IS LAW / PERSONALISED PLAN':'LEAN IS LAW / PLAN PREVIEW',M+23,246,10,white,true);
    w.y=315;
    w.lines(productTitle,{size:19,bold:true,leading:24,after:12});
    w.notice(founderNotice);
    w.notice('Your plan is based on the answers you supplied. Seek professional help for injuries, pain or medical concerns.');
    w.heading('Your starting profile');
    [
      ['Goal',p.goal],['Equipment',p.equipment],['Experience',model.workout.level||p.experience],
      ['Time available',p.days+' days x '+p.minutes+' min'],['Eating pattern',p.diet],
      ['Food preparation',p.prep==='flexible'?'Flexible':p.prep+' min'],
      ['Example budget',p.budget==null?'Not provided':'Rs. '+p.budget+' per day'],
      ['Daily activity',p.activity],['Main obstacle',p.obstacle]
    ].forEach(pair=>w.info(pair[0],String(pair[1])));
    w.space(12);
    w.lines('Age, height and weight are recorded but are not used here to invent medical suitability, calories or serving sizes.',{size:9.3,leading:14});
    w.page();
    w.heading('01 / Workout calendar');
    // Older saved plans include editorial notes. Omit those only when printing.
    const guidance=model.workout.guidance;
    w.lines(guidance?.replace(' This schedule needs professional review before customer use.',''),
      {size:9.8,leading:14,after:15});
    model.workout.schedule.forEach(day=>{
      w.enough(33);
      w.text(day.day,M,w.y,10,black,true);
      w.text(day.title,M+134,w.y,10,day.kind==='recovery'?gray:red,true);
      w.y+=22;w.rule(w.y);w.y+=10;
    });
    if(guide.exerciseGuidance){
      w.notice(guide.exerciseGuidance.warmup);
      w.lines(guide.exerciseGuidance.startingLevel,{size:9.7,leading:14,after:7});
    }
    w.heading('02 / Session-by-session instructions');
    model.workout.schedule.forEach(day=>{
      w.enough(85);
      w.title(day.day.toUpperCase()+' / '+day.title);
      if(day.kind==='recovery'){
        w.lines(day.activityOption||'Gentle movement or full rest.',{size:9.7,leading:14,after:7});
        w.lines('This is not another intense workout.',{size:9.2,color:gray,after:15});
        w.rule(w.y);w.y+=13;
        return;
      }
      w.lines('Focus: '+day.focus,{size:9.3,leading:14,after:4});
      w.lines('Warm-up '+day.warmUpMinutes+' min; up to '+day.availableMinutes+
        ' min available.',{size:9.3,color:gray,after:11});
      day.exercises.forEach((ex,i)=>{
        w.enough(model.workout.level?115:65);
        w.lines((i+1)+'. '+ex.name,{size:10.7,bold:true,leading:15,after:3});
        w.lines(ex.sets+' sets x '+ex.repetitions+'; '+ex.restSeconds+
          ' sec rest.',{size:9.4,color:red,leading:13,after:3});
        if(ex.technique)w.lines('How: '+ex.technique,{size:9.1,leading:13,after:3});
        if(model.workout.level&&ex.note)w.lines(ex.note,{size:9.1,leading:13,after:3});
        if(ex.easier)w.lines('Easier option: '+ex.easier,{size:9,color:gray,leading:13,after:9});
      });
      w.rule(w.y);w.y+=14;
    });
    if(guide.exerciseGuidance){
      w.heading('03 / Practice and progression');
      w.notice(guide.exerciseGuidance.effort);
      const progress=guide.exerciseGuidance.progress;
      w.lines(progress?.replace('as draft examples','as starting points'),
        {size:9.8,leading:14,after:10});
    }
    if(guide.weeks&&guide.weeks.length){
      w.heading('04 / Four-week outline');
      guide.weeks.forEach(week=>{
        w.enough(55);
        w.title(week.title);
        w.lines(week.action,{size:9.6,leading:14,after:11});
      });
    }
    w.page();
    w.heading('05 / Seven days of meal ideas');
    mealNotice(w);
    model.food.days.forEach(day=>{
      w.enough(100);
      w.title(day.day.toUpperCase());
      [
        ['BREAKFAST',day.breakfast],['LUNCH',day.lunch],['DINNER',day.dinner]
      ].forEach(pair=>{
        w.enough(24);
        w.text(pair[0],M+5,w.y,8.4,gray,true);
        w.lines(pair[1],{x:M+105,width:W-2*M-108,size:9.7,leading:14,after:4});
      });
      w.space(8);w.rule(w.y);w.y+=13;
    });
    if(guide.foodGuidance){
      w.heading('06 / Food and preparation guide');
      const d=guide.foodGuidance;
      [
        ['Variety',d.variety],['Protein-containing foods',d.protein],
        ['Shopping basics',d.staples],['Possible swaps',d.swaps],
        ['Preparation approach',d.prep],['Budget assumptions',d.budget],
        ['Your choice','Use only the ideas that work for you.'],['Food safety',d.foodSafety]
      ].forEach(pair=>{
        w.enough(52);w.title(pair[0]);
        w.lines(pair[1],{size:9.7,leading:14,after:10});
      });
      w.notice(d.warning?.replace(' The menus need dietitian review before a paid launch.',''));
    }
    if(model.habit){
      w.heading('07 / Your consistency checklist');
      w.lines(model.habit.dailyContext,{size:10,after:12});
      model.habit.actions.forEach((value,i)=>
        w.lines((i+1)+'. '+value,{size:9.8,leading:14,after:8}));
    }
    w.enough(160);
    w.heading('How to use this plan');
    if(guide.boundaries)w.lines(guide.boundaries.replace(/^Demo only\. /,''),
      {size:10,leading:14,after:10});
    w.lines('Start with the workout calendar and check the instructions before each session. Use the meal ideas as examples. Do not train through pain or use this plan as a substitute for medical care.',{size:9.7,leading:14,after:11});
    if(approved)w.lines('For help with your verified purchase, see the support and refund information on the Lean is Law website.',{size:9.7,leading:14});
    return w.bytes();
  }

  function exportV2(model,approved,testOrder){
    const w=new Canvas(approved,testOrder);
    const list=items=>(items||[]).join(', ');
    const equipmentLabels={dumbbells:'Dumbbell(s)',wall:'Wall',chair:'Stable chair',bench:'Bench',bands:'Resistance band',kettlebell:'Kettlebell',chestPress:'Chest press machine',latPulldown:'Lat pulldown machine',seatedRow:'Seated row machine',legPress:'Leg press machine',legExtension:'Leg extension machine',legCurl:'Leg curl machine',treadmill:'Treadmill',bike:'Stationary bike',elliptical:'Elliptical',rower:'Rowing machine',stairs:'Stair machine',rope:'Jump rope'};
    const equip=items=>list((items||[]).map(e=>equipmentLabels[e]||e))||'None';
    const phase=(title,minutes,items)=>{
      w.enough(54);w.title(title+' | '+minutes+' min');
      for(const item of items){
        w.enough(48);
        w.lines(item.name+' ('+item.minutes+' min)',{bold:true,size:9.8,leading:12,after:2});
        w.lines(item.instructions,{size:9.3,leading:12,after:4});
      }
    };
    w.page();w.box(M,88,W-M*2,182,black);
    w.text('YOUR WEEK.',M+23,113,35,white,true);
    w.text('YOUR ROUTINE.',M+23,160,31,white,true);
    w.box(M+23,219,67,4,red);
    w.text('LEAN IS LAW / '+(approved?'PERSONALISED WORKOUT PLAN':'V2 DEVELOPMENT PREVIEW'),M+23,237,9.5,white,true);
    w.y=296;
    w.lines(productTitle,{size:19,bold:true,leading:24,after:10});
    w.notice(founderNotice);
    w.notice(approved?'Your plan is based on your confirmed answers. It is general exercise and meal guidance, not an individual medical or dietetic assessment.':'Preview for review only. This educational example provides no medical clearance.');
    w.heading('Your starting profile');
    for(const group of model.profileSummary){
      w.enough(70);
      w.title(group.title);
      for(const row of group.rows)w.info(row[0],row[1]);
      w.space(8);
    }
    w.lines('Your saved plan excludes optional height and weight. No body targets, calorie prescription or lifting loads are calculated.',{size:9.4,color:gray,leading:13});
    w.page();w.heading('01 / Your seven-day calendar');
    w.lines(model.workout.guidance,{size:10,leading:14,after:16});
    for(const day of model.workout.schedule){
      w.enough(48);
      w.text(day.day,M,w.y,11,black,true);
      w.lines(day.title+(day.availableMinutes?' | '+day.availableMinutes+' min total':''),{x:M+130,width:W-M*2-130,color:day.kind==='training'?red:gray,bold:true,size:10.2,leading:15,after:4});
      if(day.kind!=='training')w.lines(day.activityOption,{x:M+130,width:W-M*2-130,size:9.2,color:gray,leading:13,after:4});
      w.rule(w.y);w.y+=10;
    }
    w.notice('Times include warm-up, exercises, rest, transitions and cool-down. Finish earlier if needed. Do not make up a missed session by doubling the next one.');
    w.heading('02 / How to use the sessions');
    w.lines(model.details.exerciseGuidance.startingLevel,{size:10,leading:14,after:10});
    w.lines(model.details.exerciseGuidance.effort,{size:10,leading:14,after:10});
    for(const day of model.workout.schedule.filter(d=>d.kind==='training')){
      w.continuation=null;w.page();w.continuation=day.day.toUpperCase()+' / SESSION CONTINUED';w.lines(day.day.toUpperCase(),{size:11,color:red,bold:true,leading:17});
      w.lines(day.title,{size:24,bold:true,leading:29,after:7});
      w.notice(day.availableMinutes+' min total | Warm-up '+day.warmUpMinutes+' min | Main '+day.mainMinutes+' min | Cool-down '+day.coolDownMinutes+' min');
      phase('A / Pre-workout warm-up',day.warmUpMinutes,day.warmup);
      w.space(5);w.title('B / Main workout');
      w.lines('Each block includes practice, rest and transitions. Use a comfortable pace and finish early if required.',{size:9.2,color:gray,leading:13,after:9});
      for(const [i,ex] of day.exercises.entries()){
        w.enough(70);
        w.lines((i+1)+'. '+ex.name,{size:11,bold:true,leading:15,after:3});
        w.lines(ex.blockMinutes+' min block | '+ex.sets+' set'+(ex.sets===1?'':'s')+' | '+ex.repetitions+(ex.restSeconds?' | '+ex.restSeconds+' sec rest':''),{size:9.4,color:red,leading:13,after:3});
        w.lines('Equipment: '+equip(ex.requires)+' | '+(ex.position==='floor'?'Floor-based':'No floor work'),{size:9.2,color:gray,leading:13,after:3});
        w.lines('How: '+ex.technique,{size:9.3,leading:13,after:3});
        if(ex.alternative)w.lines('Compatible alternative: '+ex.alternative.name+' (equipment: '+equip(ex.alternative.requires)+'). '+ex.alternative.technique,{size:9.1,color:gray,leading:12,after:3});
        w.rule(w.y);w.y+=7;
      }
      phase('C / Post-workout cool-down',day.coolDownMinutes,day.cooldown);
    }
    w.continuation=null;w.page();w.heading('03 / Progress & recovery');
    w.lines(model.details.exerciseGuidance.progress,{size:10,leading:14,after:12});
    w.notice(model.details.exerciseGuidance.effort);
    w.title('Your practical priorities');
    w.lines(model.habit.dailyContext,{size:10,leading:14,after:7});
    for(const action of model.habit.actions)w.lines('- '+action,{size:10,leading:14,after:8});
    w.page();w.heading('04 / Seven days of meal ideas');
    mealNotice(w);
    w.notice(model.food.guidance);
    w.title('Ingredient reference');
    w.lines(list(model.food.shopping),{size:10,leading:14,after:13});
    for(const d of model.food.days){
      w.continuation=null;w.page();
      w.heading(d.day+' / Meal ideas');w.continuation=d.day.toUpperCase()+' / MEAL IDEAS CONTINUED';
      for(const [slot,m] of Object.entries(d.meals)){
        w.enough(75);
        w.lines(slot.toUpperCase(),{size:9.4,color:red,bold:true,leading:14,after:2});
        w.lines(m.name,{size:12.4,bold:true,leading:16,after:4});
        w.lines('Ingredients: '+list(m.ingredients)+'.',{size:10.5,color:gray,leading:14,after:4});
        w.lines(m.source+(m.minutes?' | approx. '+m.minutes+' min for the described preparation':'')+'. '+m.method,{size:10.5,leading:14,after:15});
      }
      w.rule(w.y);w.y+=12;
    }
    w.continuation=null;w.page();w.heading('05 / Preparation & substitutions');
    w.notice('Check actual ingredients, preparation conditions and availability. These alternatives respect listed non-medical preferences; they are not allergy clearance, fixed portions or restricted eating plans.');
    w.title('Compatible alternative meal ideas');
    for(const m of model.food.swaps){
      w.enough(80);w.lines(m.name,{size:10.7,bold:true,leading:14,after:4});
      w.lines('Ingredients: '+list(m.ingredients)+'. '+m.method,{size:9.3,leading:13,after:10});
    }
    w.notice('Check ingredients and preparation. Speak with a qualified professional about medical needs, allergies or individual dietary requirements.');
    if(approved)w.lines('For help with your verified purchase, see the support and refund information on the Lean Is Law website.',{size:9.7,leading:13});
    return w.bytes();
  }

  function download(model,filename='lean-is-law-plan-preview.pdf',options){
    const bytes=exportDocument(model,options);
    if(typeof Blob==='undefined'||typeof URL==='undefined'||!URL.createObjectURL)
      throw Error('Your browser does not support direct PDF downloads.');
    const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
    const anchor=document.createElement('a');
    anchor.href=url;anchor.download=filename;anchor.style.display='none';
    document.body.appendChild(anchor);
    try{anchor.click();}finally{
      anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
    }
    return {filename,bytes:bytes.length};
  }
  return Object.freeze({eligible,exportDocument,download});
});
