// Slice 1: setup flow, done by family (or a doctor).
// Steps: 1 languages, 2 elder details, 3 family contacts, 4 reminders, 5 check and save.
const Setup = (() => {
  const TOTAL = 5;
  const MAX_CONTACTS = 5;

  let draft;
  let step;
  let errors;
  let el;
  let onDone;
  let onCancel;
  let editing; // true when changing a saved setup: tabs instead of steps

  // Editing has no review step; the summary is the saved screen itself.
  const lastStep = () => (editing ? 4 : TOTAL);

  const L = (key, vars) => t(draft.screenLang, key, vars);

  // ---------- helpers ----------
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // Accepts "98765 43210", "+91-98765-43210", "098765..." and returns 10 digits, or null.
  function normPhone(raw) {
    let d = String(raw || '').replace(/[\s\-()]/g, '');
    if (d.startsWith('+91')) d = d.slice(3);
    else if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
    else if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
    return /^[6-9]\d{9}$/.test(d) ? d : null;
  }

  function showPhone(d) {
    return d && d.length === 10 ? `+91 ${d.slice(0, 5)} ${d.slice(5)}` : esc(d);
  }

  function langLabel(code) {
    const l = langInfo(code);
    return l.native === l.name ? l.name : `${l.native} (${l.name})`;
  }

  function getPath(obj, path) {
    return path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
  }

  function setPath(obj, path, value) {
    const keys = path.split('.');
    const last = keys.pop();
    const target = keys.reduce((o, k) => o[k], obj);
    target[last] = value;
  }

  function blankContact() {
    return { name: '', relation: '', phone: '', alertBy: 'both', alertLang: draft ? draft.screenLang : 'en' };
  }

  // Reminder settings as the form edits them.
  function draftReminders(saved) {
    const s = Reminders.settings({ reminders: saved });
    return {
      times: { ...s.times },
      presets: s.presets.slice(),
      customOn: !!s.custom,
      customValue: s.custom ? String(s.custom.value) : '',
      customUnit: s.custom ? s.custom.unit : 'min',
    };
  }

  // ...and as they are saved.
  function savedReminders(r) {
    return {
      times: { ...r.times },
      presets: r.presets.map(Number).filter((n) => Reminders.PRESETS.includes(n)).sort((a, b) => b - a),
      custom: r.customOn ? { value: Number(String(r.customValue).trim()), unit: r.customUnit } : null,
    };
  }

  function fmtLead(mins, T) {
    return mins % 60 === 0 ? T('rem_hours_short', { n: mins / 60 }) : T('rem_min_short', { n: mins });
  }

  function blankDraft() {
    return {
      screenLang: 'en',
      voiceLang: 'en', // the person setting up hears new prescriptions in this
      elder: { name: '', age: '', phone: '', phoneType: 'smart', voiceLang: 'hi', screenLang: 'hi' },
      contacts: [],
      reminders: draftReminders(null),
    };
  }

  function sampleDraft() {
    return {
      screenLang: draft.screenLang,
      voiceLang: draft.voiceLang,
      reminders: draft.reminders,
      elder: { name: 'Ramesh Sharma', age: '68', phone: '9000000001', phoneType: 'smart', voiceLang: 'hi', screenLang: 'hi' },
      contacts: [
        { name: 'Priya', relation: 'Daughter', phone: '9000000002', alertBy: 'both', alertLang: 'en' },
      ],
    };
  }

  // ---------- small UI pieces ----------
  function field(path, label, inputHtml, help) {
    const err = errors[path];
    return `<div class="field ${err ? 'has-error' : ''}">
      <label for="f-${path}">${label}</label>
      ${help ? `<p class="help">${help}</p>` : ''}
      ${inputHtml}
      <p class="error" id="err-${path}" ${err ? '' : 'hidden'}>${err ? L(err) : ''}</p>
    </div>`;
  }

  function textInput(path, attrs) {
    const err = errors[path];
    return `<input id="f-${path}" data-bind="${path}" value="${esc(getPath(draft, path))}"
      ${err ? `aria-invalid="true" aria-describedby="err-${path}"` : ''} ${attrs || ''}>`;
  }

  function choices(path, options) {
    const current = getPath(draft, path);
    return `<div class="choices">${options.map(([value, label]) => `
      <label class="choice">
        <input type="radio" name="${path}" data-bind="${path}" value="${value}" ${value === current ? 'checked' : ''}>
        <span>${label}</span>
      </label>`).join('')}</div>`;
  }

  // Language grid: Hindi and English selectable, others greyed "Coming soon".
  function langPicker(path, labelledBy) {
    const current = getPath(draft, path);
    return `<div class="lang-grid" role="radiogroup" aria-labelledby="${labelledBy}">${LANGUAGES.map((l) => {
      const names = `<span class="native">${l.native}</span>${l.native !== l.name ? `<span class="en">${l.name}</span>` : ''}`;
      if (!isReadyLang(l.code)) {
        return `<button type="button" class="lang soon" disabled aria-disabled="true">${names}<span class="badge">${L('coming_soon')}</span></button>`;
      }
      const sel = l.code === current;
      return `<button type="button" class="lang ${sel ? 'selected' : ''}" role="radio" aria-checked="${sel}"
        data-act="lang" data-path="${path}" data-code="${l.code}">${names}</button>`;
    }).join('')}</div>`;
  }

  function langSelect(path) {
    const current = getPath(draft, path);
    return `<select id="f-${path}" data-bind="${path}">${LANGUAGES.map((l) => isReadyLang(l.code)
      ? `<option value="${l.code}" ${l.code === current ? 'selected' : ''}>${esc(langLabel(l.code))}</option>`
      : `<option disabled>${esc(langLabel(l.code))} · ${L('coming_soon')}</option>`).join('')}</select>`;
  }

  // "Hear a sample" button with its caption and voice note, for one voice language.
  function sampleBlock(path) {
    return `<button type="button" class="btn secondary wide" data-act="sample-voice" data-path="${path}">🔊 ${L('hear_sample')}</button>
      <p class="caption" id="cap-${path}" aria-live="polite" hidden></p>
      <p class="note" id="note-${path}" aria-live="polite" hidden></p>`;
  }

  // ---------- steps ----------
  function step1() {
    return `
      <section class="block">
        <h2 id="lbl-screen">${L('your_screen_lang')}</h2>
        <p class="help">${L('your_screen_lang_help')}</p>
        ${langPicker('screenLang', 'lbl-screen')}
      </section>
      <section class="block">
        <h2 id="lbl-myvoice">${L('your_voice_lang')}</h2>
        <p class="help">${L('your_voice_lang_help')}</p>
        ${langPicker('voiceLang', 'lbl-myvoice')}
        ${sampleBlock('voiceLang')}
      </section>
      <section class="block">
        <h2 id="lbl-voice">${L('elder_voice_lang')}</h2>
        <p class="help">${L('elder_voice_lang_help')}</p>
        ${langPicker('elder.voiceLang', 'lbl-voice')}
        ${sampleBlock('elder.voiceLang')}
      </section>
      <section class="block">
        <h2 id="lbl-escreen">${L('elder_screen_lang')}</h2>
        <p class="help">${L('elder_screen_lang_help')}</p>
        ${langPicker('elder.screenLang', 'lbl-escreen')}
      </section>`;
  }

  function step2() {
    return `
      ${field('elder.name', L('elder_name'), textInput('elder.name', `autocomplete="off" placeholder="${esc(L('name_ph'))}"`))}
      ${field('elder.age', L('elder_age'), textInput('elder.age', 'inputmode="numeric" maxlength="3" class="short"'))}
      ${field('elder.phone', L('elder_phone'), textInput('elder.phone', `type="tel" inputmode="tel" autocomplete="off" placeholder="${esc(L('phone_ph'))}"`))}
      <fieldset class="field">
        <legend>${L('phone_type')}</legend>
        ${choices('elder.phoneType', [['smart', L('phone_smart')], ['basic', L('phone_basic')]])}
      </fieldset>`;
  }

  function step3() {
    const cards = draft.contacts.map((c, i) => `
      <section class="contact">
        <div class="contact-head">
          <h2>${L('contact_n', { n: i + 1 })}</h2>
          ${draft.contacts.length > 1 ? `<button type="button" class="link danger" data-act="remove-contact" data-i="${i}">${L('remove')}</button>` : ''}
        </div>
        ${field(`contacts.${i}.name`, L('contact_name'), textInput(`contacts.${i}.name`, `autocomplete="off" placeholder="${esc(L('contact_name_ph'))}"`))}
        ${field(`contacts.${i}.relation`, `${L('contact_relation')} <span class="muted">(${L('optional')})</span>`, textInput(`contacts.${i}.relation`, `autocomplete="off" placeholder="${esc(L('relation_ph'))}"`))}
        ${field(`contacts.${i}.phone`, L('contact_phone'), textInput(`contacts.${i}.phone`, `type="tel" inputmode="tel" autocomplete="off" placeholder="${esc(L('phone_ph'))}"`))}
        <fieldset class="field">
          <legend>${L('alert_by')}</legend>
          ${choices(`contacts.${i}.alertBy`, [['message', L('alert_message')], ['call', L('alert_call')], ['both', L('alert_both')]])}
        </fieldset>
        ${field(`contacts.${i}.alertLang`, L('alert_lang'), langSelect(`contacts.${i}.alertLang`))}
      </section>`).join('');
    const canAdd = draft.contacts.length < MAX_CONTACTS;
    return cards + (canAdd
      ? `<button type="button" class="btn ghost wide" data-act="add-contact">${L('add_contact')}</button>`
      : `<p class="help">${L('max_contacts', { n: MAX_CONTACTS })}</p>`);
  }

  function step4() {
    const r = draft.reminders;
    const timeField = (slot) => field(`reminders.times.${slot}`, L('time_' + slot),
      `<input type="time" id="f-reminders.times.${slot}" data-bind="reminders.times.${slot}" value="${esc(r.times[slot])}">`);
    const customErr = errors['reminders.customValue'];
    return `
      <section class="block">
        <h2>${L('rem_times')}</h2>
        <p class="help">${L('rem_times_help')}</p>
        <div class="two-col">${Reminders.TIMES.map(timeField).join('')}</div>
      </section>
      <section class="block">
        <h2 id="lbl-heads">${L('rem_heads')}</h2>
        <p class="help">${L('rem_heads_help')}</p>
        <div class="time-toggles" role="group" aria-labelledby="lbl-heads">
          ${Reminders.PRESETS.map((n) => `
            <label class="toggle">
              <input type="checkbox" data-list="reminders.presets" value="${n}" ${r.presets.includes(n) ? 'checked' : ''}>
              <span>${L('rem_min', { n })}</span>
            </label>`).join('')}
          <label class="toggle">
            <input type="checkbox" data-check="reminders.customOn" ${r.customOn ? 'checked' : ''}>
            <span>${L('rem_custom')}</span>
          </label>
        </div>
        <div id="custom-row" ${r.customOn ? '' : 'hidden'}>
          <div class="field ${customErr ? 'has-error' : ''}">
            <label for="f-reminders.customValue">${L('rem_custom_label')}</label>
            <div class="dur">
              <input id="f-reminders.customValue" data-bind="reminders.customValue" value="${esc(r.customValue)}"
                inputmode="numeric" maxlength="3" class="short" ${customErr ? 'aria-invalid="true"' : ''}>
              <select data-bind="reminders.customUnit" aria-label="${L('rem_custom_label')}">
                <option value="min" ${r.customUnit === 'min' ? 'selected' : ''}>${L('unit_min')}</option>
                <option value="hour" ${r.customUnit === 'hour' ? 'selected' : ''}>${L('unit_hour')}</option>
              </select>
              <span>${L('rem_before')}</span>
            </div>
            <p class="error" id="err-reminders.customValue" ${customErr ? '' : 'hidden'}>${customErr ? L(customErr) : ''}</p>
          </div>
        </div>
      </section>`;
  }

  function step5() {
    return summaryHtml({ ...draft, reminders: savedReminders(draft.reminders) }, draft.screenLang, true);
  }

  // Shared by the review step and the "setup complete" screen.
  function summaryHtml(s, lang, editable) {
    const T = (k, v) => t(lang, k, v);
    const editBtn = (n) => (editable ? `<button type="button" class="link" data-act="goto" data-step="${n}">${T('edit')}</button>` : '');
    const phone = (p) => showPhone(normPhone(p) || p);
    const row = (k, v) => `<div class="row"><dt>${k}</dt><dd>${v}</dd></div>`;
    const rs = Reminders.settings(s);
    const leads = Reminders.leadMinutes(s);
    return `
      <section class="sum">
        <div class="sum-head"><h2>${T('step1_title')}</h2>${editBtn(1)}</div>
        <dl>
          ${row(T('your_screen_lang'), esc(langLabel(s.screenLang)))}
          ${row(T('your_voice_lang'), esc(langLabel(s.voiceLang || s.screenLang)))}
          ${row(T('elder_voice_lang'), esc(langLabel(s.elder.voiceLang)))}
          ${row(T('elder_screen_lang'), esc(langLabel(s.elder.screenLang)))}
        </dl>
      </section>
      <section class="sum">
        <div class="sum-head"><h2>${T('step2_title')}</h2>${editBtn(2)}</div>
        <dl>
          ${row(T('elder_name'), esc(s.elder.name))}
          ${row(T('elder_age'), T('years', { n: esc(s.elder.age) }))}
          ${row(T('elder_phone'), phone(s.elder.phone))}
          ${row(T('phone_type'), T(s.elder.phoneType === 'basic' ? 'phone_basic' : 'phone_smart'))}
        </dl>
      </section>
      <section class="sum">
        <div class="sum-head"><h2>${T('step3_title')}</h2>${editBtn(3)}</div>
        ${s.contacts.map((c) => `
          <dl class="contact-sum">
            ${row(T('contact_name'), `${esc(c.name)}${c.relation ? ` <span class="muted">(${esc(c.relation)})</span>` : ''}`)}
            ${row(T('contact_phone'), phone(c.phone))}
            ${row(T('alert_by'), T('alert_' + c.alertBy))}
            ${row(T('alert_lang'), esc(langLabel(c.alertLang)))}
          </dl>`).join('')}
      </section>
      <section class="sum">
        <div class="sum-head"><h2>${T('step4_title')}</h2>${editBtn(4)}</div>
        <dl>
          ${row(T('rem_times'), Reminders.TIMES.map((sl) => `${T('time_' + sl)} ${esc(rs.times[sl])}`).join(' · '))}
          ${row(T('rem_heads'), leads.length ? leads.slice().reverse().map((m) => fmtLead(m, T)).join(', ') : T('rem_off'))}
        </dl>
      </section>`;
  }

  // ---------- validation ----------
  function validate(n) {
    const err = {};
    if (n === 2) {
      const e = draft.elder;
      if (!e.name.trim()) err['elder.name'] = 'err_required';
      const age = String(e.age).trim();
      if (!age) err['elder.age'] = 'err_required';
      else if (!/^\d{1,3}$/.test(age) || +age < 18 || +age > 120) err['elder.age'] = 'err_age';
      if (!String(e.phone).trim()) err['elder.phone'] = 'err_required';
      else if (!normPhone(e.phone)) err['elder.phone'] = 'err_phone';
    }
    if (n === 3) {
      draft.contacts.forEach((c, i) => {
        if (!c.name.trim()) err[`contacts.${i}.name`] = 'err_required';
        if (!String(c.phone).trim()) err[`contacts.${i}.phone`] = 'err_required';
        else if (!normPhone(c.phone)) err[`contacts.${i}.phone`] = 'err_phone';
      });
    }
    if (n === 4) {
      const r = draft.reminders;
      let prev = -1;
      Reminders.TIMES.forEach((slot) => {
        const key = `reminders.times.${slot}`;
        const m = /^(\d{2}):(\d{2})$/.exec(r.times[slot] || '');
        if (!m) { err[key] = 'err_required'; return; }
        const mins = Number(m[1]) * 60 + Number(m[2]);
        if (mins <= prev) err[key] = 'err_time_order';
        prev = Math.max(prev, mins);
      });
      if (r.customOn) {
        const v = String(r.customValue).trim();
        const max = r.customUnit === 'hour' ? 12 : 720;
        if (!/^\d{1,3}$/.test(v) || Number(v) < 1 || Number(v) > max) err['reminders.customValue'] = 'err_custom';
      }
    }
    return err;
  }

  // ---------- render ----------
  function render(focusSelector) {
    document.documentElement.lang = draft.screenLang;
    document.title = `${L('app_title')} · ${L('setup_title')}`;
    const steps = [step1, step2, step3, step4, step5];
    const hasErrors = Object.keys(errors).length > 0;
    const progress = `
      <div class="progress">
        <p><span class="muted">${L('step_of', { n: step, total: TOTAL })}</span> · <strong>${L('step' + step + '_title')}</strong></p>
        <div class="bar" role="progressbar" aria-valuemin="1" aria-valuemax="${TOTAL}" aria-valuenow="${step}">
          <span style="width:${(step / TOTAL) * 100}%"></span>
        </div>
      </div>`;
    const tabs = `
      <div class="tabs" role="tablist">${[1, 2, 3, 4].map((n) => `
        <button type="button" role="tab" class="tab ${n === step ? 'active' : ''}" aria-selected="${n === step}"
          data-act="goto" data-step="${n}">${L('step' + n + '_title')}</button>`).join('')}
      </div>`;
    const nav = editing
      ? `<button type="button" class="btn ghost" data-act="cancel">${L('cancel')}</button>
         <button type="button" class="btn primary" data-act="save">${L('save_changes')}</button>`
      : `${step > 1 ? `<button type="button" class="btn ghost" data-act="back">${L('back')}</button>` : '<span></span>'}
         ${step < TOTAL
           ? `<button type="button" class="btn primary" data-act="next">${L('next')}</button>`
           : `<button type="button" class="btn primary" data-act="save">${L('save')}</button>`}`;
    el.innerHTML = `
      <header class="topbar">
        <div>
          <h1>${L('app_title')}</h1>
          <p class="muted">${L(editing ? 'edit_setup' : 'setup_title')}</p>
        </div>
        <button type="button" class="btn small ghost" data-act="fill-sample">${L('fill_sample')}</button>
      </header>
      ${editing ? tabs : progress}
      <main class="content" ${editing ? 'role="tabpanel"' : ''}>
        ${hasErrors ? `<p class="banner error-banner" role="alert">${L('err_fix')}</p>` : ''}
        <p class="banner error-banner" id="save-error" role="alert" hidden></p>
        ${steps[step - 1]()}
      </main>
      <nav class="bottom-nav">${nav}</nav>`;

    const focusEl = focusSelector && el.querySelector(focusSelector);
    if (focusEl) focusEl.focus();
    else el.querySelector('.content').scrollTop = 0;
    if (!focusSelector) window.scrollTo(0, 0);
  }

  function firstErrorSelector() {
    const first = Object.keys(errors)[0];
    return first ? `[id="f-${first}"]` : null;
  }

  function go(n) {
    Voice.stop();
    step = Math.min(Math.max(n, 1), lastStep());
    if (step === 3 && draft.contacts.length === 0) draft.contacts.push(blankContact());
    render();
  }

  function next() {
    errors = validate(step);
    if (Object.keys(errors).length) return render(firstErrorSelector());
    go(step + 1);
  }

  function save() {
    for (const n of [2, 3, 4]) {
      errors = validate(n);
      if (Object.keys(errors).length) {
        step = n;
        return render(firstErrorSelector());
      }
    }
    const setup = {
      version: 1,
      screenLang: draft.screenLang,
      voiceLang: draft.voiceLang,
      elder: {
        ...draft.elder,
        name: draft.elder.name.trim(),
        age: Number(String(draft.elder.age).trim()),
        phone: normPhone(draft.elder.phone),
      },
      contacts: draft.contacts.map((c) => ({
        ...c,
        name: c.name.trim(),
        relation: c.relation.trim(),
        phone: normPhone(c.phone),
      })),
      reminders: savedReminders(draft.reminders),
      savedAt: new Date().toISOString(),
    };
    if (!Store.set('setup', setup)) {
      const box = el.querySelector('#save-error');
      box.textContent = L('save_failed');
      box.hidden = false;
      return;
    }
    Voice.stop();
    onDone(setup);
  }

  async function playSample(path) {
    const code = getPath(draft, path);
    const text = t(code, path === 'voiceLang' ? 'voice_sample_me' : 'voice_sample');
    const cap = el.querySelector(`[id="cap-${path}"]`);
    const note = el.querySelector(`[id="note-${path}"]`);
    cap.textContent = text; // captions always shown
    cap.hidden = false;
    note.hidden = true;
    if (!Voice.supported()) {
      note.textContent = L('no_speech_support');
      note.hidden = false;
      return;
    }
    const info = await Voice.check(code);
    if (!info.hasVoice) {
      note.textContent = L('no_voice_note', {
        lang: langInfo(code).name,
        fallback: info.fallbackLang ? langInfo(info.fallbackLang).name : '—',
      });
      note.hidden = false;
    }
    Voice.speak(text, code);
  }

  // ---------- events ----------
  function onClick(e) {
    const btn = e.target.closest('[data-act]');
    if (!btn || btn.disabled) return;
    const act = btn.dataset.act;
    if (act === 'lang') {
      setPath(draft, btn.dataset.path, btn.dataset.code);
      render(`[data-path="${btn.dataset.path}"][data-code="${btn.dataset.code}"]`);
    } else if (act === 'next') next();
    else if (act === 'back') { errors = {}; go(step - 1); }
    else if (act === 'goto') { errors = {}; go(Number(btn.dataset.step)); }
    else if (act === 'save') save();
    else if (act === 'cancel') { Voice.stop(); onCancel(); }
    else if (act === 'sample-voice') playSample(btn.dataset.path);
    else if (act === 'add-contact') {
      if (draft.contacts.length < MAX_CONTACTS) draft.contacts.push(blankContact());
      errors = {};
      render(`[id="f-contacts.${draft.contacts.length - 1}.name"]`);
    } else if (act === 'remove-contact') {
      draft.contacts.splice(Number(btn.dataset.i), 1);
      errors = {};
      render();
    } else if (act === 'fill-sample') {
      draft = sampleDraft();
      errors = {};
      render();
    }
  }

  function onInput(e) {
    const input = e.target;
    // Tick boxes that add or remove a number in a list (heads-up minutes).
    if (input.dataset && input.dataset.list) {
      const set = new Set(getPath(draft, input.dataset.list));
      if (input.checked) set.add(Number(input.value));
      else set.delete(Number(input.value));
      setPath(draft, input.dataset.list, [...set]);
      return;
    }
    // A single on/off tick box ("Custom" heads-up).
    if (input.dataset && input.dataset.check) {
      setPath(draft, input.dataset.check, input.checked);
      const row = el.querySelector('#custom-row');
      if (row) row.hidden = !input.checked;
      return;
    }
    const path = input.dataset && input.dataset.bind;
    if (!path) return;
    if (input.type === 'radio' && !input.checked) return;
    setPath(draft, path, input.value);
    // Clear this field's error as soon as it is edited.
    if (errors[path]) {
      delete errors[path];
      input.removeAttribute('aria-invalid');
      const wrap = input.closest('.field');
      if (wrap) wrap.classList.remove('has-error');
      const msg = el.querySelector(`[id="err-${path}"]`);
      if (msg) msg.hidden = true;
    }
  }

  // existing: a saved setup to edit (shows tabs). opts.step opens that tab;
  // opts.onCancel leaves without saving.
  function start(container, existing, done, opts) {
    opts = opts || {};
    container.innerHTML = '';
    el = document.createElement('div');
    el.className = 'screen setup';
    container.appendChild(el);
    onDone = done;
    onCancel = opts.onCancel || (() => {});
    editing = !!existing;
    draft = blankDraft();
    if (existing) {
      draft = JSON.parse(JSON.stringify({
        screenLang: existing.screenLang,
        // Older saved setups had no voice language for the person setting up.
        voiceLang: existing.voiceLang || existing.screenLang,
        elder: { ...existing.elder, age: String(existing.elder.age) },
        contacts: existing.contacts,
        reminders: draftReminders(existing.reminders),
      }));
    }
    // Never start on a language that is not ready yet.
    if (!isReadyLang(draft.screenLang)) draft.screenLang = 'en';
    if (!isReadyLang(draft.voiceLang)) draft.voiceLang = draft.screenLang;
    errors = {};
    el.addEventListener('click', onClick);
    el.addEventListener('input', onInput);
    el.addEventListener('change', onInput);
    go(opts.step || 1);
  }

  return { start, summaryHtml };
})();
