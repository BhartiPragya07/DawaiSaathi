// App entry: setup if nothing is saved yet, otherwise the saved setup.
(() => {
  const root = document.getElementById('app');

  function showSaved(setup) {
    const lang = isReadyLang(setup.screenLang) ? setup.screenLang : 'en';
    const T = (k, v) => t(lang, k, v);
    document.documentElement.lang = lang;
    document.title = T('app_title');
    root.innerHTML = '';
    const el = document.createElement('div');
    el.className = 'screen saved';
    el.innerHTML = `
      <header class="topbar">
        <div>
          <h1>${T('app_title')}</h1>
          <p class="muted">${T('setup_title')}</p>
        </div>
      </header>
      <main class="content">
        <div class="banner success" role="status">
          <strong>✓ ${T('saved_title')}</strong>
          <span>${T('saved_body')}</span>
        </div>
        ${Setup.summaryHtml(setup, lang, true)}
      </main>
      <nav class="bottom-nav">
        <button type="button" class="btn ghost danger" data-act="erase">${T('erase_setup')}</button>
        <button type="button" class="btn primary" data-act="edit">${T('edit_setup')}</button>
      </nav>`;
    el.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      // "Edit setup" opens the Languages tab; a section's Edit link opens its own tab.
      const act = btn.dataset.act;
      if (act === 'edit' || act === 'goto') {
        Setup.start(root, setup, showSaved, {
          step: act === 'goto' ? Number(btn.dataset.step) : 1,
          onCancel: () => showSaved(setup),
        });
      }
      if (btn.dataset.act === 'erase' && window.confirm(T('confirm_erase'))) {
        Store.clear();
        boot();
      }
    });
    root.appendChild(el);
    window.scrollTo(0, 0);
  }

  function boot() {
    const setup = Store.get('setup');
    if (setup && setup.elder && Array.isArray(setup.contacts)) showSaved(setup);
    else Setup.start(root, null, showSaved);
  }

  boot();
})();
