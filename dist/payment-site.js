'use strict';
(function(){
  const sites={
    'leanislaw.therealaarkay.workers.dev':'live',
    'leanislaw-staging.therealaarkay.workers.dev':'test'
  };
  const mode=Object.hasOwn(sites,location.hostname)?sites[location.hostname]:null;
  if(mode)window.LeanPaymentSite=Object.freeze({mode,
    api:'https://leanislaw-payments-'+mode+'.therealaarkay.workers.dev'});
})();
