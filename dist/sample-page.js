'use strict';
(() => {
  const view = document.getElementById('sample-plan');
  const params = new URLSearchParams(window.location.search);
  const initial = params.get('profile');
  function show(key) {
    const profile = window.LeanPlanPreview.profiles[key];
    if(!profile)return;
    document.querySelectorAll('[data-example]').forEach(button => {
      const active=button.dataset.example===key;
      button.classList.toggle('active',active);
      button.setAttribute('aria-pressed',String(active));
    });
    window.LeanPlanPreview.render(view,profile);
  }
  document.querySelectorAll('[data-example]').forEach(button=>button.addEventListener('click',()=>show(button.dataset.example)));
  show(Object.hasOwn(window.LeanPlanPreview.profiles,initial)?initial:'home');
})();
