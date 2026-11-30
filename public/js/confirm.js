// Slice 3: confirm step. Reads the PENDING timetable aloud to the person who
// added it (family or doctor), in their own voice language. It goes live only
// when they tap or say "confirm".
// Until then it stays pending and any older confirmed schedule keeps running.
const Confirm = (() => {
  const TIMES = ['morning', 'afternoon', 'evening', 'night'];
  const ICON = { morning: '🌅', afternoon: '☀️', evening: '🌇', night: '🌙' };

  // Mixed languages are fine: these match in either language.
  const NO_RE = /\b(don'?t|do not|not|no|wrong)\b|मत|नहीं|गलत|ग़लत/i;
  const CONFIRM_RE = /confirm|कन्फर्म|कंफर्म|कनफर्म|पक्का|पुष्टि/i;
  const REPEAT_RE = /\b(repeat|again|read)\b|दोबारा|दुबारा|फिर से|सुनाओ|सुनाइए/i;

  let el;
  let lang; // screen language
  let voiceLang; // spoken language
  let setup;
  let pending;
  let onExit;
  let onEdit;
  let readToken = 0;
  let reading = false;
  let listening = false;
  let confirmed = false;

  const L = (k, v) => t(lang, k, v);
  const V = (k, v) => t(voiceLang, k, v);

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  const checkCount = () => pending.meds.reduce((n, m) => n + ((m.uncertain && m.uncertain.length) || 0), 0);

  // ---------- what gets said ----------
  function doseFor(m, T) {
    const d = String(m.dose);
    if (/[a-z]/i.test(d)) return d;
    return `${d === '½' ? T('dose_half') : d} ${T('form_' + m.form)}`;
  }

  function itemLine(m, T) {
    return T('say_item', {
      name: m.name, // exactly as prescribed
      strength: m.strength,
      dose: doseFor(m, T),
      food: m.food ? T('food_' + m.food) : '',
      dur: m.durType === 'days' ? T('say_for_days', { n: m.days }) : '',
    }).replace(/\s+,/g, ',').replace(/\s{2,}/g, ' ').trim();
  }

  // One entry per sentence, so captions and highlights can follow along.
  function script() {
    const lines = [{ text: V('say_intro', { name: setup.elder.name }), block: null }];
    TIMES.forEach((tm) => {
      const list = pending.meds.filter((m) => m.times.includes(tm));
      if (!list.length) return;
      lines.push({
        text: V('say_block', { time: V('time_' + tm), items: list.map((m) => itemLine(m, V)).join('; ') }),
        block: tm,
      });
    });
    lines.push({ text: V('say_end'), block: null });
    return lines;
  }

  // ---------- small DOM helpers ----------
  const $ = (sel) => el.querySelector(sel);

  function setCaption(text) {
    const c = $('#cf-caption');
    if (c) c.textContent = text;
  }

  function setStatus(text) {
    const s = $('#cf-status');
    if (!s) return;
    s.textContent = text || '';
    s.hidden = !text;
  }

  function highlight(block) {
    el.querySelectorAll('.tt-block').forEach((b) => b.classList.toggle('speaking', b.dataset.time === block));
  }

  function updateButtons() {
    const read = $('#btn-read');
    const mic = $('#btn-listen');
    if (read) read.textContent = reading ? `⏹ ${L('cf_stop')}` : `🔊 ${L('cf_read')}`;
    if (mic) {
      mic.textContent = listening ? `🎤 ${L('cf_listening_short')}` : `🎤 ${L('cf_say')}`;
      mic.classList.toggle('listening', listening);
    }
  }

  // ---------- reading aloud ----------
  async function readAloud() {
    stopListening();
    const token = ++readToken;
    reading = true;
    updateButtons();
    setStatus('');
    for (const line of script()) {
      if (token !== readToken) return;
      highlight(line.block);
      setCaption(line.text);
      await Voice.speak(line.text, voiceLang);
    }
    if (token !== readToken) return;
    reading = false;
    highlight(null);
    updateButtons();
    // Voice-first: after reading, listen for "confirm" straight away.
    if (!checkCount() && Voice.canListen()) listenForConfirm();
  }

  function stopReading() {
    readToken++;
    reading = false;
    Voice.stop();
    highlight(null);
    updateButtons();
  }

  async function say(text) {
    setCaption(text);
    await Voice.speak(text, voiceLang);
  }

  // ---------- listening ----------
  function stopListening() {
    if (listening) Voice.stop();
    listening = false;
    updateButtons();
  }

  function intentOf(alternatives) {
    const all = alternatives.join(' | ');
    if (NO_RE.test(all)) return 'no';
    if (CONFIRM_RE.test(all)) return 'confirm';
    if (REPEAT_RE.test(all)) return 'repeat';
    return null;
  }

  async function listenForConfirm() {
    if (confirmed) return;
    if (!Voice.canListen()) {
      setStatus(L('cf_no_mic'));
      return;
    }
    if (checkCount()) {
      setStatus(L('cf_fix_first', { n: checkCount() }));
      return;
    }
    if (reading) stopReading();
    listening = true;
    updateButtons();
    setStatus(L('cf_listening'));
    const r = await Voice.listen(voiceLang, { timeoutMs: 7000 });
    if (!listening) return; // stopped by the user
    listening = false;
    updateButtons();
    if (!r.ok) {
      if (r.error === 'aborted') return setStatus('');
      if (r.error === 'not-allowed' || r.error === 'service-not-allowed') return setStatus(L('cf_mic_denied'));
      if (r.error === 'no-speech') return setStatus(L('cf_no_speech'));
      return setStatus(L('cf_no_mic'));
    }
    setStatus(L('cf_heard', { text: r.text }));
    const intent = intentOf(r.alternatives);
    if (intent === 'confirm') return confirmNow('voice');
    if (intent === 'repeat') return readAloud();
    if (intent === 'no') return say(V('say_not_confirmed'));
    // Never guess: ask again.
    return say(V('say_not_understood'));
  }

  // ---------- confirm ----------
  function confirmNow(via) {
    if (checkCount() || confirmed) return;
    stopReading();
    stopListening();
    const previous = Store.get('confirmedSchedule');
    const live = { ...pending, status: 'live', confirmedAt: Clock.now().toISOString(), confirmedBy: via };
    if (!Store.set('confirmedSchedule', live)) {
      setStatus(L('save_failed'));
      return;
    }
    Store.set('pendingSchedule', null);
    // A change to a schedule that was already live is logged for the family.
    if (previous && Array.isArray(previous.meds) && previous.meds.length) {
      Alerts.add(setup, 'schedule_changed', { count: live.meds.length });
    }
    confirmed = true;
    render();
    say(V('say_confirmed'));
  }

  // ---------- render ----------
  function timetable() {
    const T = L;
    const blocks = TIMES.map((tm) => {
      const list = pending.meds.filter((m) => m.times.includes(tm));
      return `<section class="tt-block" data-time="${tm}">
        <h3>${ICON[tm]} ${T('time_' + tm)}</h3>
        ${list.length ? `<ul>${list.map((m) => `<li class="cf-item ${m.uncertain && m.uncertain.length ? 'uncertain' : ''}">
          <strong>${esc(m.name)}</strong> ${esc(m.strength)}
          <span class="tt-sub">${esc(doseFor(m, T))} · ${m.food ? T('food_' + m.food) : '—'}${m.durType === 'days' ? ` · ${T('days_n', { n: m.days })}` : ''}</span>
          ${m.uncertain && m.uncertain.length ? `<span class="chip warn">⚠ ${T('please_check')}</span>` : ''}
        </li>`).join('')}</ul>` : `<p class="muted">${T('block_empty')}</p>`}
      </section>`;
    }).join('');
    return `<div class="timetable">${blocks}</div>`;
  }

  function render() {
    document.documentElement.lang = lang;
    document.title = `${L('app_title')} · ${L('cf_title')}`;
    const checks = checkCount();
    const status = confirmed
      ? `<span class="chip live">${L('status_live')}</span>`
      : `<span class="chip pending">${L('status_pending')}</span>`;
    el.innerHTML = `
      <header class="topbar">
        <div>
          <h1>${L('app_title')}</h1>
          <p class="muted">${L('cf_title')}</p>
        </div>
        ${status}
      </header>
      <main class="content">
        ${confirmed
          ? `<div class="banner success" role="status"><strong>✓ ${L('cf_done')}</strong></div>`
          : `<p class="help">${L('cf_help', { lang: esc(langInfo(voiceLang).native) })}</p>
             ${checks ? `<p class="banner warn-banner" role="alert">⚠ ${L('cf_fix_first', { n: checks })}</p>` : ''}`}
        <p class="cf-caption" id="cf-caption" lang="${voiceLang}" aria-live="polite"></p>
        <p class="note" id="cf-note" hidden></p>
        <p class="cf-status" id="cf-status" aria-live="polite" hidden></p>
        ${confirmed ? '' : `<div class="btn-row">
          <button type="button" class="btn secondary" id="btn-read" data-act="read"></button>
          <button type="button" class="btn secondary" id="btn-listen" data-act="listen" ${checks ? 'disabled' : ''}></button>
        </div>`}
        ${timetable()}
      </main>
      <nav class="bottom-nav cf-nav">
        ${confirmed
          ? `<button type="button" class="btn primary wide" data-act="home">${L('cf_home')}</button>`
          : `<button type="button" class="btn primary wide big" data-act="confirm" ${checks ? 'disabled' : ''}>✓ ${L('cf_confirm')}</button>
             <div class="nav-row">
               <button type="button" class="btn ghost" data-act="edit">${L('edit')}</button>
               <button type="button" class="btn ghost" data-act="later">${L('cf_later')}</button>
             </div>`}
      </nav>`;
    updateButtons();
    window.scrollTo(0, 0);
  }

  async function showVoiceNotes() {
    const note = $('#cf-note');
    if (!note) return;
    if (!Voice.supported()) {
      note.textContent = L('no_speech_support');
      note.hidden = false;
      return;
    }
    const info = await Voice.check(voiceLang);
    if (!info.hasVoice) {
      note.textContent = L('no_voice_note', {
        lang: langInfo(voiceLang).name,
        fallback: info.fallbackLang ? langInfo(info.fallbackLang).name : '—',
      });
      note.hidden = false;
    }
  }

  // ---------- events ----------
  function onClick(e) {
    const btn = e.target.closest('[data-act]');
    if (!btn || btn.disabled) return;
    const act = btn.dataset.act;
    if (act === 'read') (reading ? stopReading() : readAloud());
    else if (act === 'listen') (listening ? stopListening() : listenForConfirm());
    else if (act === 'confirm') confirmNow('tap');
    else if (act === 'edit') { stopReading(); stopListening(); onEdit(); }
    else if (act === 'later' || act === 'home') { stopReading(); stopListening(); onExit(); }
  }

  // opts.autoRead: start reading straight away (right after saving).
  function start(container, theSetup, done, edit, opts) {
    setup = theSetup;
    pending = Store.get('pendingSchedule');
    onExit = done;
    onEdit = edit;
    if (!pending || !Array.isArray(pending.meds) || !pending.meds.length) return done();
    lang = isReadyLang(setup.screenLang) ? setup.screenLang : 'en';
    // Read to the person who added it (family or doctor), in THEIR voice language.
    const mine = setup.voiceLang || setup.screenLang;
    voiceLang = isReadyLang(mine) ? mine : lang;
    confirmed = false;
    reading = false;
    listening = false;
    readToken++;

    container.innerHTML = '';
    el = document.createElement('div');
    el.className = 'screen confirm';
    container.appendChild(el);
    el.addEventListener('click', onClick);
    render();
    setCaption(script()[0].text);
    showVoiceNotes();
    if (opts && opts.autoRead) readAloud();
  }

  return { start };
})();
