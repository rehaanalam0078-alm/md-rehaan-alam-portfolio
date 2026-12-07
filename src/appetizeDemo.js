/**
 * On-demand Appetize cloud Android emulator embeds for portfolio projects.
 * Keeps sessions idle until clicked and unmounts the iframe on close to avoid
 * consuming streaming minutes unnecessarily.
 */

const APPETIZE_BUILDS = {
  fitai: {
    title: 'FitAI — Interactive Android Demo',
    subtitle: 'FitAI · Pixel 7 · Android 14',
    buildId: 'b_ffkqzneoh66i7adfpu3dpcmqtu',
    device: 'pixel7',
    osVersion: '14.0',
  },
  mywallpaper: {
    title: 'My Wallpaper — Interactive Android Demo',
    subtitle: 'com.example.mywallpaper · Pixel 7 · Android 14',
    buildId: 'b_zj562mm22m5ileems7ppx5a5yu',
    device: 'pixel7',
    osVersion: '14.0',
  },
};

function buildEmbedUrl(config) {
  const params = new URLSearchParams({
    device: config.device,
    osVersion: config.osVersion,
    scale: '75',
    autoplay: 'true',
    orientation: 'portrait',
  });
  return `https://appetize.io/embed/${config.buildId}?${params.toString()}`;
}

export function initAppetizeDemos() {
  const modal = document.getElementById('appetize-demo-modal');
  const titleEl = document.getElementById('appetize-modal-title');
  const subtitleEl = document.getElementById('appetize-modal-subtitle');
  const frameHost = document.getElementById('appetize-frame-host');
  const externalLinkEl = document.getElementById('appetize-external-link');
  const closeBtn = document.getElementById('appetize-modal-close');
  const backdrop = document.getElementById('appetize-modal-backdrop');

  if (!modal || !titleEl || !subtitleEl || !frameHost || !externalLinkEl || !closeBtn) {
    return;
  }

  let activeTrigger = null;

  const stopDemo = () => {
    const existingFrame = frameHost.querySelector('iframe');
    if (existingFrame) {
      existingFrame.src = 'about:blank';
      existingFrame.remove();
    }
    frameHost.innerHTML = '';
    modal.classList.add('hidden');
    modal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('overflow-hidden');
    if (activeTrigger) {
      activeTrigger.focus();
      activeTrigger = null;
    }
  };

  const startDemo = (appKey, triggerEl) => {
    const config = APPETIZE_BUILDS[appKey];
    if (!config) return;

    // Ensure any previous session iframe is torn down first.
    const prevFrame = frameHost.querySelector('iframe');
    if (prevFrame) {
      prevFrame.src = 'about:blank';
      prevFrame.remove();
    }

    activeTrigger = triggerEl || null;
    titleEl.textContent = config.title;
    subtitleEl.textContent = config.subtitle;

    const embedUrl = buildEmbedUrl(config);
    externalLinkEl.href = `https://appetize.io/app/${config.buildId}?device=${config.device}&osVersion=${config.osVersion}`;

    const iframe = document.createElement('iframe');
    iframe.src = embedUrl;
    iframe.title = config.title;
    iframe.className = 'w-full h-full border-0 rounded-xs bg-dark-surface';
    iframe.allow = 'clipboard-read; clipboard-write; microphone; camera';
    iframe.loading = 'eager';

    frameHost.innerHTML = '';
    frameHost.appendChild(iframe);

    modal.classList.remove('hidden');
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('overflow-hidden');
    closeBtn.focus();
  };

  document.querySelectorAll('[data-appetize-launch]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const appKey = btn.getAttribute('data-appetize-launch');
      startDemo(appKey, btn);
    });
  });

  closeBtn.addEventListener('click', stopDemo);
  if (backdrop) {
    backdrop.addEventListener('click', stopDemo);
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.classList.contains('hidden')) {
      stopDemo();
    }
  });
}
