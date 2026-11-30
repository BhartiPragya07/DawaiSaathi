// Slice 7: the family dashboard behind a PIN (1234).
// Tabs: Today, Medicines, Appointments, Alerts, Settings.
const Dashboard = (() => {
  const TABS = ['today', 'meds', 'appts', 'alerts', 'settings'];
  const ICON = { morning: '🌅', afternoon: '☀️', evening: '🌇', night: '🌙' };
  const PIN = '1234';

  let el;
  let setup;
  let lang;
  let tab;
  let hooks; // { toElder, toPrescription, toConfirm, toSetup(step), onErase }
  let apptErrors = {};
  let apptDraft = null;

  const L = (k, v) => t(lang, k, v);
  const $ = (sel) => el.querySelector(sel);

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  const live = () => {
    const s = Store.get('confirmedSchedule');
    return s && Array.isArray(s.meds) && s.meds.length ? s : null;
  };
  const pending = () => {
    const s = Store.get('pendingSchedule');
    return s && Array.isArray(s.meds) && s.meds.length ? s : null;
  };
  const appointments = () => Store.get('appointments') || [];
  const locale = () => (lang === 'hi' ? 'hi-IN' : 'en-IN');
  const fmtDate = (iso) => new Date(iso).toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
  const fmtStamp = (iso) => new Date(iso).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const fmtClock = (iso) => new Date(iso).toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit' });

  function dayKey(d) {
    const x = new Date(d);
    if (x.getHours() < 5) x.setDate(x.getDate() - 1);
    const p = (n) => String(n).padStart(2, '0');
    return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`;
  }

  function activeMeds(s, now) {
    return s.meds.filter((m) => {
      const c = Reminders.courseDaysLeft(m, s.confirmedAt, now);
      return c == null || c > 0;
    });
  }

  function pendingBanner() {
    const p = pending();
    if (!p) return '';
    return `<div class="pending-box">
      <p><span class="chip pending">${L('status_pending')}</span> <strong>${L('rx_count', { n: p.meds.length })}</strong></p>
      <p class="help">${L(live() ? 'rx_pending_note' : 'rx_pending_first')}</p>
      <button type="button" class="btn primary wide" data-act="review">${L('rx_review')}</button>
    </div>`;
  }

  // ---------- Today ----------
  function todayTab() {
    const now = Clock.now();
    const s = live();
    const head = `<p class="dash-date">${now.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' })}</p>`;
    if (!s) {
      return `${head}${pendingBanner()}<p class="help">${L('today_none')}</p>
        <button type="button" class="btn ${pending() ? 'ghost' : 'primary'} wide" data-act="rx">${L(pending() ? 'rx_edit' : 'rx_add')}</button>`;
    }
    const day = dayKey(now);
    const log = Store.get('doseLog') || [];
    const rem = Store.get('reminderLog') || {};
    const times = Reminders.settings(setup).times;
    const meds = activeMeds(s, now);
    const blocks = Reminders.TIMES.map((slot) => {
      const list = meds.filter((m) => m.times.includes(slot));
      if (!list.length) return '';
      const doseAt = new Date(`${day}T${times[slot]}`);
      const missed = (rem[`${day}|${slot}|dose`] || {}).status === 'missed';
      const rows = list.map((m) => {
        const entry = log.find((e) => e.day === day && e.slot === slot && e.medId === m.id);
        let chip;
        if (entry) chip = `<span class="chip live">✓ ${L('st_taken', { time: fmtClock(entry.at) })}</span>`;
        else if (missed) chip = `<span class="chip danger">✗ ${L('st_missed')}</span>`;
        else if (now >= doseAt) chip = `<span class="chip warn">${L('st_due')}</span>`;
        else chip = `<span class="chip pending">${L('st_upcoming')}</span>`;
        return `<li class="dose-row"><span><strong>${esc(m.name)}</strong> ${esc(m.strength)}</span>${chip}</li>`;
      }).join('');
      return `<section class="tt-block"><h3>${ICON[slot]} ${L('time_' + slot)} · ${Reminders.fmtTime(times[slot], lang)}</h3><ul>${rows}</ul></section>`;
    }).join('');
    const low = meds.filter((m) => Reminders.isLow(m, s.confirmedAt, now));
    const nx = Reminders.nextAppt(now, appointments());
    return `${head}${pendingBanner()}
      ${low.length ? `<div class="banner error-banner"><strong>⚠ ${L('low_title')}</strong>
        <span>${low.map((m) => `${esc(m.name)}: ${L('meds_left', { n: fmtNum(m.left) })} (${L('days_left_about', { n: Reminders.daysLeft(m) })})${m.refillOrderedAt ? ` · ${L('refill_btn')} ✓` : ''}`).join('<br>')}</span></div>` : ''}
      <div class="timetable">${blocks}</div>
      <section class="sum">
        <div class="sum-head"><h2>${L('next_appt')}</h2></div>
        <p>${nx ? `<strong>${esc(nx.doctor)}</strong>${nx.purpose ? ` · ${esc(nx.purpose)}` : ''}<br>${Reminders.fmtDay(nx.date, now, L, lang)}, ${Reminders.fmtTime(nx.time, lang)}` : `<span class="muted">${L('no_appt')}</span>`}</p>
      </section>`;
  }

  const fmtNum = (n) => (Number.isInteger(Number(n)) ? String(Number(n)) : Number(n).toFixed(1));

  // ---------- Medicines ----------
  function medsTab() {
    const now = Clock.now();
    const s = live();
    const cards = s ? s.meds.map((m) => {
      const days = Reminders.daysLeft(m);
      const course = Reminders.courseDaysLeft(m, s.confirmedAt, now);
      const low = Reminders.isLow(m, s.confirmedAt, now);
      const finished = course === 0;
      const when = m.times.map((x) => L('time_' + x)).join(', ');
      const food = m.food ? L('food_' + m.food) : '';
      const dur = m.durType === 'days' ? L('days_n', { n: m.days }) : L('dur_ongoing');
      const counted = m.left != null && m.left !== '';
      const leftText = !counted ? '' : (Number(m.left) <= 0 ? L('out_of_stock') : fmtNum(m.left));
      const refill = m.refillOrderedAt
        ? `<p class="help">✓ ${L('refill_done', { date: fmtDate(m.refillOrderedAt) })}
             <button type="button" class="link small" data-act="refill-undo" data-id="${m.id}">${L('refill_undo')}</button></p>`
        : (low ? `<button type="button" class="btn secondary wide" data-act="refill" data-id="${m.id}">✓ ${L('refill_btn')}</button>` : '');
      return `<section class="med-card ${low ? 'low' : ''}">
        <div class="contact-head"><h2>${esc(m.name)} <span class="muted">${esc(m.strength)}</span></h2>
          ${finished ? `<span class="chip pending">${L('course_done')}</span>` : ''}</div>
        <p class="help">${esc(when)} · ${esc(food)} · ${esc(dur)}</p>
        ${counted ? `<p class="left-line ${low ? 'is-low' : ''}">${esc(L('left_' + m.form))}: ${leftText}${days != null ? ` · ${L('days_left_about', { n: days })}` : ''}
          ${low ? `<span class="chip danger">⚠ ${L('low_badge')}</span>` : ''}</p>` : ''}
        ${refill}
      </section>`;
    }).join('') : `<p class="help">${L('rx_none')}</p>`;
    return `${pendingBanner()}${cards}
      <button type="button" class="btn ${s || pending() ? 'ghost' : 'primary'} wide" data-act="rx">${L(s || pending() ? 'rx_edit' : 'rx_add')}</button>`;
  }

  // ---------- Appointments ----------
  function blankAppt() {
    return { doctor: '', purpose: '', date: '', time: '', notes: '' };
  }

  function apptField(key, label, input) {
    const err = apptErrors[key];
    return `<div class="field ${err ? 'has-error' : ''}">
      <label for="ap-${key}">${label}</label>${input}
      <p class="error" ${err ? '' : 'hidden'}>${err ? L(err) : ''}</p></div>`;
  }

  function apptsTab() {
    const now = Clock.now();
    const all = appointments().slice().sort((a, b) => Reminders.apptAt(a) - Reminders.apptAt(b));
    const upcoming = all.filter((a) => Reminders.apptAt(a) > now);
    const past = all.filter((a) => Reminders.apptAt(a) <= now).reverse();
    const card = (a) => `<li class="appt">
      <div><strong>${esc(a.doctor)}</strong>${a.purpose ? ` · ${esc(a.purpose)}` : ''}
        <p class="help">${Reminders.fmtDay(a.date, now, L, lang)}, ${Reminders.fmtTime(a.time, lang)}${a.notes ? ` · ${esc(a.notes)}` : ''}</p></div>
      <button type="button" class="link danger" data-act="appt-del" data-id="${a.id}">${L('appt_delete')}</button></li>`;
    const d = apptDraft || blankAppt();
    const inp = (k, attrs) => `<input id="ap-${k}" data-appt="${k}" value="${esc(d[k])}" ${attrs || ''}>`;
    return `
      <section class="sum">
        <div class="sum-head"><h2>${L('appt_upcoming')}</h2></div>
        ${upcoming.length ? `<ul class="appt-list">${upcoming.map(card).join('')}</ul>` : `<p class="help">${L('appt_none')}</p>`}
        <p class="help">${L('appt_note')}</p>
      </section>
      <section class="contact">
        <div class="contact-head"><h2>${L('appt_add')}</h2>
          <button type="button" class="link" data-act="appt-sample">${L('appt_sample')}</button></div>
        ${apptField('doctor', L('appt_doctor'), inp('doctor', `autocomplete="off" placeholder="${esc(L('appt_doctor_ph'))}"`))}
        ${apptField('purpose', `${L('appt_purpose')} <span class="muted">(${L('optional')})</span>`, inp('purpose', `autocomplete="off" placeholder="${esc(L('appt_purpose_ph'))}"`))}
        <div class="two-col">
          ${apptField('date', L('appt_date'), inp('date', 'type="date"'))}
          ${apptField('time', L('appt_time'), inp('time', 'type="time"'))}
        </div>
        ${apptField('notes', `${L('appt_notes')} <span class="muted">(${L('optional')})</span>`, inp('notes', 'autocomplete="off"'))}
        <button type="button" class="btn primary wide" data-act="appt-add">${L('appt_add')}</button>
      </section>
      ${past.length ? `<section class="sum"><div class="sum-head"><h2>${L('appt_past')}</h2></div>
        <ul class="appt-list past">${past.map(card).join('')}</ul></section>` : ''}`;
  }

  function addAppointment() {
    const d = apptDraft || blankAppt();
    apptErrors = {};
    if (!d.doctor.trim()) apptErrors.doctor = 'err_required';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) apptErrors.date = 'err_required';
    if (!/^\d{2}:\d{2}$/.test(d.time)) apptErrors.time = 'err_required';
    if (!Object.keys(apptErrors).length && Reminders.apptAt(d) <= Clock.now()) apptErrors.date = 'err_past';
    if (Object.keys(apptErrors).length) return render();
    const list = appointments();
    list.push({
      id: 'ap' + Date.now().toString(36),
      doctor: d.doctor.trim(), purpose: d.purpose.trim(), date: d.date, time: d.time, notes: d.notes.trim(),
    });
    Store.set('appointments', list);
    apptDraft = null;
    render();
  }

  function sampleAppointment() {
    const tomorrow = Clock.now();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const p = (n) => String(n).padStart(2, '0');
    apptDraft = {
      doctor: 'Dr. Mehta',
      purpose: lang === 'hi' ? 'दिल की जाँच (फ़ॉलो-अप)' : 'Cardiology follow-up',
      date: `${tomorrow.getFullYear()}-${p(tomorrow.getMonth() + 1)}-${p(tomorrow.getDate())}`,
      time: '11:00',
      notes: '',
    };
    apptErrors = {};
    render();
  }

  // ---------- Alerts ----------
  function alertTitle(a) {
    const T = L;
    if (a.type === 'missed') return T('al_missed', { names: (a.names || []).join(', '), slot: T('time_' + a.slot) });
    if (a.type === 'refill') {
      return a.days > 0 ? T('al_refill', { name: a.name, days: a.days }) : T('al_refill_out', { name: a.name });
    }
    if (a.type === 'appointment') {
      return T(a.when === 'today' ? 'al_appointment_today' : 'al_appointment_tomorrow',
        { doctor: a.doctor, time: Reminders.fmtTime(a.time, lang) });
    }
    if (a.type === 'schedule_changed') return T('al_schedule_changed', { n: a.count });
    if (a.type === 'emergency') return T('al_emergency', { said: a.said });
    if (a.type === 'medical') return T('al_medical', { said: a.said });
    return a.type;
  }

  const ALERT_ICON = { missed: '✗', refill: '💊', appointment: '🩺', schedule_changed: '📝', emergency: '🚨', medical: '⚕️' };

  function alertsTab() {
    const list = Alerts.list().slice().reverse();
    Store.set('alertsSeen', list.length);
    if (!list.length) return `<p class="help">${L('alerts_none')}</p>`;
    return `<p class="note">${L('alert_sim')}</p>
      <ul class="alert-list">${list.map((a) => `
        <li class="alert-item type-${esc(a.type)}">
          <span class="alert-icon" aria-hidden="true">${ALERT_ICON[a.type] || '•'}</span>
          <div>
            <strong>${esc(alertTitle(a))}</strong>
            <p class="help">${fmtStamp(a.at)}</p>
            <p class="help">${L('alert_sent_to', { list: esc((a.to || []).map((c) => `${c.name} (${L('via_' + c.via)})`).join(', ') || '—') })}</p>
          </div>
        </li>`).join('')}</ul>`;
  }

  // ---------- Settings ----------
  function settingsTab() {
    return `${Setup.summaryHtml(setup, lang, true)}
      <p class="help">${L('settings_pin')}</p>
      <button type="button" class="btn ghost danger wide" data-act="erase">${L('erase_all')}</button>`;
  }

  // ---------- render ----------
  function unseenAlerts() {
    return Math.max(0, Alerts.list().length - (Store.get('alertsSeen') || 0));
  }

  function render() {
    document.documentElement.lang = lang;
    document.title = `${L('app_title')} · ${L('dash_title')}`;
    const body = { today: todayTab, meds: medsTab, appts: apptsTab, alerts: alertsTab, settings: settingsTab }[tab]();
    const unseen = tab === 'alerts' ? 0 : unseenAlerts();
    el.innerHTML = `
      <header class="topbar">
        <div>
          <h1>${L('app_title')}</h1>
          <p class="muted">${L('dash_title')}${Clock.testTime() ? ` · <span class="chip warn">${L('el_test_time', { time: Clock.testTime() })}</span>` : ''}</p>
        </div>
        <button type="button" class="btn small ghost" data-act="elder">▶ ${L('open_elder')}</button>
      </header>
      <div class="tabs dash-tabs" role="tablist">${TABS.map((x) => `
        <button type="button" role="tab" class="tab ${x === tab ? 'active' : ''}" aria-selected="${x === tab}" data-act="tab" data-tab="${x}">
          ${L('tab_' + x)}${x === 'alerts' && unseen ? ` <span class="count">${unseen}</span>` : ''}</button>`).join('')}
      </div>
      <main class="content" role="tabpanel">${body}</main>`;
  }

  function setRefill(id, on) {
    const s = live();
    if (!s) return;
    const m = s.meds.find((x) => x.id === id);
    if (!m) return;
    if (on) m.refillOrderedAt = Clock.now().toISOString();
    else delete m.refillOrderedAt;
    Store.set('confirmedSchedule', s);
    render();
  }

  function onClick(e) {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    if (act === 'tab') { tab = btn.dataset.tab; apptErrors = {}; render(); window.scrollTo(0, 0); }
    else if (act === 'elder') hooks.toElder();
    else if (act === 'rx') hooks.toPrescription();
    else if (act === 'review') hooks.toConfirm();
    else if (act === 'goto') hooks.toSetup(Number(btn.dataset.step));
    else if (act === 'refill') setRefill(btn.dataset.id, true);
    else if (act === 'refill-undo') setRefill(btn.dataset.id, false);
    else if (act === 'appt-add') addAppointment();
    else if (act === 'appt-sample') sampleAppointment();
    else if (act === 'appt-del') {
      if (!window.confirm(L('confirm_delete_appt'))) return;
      Store.set('appointments', appointments().filter((a) => a.id !== btn.dataset.id));
      render();
    } else if (act === 'erase') {
      if (window.confirm(L('confirm_erase_all'))) hooks.onErase();
    }
  }

  function onInput(e) {
    const k = e.target.dataset && e.target.dataset.appt;
    if (!k) return;
    apptDraft = apptDraft || blankAppt();
    apptDraft[k] = e.target.value;
  }

  function start(container, theSetup, theHooks, opts) {
    setup = theSetup;
    hooks = theHooks;
    lang = isReadyLang(setup.screenLang) ? setup.screenLang : 'en';
    tab = (opts && opts.tab) || 'today';
    apptErrors = {};
    apptDraft = null;
    container.innerHTML = '';
    el = document.createElement('div');
    el.className = 'screen dashboard';
    container.appendChild(el);
    el.addEventListener('click', onClick);
    el.addEventListener('input', onInput);
    el.addEventListener('change', onInput);
    render();
  }

  // ---------- PIN screen ----------
  function lock(container, theSetup, onOk, onBack) {
    const pinLang = isReadyLang(theSetup.screenLang) ? theSetup.screenLang : 'en';
    const P = (k, v) => t(pinLang, k, v);
    let entered = '';
    container.innerHTML = '';
    const box = document.createElement('div');
    box.className = 'screen pin';
    container.appendChild(box);
    document.documentElement.lang = pinLang;
    document.title = `${P('app_title')} · ${P('dash_title')}`;
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'];
    box.innerHTML = `
      <header class="topbar"><div><h1>${P('dash_title')}</h1><p class="muted">${P('pin_help')}</p></div></header>
      <main class="content pin-main">
        <div class="pin-dots" aria-hidden="true">${'<span></span>'.repeat(4)}</div>
        <p class="error pin-error" role="alert" hidden>${P('pin_wrong')}</p>
        <div class="keypad">${keys.map((k) => {
          if (k === 'del') return `<button type="button" class="key small" data-key="del" aria-label="${P('pin_del')}">⌫</button>`;
          if (k === 'ok') return '<span></span>';
          return `<button type="button" class="key" data-key="${k}">${k}</button>`;
        }).join('')}</div>
        <p class="help">${P('pin_hint')}</p>
        <button type="button" class="btn ghost wide" data-key="back">${P('pin_back')}</button>
      </main>`;
    const dots = box.querySelectorAll('.pin-dots span');
    const err = box.querySelector('.pin-error');
    const paint = () => dots.forEach((d, i) => d.classList.toggle('on', i < entered.length));
    const press = (k) => {
      if (k === 'back') return onBack();
      err.hidden = true;
      if (k === 'del') entered = entered.slice(0, -1);
      else if (/^\d$/.test(k) && entered.length < 4) entered += k;
      paint();
      if (entered.length === 4) {
        if (entered === PIN) return onOk();
        entered = '';
        err.hidden = false;
        box.querySelector('.pin-dots').classList.add('shake');
        setTimeout(() => { box.querySelector('.pin-dots').classList.remove('shake'); paint(); }, 400);
      }
      return null;
    };
    box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-key]');
      if (b) press(b.dataset.key);
    });
    const onKey = (e) => {
      if (!box.isConnected) return document.removeEventListener('keydown', onKey);
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('del');
      return null;
    };
    document.addEventListener('keydown', onKey);
  }

  return { start, lock };
})();
