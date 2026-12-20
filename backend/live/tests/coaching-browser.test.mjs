import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {existsSync,readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {times,questions,followUps} from '../coaching.mjs';

const chrome=['/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/usr/lib/chromium/chromium'].find(existsSync);
function exerciseBooking(){
  const q=s=>document.querySelector(s);
  const check=(condition,message)=>{if(!condition)throw Error(message);};
  const fit=()=>check(document.documentElement.scrollWidth<=innerWidth+1,'Horizontal overflow at '+innerWidth);
  try{
    check(innerWidth===Number(window.frameElement.width),'Unexpected viewport');
    q('#times button').click();q('#go').click();
    const quiz=q('#quiz');
    check(!quiz.checkValidity(),'Unanswered form accepted');
    q('[name=q0]').click();q('[name=q1]').click();
    q('[name=q0][value="Get stronger"]').click();
    check(!q('[name=q1]:checked'),'Stale goal preference');
    for(let i=1;i<5;i++)q('[name=q'+i+']').click();
    fit();
    check(quiz.checkValidity()&&[...new FormData(quiz)].length===5,'First part invalid');
    q('#quiz-next').click();
    check(!quiz.checkValidity()&&!q('[name=q5]').closest('fieldset').hidden,'Second part skipped');
    for(let i=5;i<10;i++)q('[name=q'+i+']').click();
    fit();
    q('#change').click();q('#quiz-next').click();
    const answers=[...new FormData(quiz).values()];
    check(answers.length===10&&answers[1]==='Squat','Lost selections');
    q('#quiz-next').click();
    q('.coach-notes summary').click();
    check(!q('#review').hidden&&document.querySelectorAll('#answer-list dd').length===10,'Missing review');
    const ack=q('#acknowledgement'),terms=q('#consent'),pay=q('#pay');
    check(ack.required&&!ack.checked&&!terms.checked&&pay.disabled,'Consent must start empty');
    terms.click();check(pay.disabled,'No acknowledgement');
    ack.click();check(!pay.disabled,'Both accepted');
    ack.click();check(pay.disabled,'Acknowledgement withdrawn');
    fit();
    parent.document.body.textContent='PASS-COACHING';
  }catch(error){parent.document.body.textContent='FAIL-COACHING '+error.message;}
}

test('Chrome validates ten real coaching radios and the answer review on phone and desktop',{skip:!chrome&&!process.env.GITHUB_ACTIONS},()=>{
  assert(chrome);
  const dir=mkdtempSync(join(tmpdir(),'coaching-form-'));
  try{
    const read=name=>readFileSync(new URL('../../../dist/'+name,import.meta.url),'utf8');
    const data={mode:'test',amount:49900,duration:60,currency:'INR',questions,followUps,siteKey:'mock',
      serverNow:Date.now(),slots:times(Date.now())};
    const page=join(dir,'coaching.html');
    const html=read('coaching.html').replace(/<script[^>]*><\/script>|<link[^>]*>/g,'')
      .replace('</head>',()=>'<style>'+['site.css','coaching.css'].map(read).join('\n').replace(/url\([^)]+\)/g,'none')+'</style></head>')
      .replace('</body>',()=>'<script>window.LeanPaymentSite={mode:"test",api:""};window.Razorpay=class{};window.turnstile={render(_,options){options.callback("mock");}};'+
        'window.fetch=async()=>({ok:true,json:async()=>('+JSON.stringify(data)+')});</script>'+
        '<script>'+read('coaching.js')+'</script><script>window.onload='+exerciseBooking.toString()+'</script></body>');
    const doc=html.replaceAll('&','&amp;').replaceAll('"','&quot;');
    for(const width of [320,360,1280]){
      writeFileSync(page,'<!doctype html><html><body><iframe width="'+width+'" height="850" srcdoc="'+doc+'"></iframe></body></html>');
      const output=execFileSync(chrome,['--headless','--disable-background-networking','--no-first-run',
        '--user-data-dir='+join(dir,'profile'),'--hide-scrollbars','--window-size=1400,950',
        '--dump-dom',pathToFileURL(page).href],{encoding:'utf8',timeout:25000,stdio:['ignore','pipe','pipe']});
      assert(output.includes('>PASS-COACHING</body>'),output.slice(-220));
    }
  }finally{rmSync(dir,{recursive:true,force:true});}
});
