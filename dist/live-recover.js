(function(){
'use strict';
const base=window.LeanPaymentSite?.api;
const $=id=>document.getElementById(id);
let saved=null,busy=false;
const say=text=>$('status').textContent=text;
$('restore').addEventListener('submit',async e=>{
  e.preventDefault();if(busy)return;
  if(!base){say('Recovery is unavailable on this website.');return;}
  const token=$('code').value.trim().toLowerCase();
  if(!/^[a-f0-9]{64}$/.test(token)){
    say('Enter the full 64-character code given after your payment.');return;
  }
  saved=null;$('result').hidden=true;busy=true;$('lookup').disabled=true;
  try{
    const resp=await fetch(base+'/api/plans/me',{mode:'cors',credentials:'omit',
      headers:{Authorization:'Bearer '+token},cache:'no-store'});
    const data=await resp.json();
    if(!resp.ok){
      say(resp.status===401?'Code not recognized. Verify it was copied correctly.':
        'Purchase lookup is temporarily unavailable. Please try again.');
      return;
    }
    if(!data.plan?.workout || !data.plan?.food)throw Error('Incomplete result');
    saved=data.plan;$('code').value='';
    $('summary').textContent=
      'This purchase contains '+saved.workout.schedule.length+
      ' planned activity days. Your PDF is ready to re-download.';
    $('result').hidden=false;say('Saved plan found. No new payment was charged.');
  }catch{say('Could not connect to the payment service. Please try again later.');}
  finally{busy=false;$('lookup').disabled=false;}
});
$('download').addEventListener('click',()=>{
  if(!saved){say('No saved plan retrieved yet.');return;}
  try{window.LeanPlanPDF.download(saved,'lean-is-law-purchased-plan.pdf');
    say('The same purchased PDF was downloaded.');}
  catch{say('PDF generation unavailable. Your plan remains safely saved.');}
});
})();
