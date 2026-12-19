(function(){
'use strict';
const base=window.LeanPaymentSite?.api;
const $=id=>document.getElementById(id);
let saved=null,busy=false,version=0;
const say=text=>$('status').textContent=text;
function clearResult(){
  version++;
  saved=null;busy=false;$('lookup').disabled=false;
  $('result').hidden=true;$('summary').textContent='';
  $('show-code').checked=false;$('code').type='password';
  say('Enter your private recovery code to find your plan.');
}
function clearPage(){
  $('code').value='';clearResult();
}
$('clear').addEventListener('click',clearPage);
$('show-code').addEventListener('change',()=>{
  $('code').type=$('show-code').checked?'text':'password';
});
$('code').addEventListener('input',()=>{if(saved||busy)clearResult();});
window.addEventListener('pagehide',clearPage);
window.addEventListener('pageshow',e=>{if(e.persisted)clearPage();});
$('restore').addEventListener('submit',async e=>{
  e.preventDefault();if(busy)return;
  clearResult();
  const lookupVersion=version;
  if(!base){say('Recovery is unavailable on this website.');return;}
  const token=$('code').value.trim().toLowerCase();
  if(!/^[a-f0-9]{64}$/.test(token)){
    say('Enter the full 64-character code given after your payment.');return;
  }
  busy=true;$('lookup').disabled=true;say('Looking up your saved plan…');
  try{
    const resp=await fetch(base+'/api/plans/me',{mode:'cors',credentials:'omit',redirect:'error',
      headers:{Authorization:'Bearer '+token},cache:'no-store'});
    const data=await resp.json();
    if(lookupVersion!==version)return;
    if(!resp.ok){
      say(resp.status===401?'Code not recognized. Verify it was copied correctly.':
        'Purchase lookup is temporarily unavailable. Please try again.');
      return;
    }
    if(!Array.isArray(data.plan?.workout?.schedule)||!data.plan?.food)throw Error('Incomplete result');
    saved=data.plan;$('code').value='';
    $('summary').textContent=
      'This purchase contains '+(saved.rulesVersion==='lean-v2-2026-12-draft'?saved.workout.plannedDays:saved.workout.schedule.length)+
      ' planned activity days. Your PDF is ready to re-download.';
    $('result').hidden=false;say('Saved plan found. No new payment was charged.');
  }catch{if(lookupVersion===version)say('Could not connect to the payment service. Please try again later.');}
  finally{if(lookupVersion===version){busy=false;$('lookup').disabled=false;}}
});
$('download').addEventListener('click',()=>{
  if(!saved){say('No saved plan retrieved yet.');return;}
  try{window.LeanPlanPDF.download(saved,'lean-is-law-purchased-plan.pdf');
    say('The same purchased PDF was downloaded.');}
  catch{say('PDF generation unavailable. Your plan remains safely saved.');}
});
})();
