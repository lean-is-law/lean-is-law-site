'use strict';
/* Pages CMS changes /content/site.json in GitHub, Cloudflare publishes it. */
(async function loadSiteContent() {
  try {
    const response = await fetch('/content/site.json', {cache: 'no-store'});
    if (!response.ok) return;
    const data = await response.json();
    if (!data || typeof data !== 'object' || Array.isArray(data)) return;
    // Only apply CSS colours from the two explicit hex-colour fields.
    const colours = [ ['homepage_accent', '--red'], ['questionnaire_accent', '--accent'] ];
    for (const [key, variable] of colours) {
      if (typeof data[key] === 'string' && /^#[0-9a-fA-F]{6}$/.test(data[key])) {
        document.documentElement.style.setProperty(variable, data[key]);
      }
    }
    const safeText = value => typeof value === 'string' ? value.slice(0, 1200) : null;
    document.querySelectorAll('[data-edit]').forEach(node => {
      const key = node.getAttribute('data-edit');
      if (key === 'price_rupees') {
        const price = data[key];
        if (Number.isInteger(price) && price >= 0 && price <= 100000) node.textContent = '₹' + price.toLocaleString('en-IN');
        return;
      }
      const value = safeText(data[key]);
      if (value !== null) node.textContent = value;
    });
    const photo = document.querySelector('[data-edit-image="hero_image"]');
    const photoPath = safeText(data.hero_image);
    // Only website assets: never arbitrary external links or javascript: URLs.
    if (photo && photoPath && /^\/assets\/[a-zA-Z0-9_./-]+\.(png|jpg|jpeg|webp|svg)$/i.test(photoPath) && !photoPath.includes('..')) {
      photo.src = photoPath;
    }
    const alt = safeText(data.hero_image_alt);
    if (photo && alt) photo.alt = alt;
  } catch (error) {
    // Offline testing and network errors preserve the original website copy.
    console.info('Content settings unavailable; showing built-in content.');
  }
})();
