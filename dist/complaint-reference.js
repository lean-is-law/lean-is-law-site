(function(){
  'use strict';
  const tools=document.getElementById('complaint-tools');
  const email=document.getElementById('complaint-email');
  const label=document.getElementById('complaint-id');
  if(!tools||!email||!label||!globalThis.crypto?.getRandomValues)return;
  // A reference to quote to support, never proof of identity or a payment.
  const bytes=crypto.getRandomValues(new Uint8Array(8));
  const code=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('').toUpperCase();
  const id='LL-'+code.match(/.{4}/g).join('-');
  label.textContent=id;
  email.href='mailto:therealaarkay@gmail.com?subject='+encodeURIComponent('Lean is Law complaint '+id);
  tools.hidden=false;
})();
