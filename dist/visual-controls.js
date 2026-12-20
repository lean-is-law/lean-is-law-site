'use strict';
/* Optional homepage design controls from Pages CMS. No payment or plan logic is changed. */
(async () => {
  const main = document.querySelector('main#main');
  if (!main) return;
  const names = ['hero', 'principles', 'benefits', 'coaching', 'steps', 'price', 'faq', 'closing'];
  const sections = Object.fromEntries(names.map(name => [name, main.querySelector('[data-layout-section="' + name + '"]')]));
  const safeImage = path => typeof path === 'string' && /^\/assets\/[a-zA-Z0-9_./-]+\.(png|jpe?g|webp|svg)$/i.test(path) && !path.includes('..');

  try {
    const result = await fetch('/content/site.json', {cache: 'no-store'});
    if (!result.ok) return;
    const content = await result.json();
    const design = content && content.design && typeof content.design === 'object' && !Array.isArray(content.design) ? content.design : {};
    const hero = sections.hero;
    const visual = hero && hero.querySelector('.hero-visual');
    const allowed = (value, choices, fallback) => choices.includes(value) ? value : fallback;

    if (hero) {
      const heroLayout = allowed(design.hero_layout, ['standard', 'image-left', 'image-wide', 'text-wide'], 'standard');
      if (heroLayout !== 'standard') hero.classList.add('hero-' + heroLayout);
      if (design.hero_text_alignment === 'center') hero.classList.add('hero-centered-copy');
    }
    if (visual) {
      const focus = allowed(design.hero_image_focus, ['center', 'top', 'bottom'], 'center');
      const size = allowed(design.hero_image_height, ['standard', 'compact', 'tall'], 'standard');
      if (focus !== 'center') visual.classList.add('media-focus-' + focus);
      if (size !== 'standard') visual.classList.add('media-' + size);
    }

    const spacing = allowed(design.section_spacing, ['standard', 'compact', 'airy'], 'standard');
    if (spacing !== 'standard') main.classList.add('home-spacing-' + spacing);

    const visibleKeys = {
      principles: 'show_principles',
      benefits: 'show_benefits',
      coaching: 'show_coaching',
      steps: 'show_steps',
      price: 'show_price',
      faq: 'show_faq',
      closing: 'show_closing'
    };
    for (const [name, key] of Object.entries(visibleKeys)) {
      const section = sections[name];
      if (section && design[key] === false) section.hidden = true;
    }
    const navTargets = {coaching:'coaching.html', benefits:'#the-plan', steps:'#how-it-works', faq:'#questions'};
    for (const [name, href] of Object.entries(navTargets)) {
      if (design[visibleKeys[name]] === false) {
        document.querySelectorAll('.main-nav a[href="' + href + '"]').forEach(link => { link.hidden = true; });
      }
    }

    // Reorder existing intact sections; unknown or duplicate selections are ignored.
    if (Array.isArray(design.section_order) && design.section_order.length) {
      const seen = new Set();
      const order = [...design.section_order, ...names];
      for (const name of order) {
        if (typeof name !== 'string' || seen.has(name) || !sections[name]) continue;
        main.appendChild(sections[name]);
        seen.add(name);
      }
    }

    // Optional images in the three benefits cards; absent images preserve the original icons.
    const features = [...document.querySelectorAll('#the-plan .feature')];
    const imageKeys = ['benefits_training_image', 'benefits_food_image', 'benefits_reason_image'];
    const imageDescriptions = ['Training', 'Meal ideas', 'Personalised plan'];
    features.forEach((feature, index) => {
      const imagePath = design[imageKeys[index]];
      if (!safeImage(imagePath)) return;
      const photo = document.createElement('img');
      photo.className = 'feature-photo';
      photo.src = imagePath;
      photo.alt = imageDescriptions[index] + ' photo';
      photo.loading = 'lazy';
      feature.insertBefore(photo, feature.firstChild);
      feature.classList.add('has-feature-photo');
    });

    if (sections.closing && safeImage(design.closing_background_image)) {
      const background = document.createElement('img');
      background.className = 'closing-background-photo';
      background.src = design.closing_background_image;
      background.alt = '';
      background.setAttribute('aria-hidden', 'true');
      background.loading = 'lazy';
      sections.closing.insertBefore(background, sections.closing.firstChild);
      sections.closing.classList.add('has-background-photo');
    }
  } catch (error) {
    // The homepage keeps its original styling if an optional setting is unavailable.
    console.info('Optional design settings unavailable; showing standard layout.');
  }
})();
