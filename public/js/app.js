// App entry: setup if nothing is saved yet, otherwise the saved setup.
(() => {
  const root = document.getElementById('app');

  const medsOf = (s) => (s && Array.isArray(s.meds) ? s.meds : []);

  // Live (confirmed) schedule and, if any, a pending one waiting for "confirm".
  function prescriptionCard(T, lang) {
    const live = medsOf(Store.get('confirmedSchedule'));
    const liveAt = live.length && Store.get('confirmedSchedule').confirmedAt;
    const pending = medsOf(Store.get('pendingSchedule'));
    const checks = pending.reduce((n, m) => n + ((m.uncertain && m.uncertain.length) || 0), 0);
    const when = liveAt
      ? new Date(liveAt).toLocaleString(lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
      : '';
    return `<section class="rx-card">
      <div class="sum-head"><h2>${T('rx_title')}</h2></div>
      ${live.length
        ? `<p><span class="chip live">${T('status_live')}</span> <strong>${T('rx_count', { n: live.length })}</strong></p>
           <p class="help">${T('rx_live_since', { date: when })}</p>`
        : (pending.length ? `<p class="help">${T('rx_no_live')}</p>` : `<p class="help">${T('rx_none')}</p>`)}
      ${pending.length
        ? `<div class="pending-box">
             <p><span class="chip pending">${T('status_pending')}</span> <strong>${T('rx_count', { n: pending.length })}</strong></p>
             <p class="help">${T(live.length ? 'rx_pending_note' : 'rx_pending_first')}</p>
             ${checks ? `<p class="help">⚠ ${checks === 1 ? T('checks_left_one') : T('checks_left', { n: checks })}</p>` : ''}
             <button type="button" class="btn primary wide" data-act="review">${T('rx_review')}</button>
           </div>`
        : ''}
      <button type="button" class="btn ${pending.length ? 'ghost' : 'primary'} wide" data-act="rx">
        ${T(live.length || pending.length ? 'rx_edit' : 'rx_add')}</button>
    </section>`;
  }

  function openPrescription(setup) {
    Prescription.start(root, setup, (saved) => (saved ? openConfirm(setup, true) : showSaved(setup)));
  }

  // The elder's home screen: straight into listening. "×" goes to the family screen.
  function openElder(setup) {
    Elder.start(root, setup, () => showSaved(setup));
  }

  function openConfirm(setup, autoRead) {
    Confirm.start(root, setup, () => showSaved(setup), () => openPrescription(setup), { autoRead });
  }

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
        <button type="button" class="btn small ghost" data-act="elder">▶ ${T('open_elder')}</button>
      </header>
      <main class="content">
        <div class="banner success" role="status">
          <strong>✓ ${T('saved_title')}</strong>
          <span>${T('saved_body')}</span>
        </div>
        ${prescriptionCard(T, lang)}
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
      if (act === 'elder') openElder(setup);
      if (act === 'rx') openPrescription(setup);
      if (act === 'review') openConfirm(setup, true);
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
    if (setup && setup.elder && Array.isArray(setup.contacts)) openElder(setup);
    else Setup.start(root, null, showSaved);
  }

  boot();
})();
