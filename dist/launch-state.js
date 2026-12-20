'use strict';
window.LeanLaunchReady=(async function(){
  const site=window.LeanPaymentSite;
  if(!site)return false;
  try{
    const response=await fetch(site.api+'/api/status',{cache:'no-store',credentials:'omit',
      signal:AbortSignal.timeout(5000)});
    if(!response.ok)return false;
    const status=await response.json();
    if(status.checkoutReady!==true||status.mode!==site.mode)return false;
    for(const link of document.querySelectorAll('a[href="start.html"],a[href="/start.html"]'))
      link.href='/live-checkout.html';
    const price=document.querySelector('[data-pricing-checkout]');
    if(price)price.hidden=false;
    const info=document.querySelector('.preview-bar');
    if(info)info.textContent=site.mode==='test'?'TEST MODE: no real money':'Workout PDF & optional meal ideas · ₹99   /   1-on-1 coaching · ₹499';
    const availability=document.querySelector('[data-checkout-availability]');
    if(availability)availability.hidden=true;
    const offer=document.querySelector('.offer-note');
    if(offer)offer.textContent='Includes your PDF download, emailed copy and private recovery code.';
    return true;
  }catch{return false;}
})();
