'use strict';
(() => {
  const menu = document.querySelector('.menu-toggle');
  const nav = document.getElementById('main-nav');
  if (menu && nav) {
    menu.addEventListener('click', () => {
      const open = menu.getAttribute('aria-expanded') !== 'true';
      menu.setAttribute('aria-expanded', String(open));
      nav.classList.toggle('open', open);
    });
    nav.addEventListener('click', event => {
      if (event.target.closest('a')) {
        menu.setAttribute('aria-expanded', 'false');
        nav.classList.remove('open');
      }
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        menu.setAttribute('aria-expanded', 'false');
        nav.classList.remove('open');
      }
    });
  }
  const profiles = {
    home: {title:'A routine starts at home.', days:'3', minutes:'30', setting:'Home', decisions:['Simple sessions for someone just starting out.','Equipment choices limited to dumbbells.','Vegetarian food examples with short preparation time.']},
    gym: {title:'Make your gym time count.', days:'4', minutes:'45', setting:'Gym', decisions:['A different layout for someone who trains regularly.','Gym access broadens the available equipment.','Mixed-diet examples and more meal-preparation time.']},
    busy: {title:'Make space for a small start.', days:'2', minutes:'20', setting:'Home', decisions:['Shorter sessions to fit a limited weekly schedule.','No gym machines or dumbbells assumed.','Vegan examples with quick preparation in mind.']}
  };
  document.querySelectorAll('[data-profile]').forEach(button => {
    button.addEventListener('click', () => {
      const key = button.dataset.profile;
      const profile = profiles[key];
      if (!profile) return;
      document.querySelectorAll('[data-profile]').forEach(item => {
        item.classList.toggle('active', item === button);
        item.setAttribute('aria-pressed', String(item === button));
      });
      ['title','days','minutes','setting'].forEach(name => {
        const target = document.getElementById('example-' + name);
        if (target) target.textContent = profile[name];
      });
      const list = document.getElementById('example-decisions');
      if (list) list.replaceChildren(...profile.decisions.map(text => {
        const li = document.createElement('li'); li.textContent = text; return li;
      }));
      const link = document.getElementById('example-link');
      if (link) link.setAttribute('href', 'sample-plan.html?profile=' + key);
    });
  });
})();
