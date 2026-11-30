// Reads /api/config and shows the "Sarvam key not set" banner when needed.
// Any failure (offline, old server) just means basic voice: never crash.
(() => {
  const banner = document.getElementById('voice-banner');
  if (!banner) return;

  function label() {
    const lang = isReadyLang(document.documentElement.lang) ? document.documentElement.lang : 'en';
    banner.textContent = t(lang, 'sarvam_not_set');
  }

  function show() {
    label();
    banner.hidden = false;
    // Keep the banner in the current screen language.
    new MutationObserver(label).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  }

  fetch('/api/config', { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : {}))
    .catch(() => ({}))
    .then((cfg) => {
      window.APP_CONFIG = { sarvamKeySet: !!(cfg && cfg.sarvamKeySet) };
      if (!window.APP_CONFIG.sarvamKeySet) show();
    });
})();
