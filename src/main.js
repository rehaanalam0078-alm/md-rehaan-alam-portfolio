import { mountPortfolioPhone } from './portfolio3d.js';
import { mountHeroName3D } from './name3d.js';
import { initGitHubFeed } from './githubService.js';
import { initAppetizeDemos } from './appetizeDemo.js';

document.addEventListener('DOMContentLoaded', () => {
  const yearEl = document.getElementById('current-year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  // Mobile navigation drawer
  const menuBtn = document.getElementById('mobile-menu-btn');
  const drawer = document.getElementById('mobile-nav-drawer');
  if (menuBtn && drawer) {
    menuBtn.addEventListener('click', () => {
      const isHidden = drawer.classList.contains('hidden');
      drawer.classList.toggle('hidden', !isHidden);
      menuBtn.setAttribute('aria-expanded', String(isHidden));
    });
    drawer.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => {
        drawer.classList.add('hidden');
        menuBtn.setAttribute('aria-expanded', 'false');
      });
    });
  }

  // Mount Blender 3D particle name heading
  const nameApp = mountHeroName3D({
    containerEl: document.getElementById('hero-name-3d'),
    fallbackEl: document.getElementById('hero-name-fallback'),
  });

  // Mount existing interactive 3D smartphone into Stitch hero viewport
  const phoneApp = mountPortfolioPhone({
    viewportEl: document.getElementById('phone-3d-viewport'),
    sequenceEl: document.getElementById('hero-sequence'),
    heroIntroEl: document.getElementById('hero-intro-view'),
    detailSlotEl: document.getElementById('component-detail-slot'),
    infoPanelEl: document.getElementById('component-info-panel'),
    compCategoryEl: document.getElementById('comp-category'),
    compNameEl: document.getElementById('comp-name'),
    compDescEl: document.getElementById('comp-desc'),
    compSpecsEl: document.getElementById('comp-specs'),
    compCloseBtnEl: document.getElementById('comp-close-btn'),
    teardownStatusEl: document.getElementById('teardown-status'),
    teardownStageEl: document.getElementById('teardown-stage'),
    teardownPctEl: document.getElementById('teardown-pct'),
    reassembleBtnEl: document.getElementById('reassemble-btn'),
  });

  // Initialize dynamic GitHub repository feed
  initGitHubFeed(document.getElementById('github-activity-feed'));

  // Initialize on-demand Appetize cloud Android demos
  initAppetizeDemos();

  window.addEventListener('beforeunload', () => {
    if (nameApp) nameApp.destroy();
    if (phoneApp) phoneApp.destroy();
  });
});
