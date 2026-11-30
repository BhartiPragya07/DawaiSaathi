// Slice 2: add a prescription. Type it in (or load the sample), it fills an
// editable medicine form, shown as a form, a four-block timetable or a table.
// Saved as a PENDING schedule; confirming it is a later step.
const Prescription = (() => {
  const TIMES = ['morning', 'afternoon', 'evening', 'night'];
  const FORMS = ['tablet', 'capsule', 'syrup', 'injection', 'drops', 'inhaler', 'cream', 'other'];
  // Counted one by one per dose; for the rest (syrup, drops...) the count is optional.
  const COUNTED = ['tablet', 'capsule', 'injection'];
  const isCounted = (m) => COUNTED.includes(m.form);
  const leftLabel = (m) => (isCounted(m)
    ? L('left_' + m.form)
    : `${L('left_' + m.form)} <span class="muted">(${L('optional')})</span>`);
  const FOODS = ['before', 'after', 'with', 'any'];
  const ICON = { morning: '🌅', afternoon: '☀️', evening: '🌇', night: '🌙' };

  const SAMPLE_TEXT = [
    'Metformin 500mg tablet, 1 tablet morning and night after meals, ongoing, 40 left',
    'Amlodipine 5mg tablet, 1 morning after meal, ongoing, 20 left',
    'Azithromycin 500mg tablet, 1 afternoon after meal, 5 days, 3 left',
    'Atorvastatin 10mg tablet, 1 at night, ongoing, 25 left',
  ].join('\n');

  let el;
  let lang;
  let meds;
  let view;
  let errors;
  let sourceText;
  let inputOpen;
  let dirty;
  let onExit;

  const L = (k, v) => t(lang, k, v);

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function newId() {
    return 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function blankMed() {
    return {
      id: newId(), name: '', strength: '', form: 'tablet', dose: '1', times: [], food: '',
      durType: 'ongoing', days: '', left: '', notes: '', uncertain: [],
    };
  }

  const findMed = (id) => meds.find((m) => m.id === id);
  const countChecks = () => meds.reduce((n, m) => n + m.uncertain.length, 0);

  // ---------- display text ----------
  function doseText(m) {
    if (!String(m.dose).trim()) return '—';
    return /[a-z]/i.test(m.dose) ? m.dose : `${m.dose} ${L('form_' + m.form)}`;
  }
  const foodText = (m) => (m.food ? L('food_' + m.food) : '—');
  const durText = (m) => (m.durType === 'days' ? L('days_n', { n: m.days || '?' }) : L('dur_ongoing'));
  const timesText = (m) => (m.times.length ? m.times.map((tm) => L('time_' + tm)).join(', ') : '—');
  const checksText = (n) => (n === 1 ? L('checks_left_one') : L('checks_left', { n }));
  const checkChip = () => `<span class="chip warn">⚠ ${L('please_check')}</span>`;

  // ---------- form pieces ----------
  function field(m, f, label, control, isGroup) {
    const key = `${m.id}.${f}`;
    const unc = m.uncertain.includes(f);
    const err = errors[key];
    const tag = isGroup ? 'fieldset' : 'div';
    const head = isGroup ? `<legend>${label}</legend>` : `<label for="f-${key}">${label}</label>`;
    return `<${tag} class="field ${unc ? 'uncertain' : ''} ${err ? 'has-error' : ''}" data-key="${key}">
      ${head}
      ${unc ? `<div class="check-row">${checkChip()}
        <button type="button" class="link small" data-act="ok" data-id="${m.id}" data-f="${f}">${L('check_ok')}</button></div>` : ''}
      ${control}
      <p class="error" ${err ? '' : 'hidden'}>${err ? L(err) : ''}</p>
    </${tag}>`;
  }

  function input(m, f, attrs) {
    return `<input id="f-${m.id}.${f}" data-id="${m.id}" data-f="${f}" value="${esc(m[f])}" autocomplete="off" ${attrs || ''}>`;
  }

  function formSelect(m) {
    return `<select id="f-${m.id}.form" data-id="${m.id}" data-f="form">${FORMS.map((x) =>
      `<option value="${x}" ${x === m.form ? 'selected' : ''}>${L('form_' + x)}</option>`).join('')}</select>`;
  }

  function timesPicker(m) {
    return `<div class="time-toggles">${TIMES.map((tm) => `
      <label class="toggle">
        <input type="checkbox" data-id="${m.id}" data-f="times" value="${tm}" ${m.times.includes(tm) ? 'checked' : ''}>
        <span>${ICON[tm]} ${L('time_' + tm)}</span>
      </label>`).join('')}</div>`;
  }

  function foodPicker(m) {
    return `<div class="choices grid2">${FOODS.map((x) => `
      <label class="choice">
        <input type="radio" name="food-${m.id}" data-id="${m.id}" data-f="food" value="${x}" ${x === m.food ? 'checked' : ''}>
        <span>${L('food_' + x)}</span>
      </label>`).join('')}</div>`;
  }

  function durationPicker(m) {
    const days = m.durType === 'days';
    return `<div class="dur">
      <select id="f-${m.id}.durType" data-id="${m.id}" data-f="durType">
        <option value="ongoing" ${days ? '' : 'selected'}>${L('dur_ongoing')}</option>
        <option value="days" ${days ? 'selected' : ''}>${L('dur_days')}</option>
      </select>
      <span class="dur-days" ${days ? '' : 'hidden'}>
        <input id="f-${m.id}.days" data-id="${m.id}" data-f="days" value="${esc(m.days)}" inputmode="numeric" maxlength="3" class="short" aria-label="${L('days_label')}">
        <span>${L('days_label')}</span>
      </span>
    </div>`;
  }

  function medCard(m, i) {
    return `<section class="med" id="med-${m.id}">
      <div class="contact-head">
        <h2>${L('med_n', { n: i + 1 })} <span class="med-name muted">${m.name ? '· ' + esc(m.name) : ''}</span></h2>
        <button type="button" class="link danger" data-act="del-med" data-id="${m.id}">${L('delete_med')}</button>
      </div>
      ${field(m, 'name', L('med_name'), input(m, 'name'))}
      <div class="two-col">
        ${field(m, 'strength', L('med_strength'), input(m, 'strength', 'placeholder="500 mg"'))}
        ${field(m, 'form', L('med_form'), formSelect(m))}
      </div>
      ${field(m, 'dose', L('med_dose'), input(m, 'dose', 'class="short"'))}
      ${field(m, 'times', L('med_times'), timesPicker(m), true)}
      ${field(m, 'food', L('med_food'), foodPicker(m), true)}
      ${field(m, 'duration', L('med_duration'), durationPicker(m), true)}
      ${field(m, 'left', leftLabel(m), input(m, 'left', 'inputmode="numeric" maxlength="4" class="short"'))}
      ${field(m, 'notes', `${L('med_notes')} <span class="muted">(${L('optional')})</span>`, input(m, 'notes'))}
    </section>`;
  }

  // ---------- views ----------
  function formView() {
    return meds.map(medCard).join('');
  }

  function ttItem(m) {
    return `<li><button type="button" class="tt-item ${m.uncertain.length ? 'uncertain' : ''}" data-act="goto-med" data-id="${m.id}">
      <strong>${esc(m.name || '—')}</strong> ${esc(m.strength)}
      <span class="tt-sub">${esc(doseText(m))} · ${foodText(m)}</span>
      ${m.uncertain.length ? checkChip() : ''}
    </button></li>`;
  }

  function timetableView() {
    const blocks = TIMES.map((tm) => {
      const list = meds.filter((m) => m.times.includes(tm));
      return `<section class="tt-block">
        <h3>${ICON[tm]} ${L('time_' + tm)}</h3>
        ${list.length ? `<ul>${list.map(ttItem).join('')}</ul>` : `<p class="muted">${L('block_empty')}</p>`}
      </section>`;
    }).join('');
    const noTime = meds.filter((m) => !m.times.length);
    return `<div class="timetable">${blocks}</div>${noTime.length ? `
      <section class="tt-block tt-missing"><h3>⚠ ${L('time_missing')}</h3><ul>${noTime.map(ttItem).join('')}</ul></section>` : ''}`;
  }

  function tableView() {
    const cell = (m, keys, html) => `<td class="${keys.some((k) => m.uncertain.includes(k)) ? 'uncertain' : ''}">${html}</td>`;
    return `<div class="table-wrap"><table class="rx-table">
      <thead><tr>
        <th>${L('col_medicine')}</th><th>${L('col_dose')}</th><th>${L('col_when')}</th>
        <th>${L('col_food')}</th><th>${L('col_duration')}</th><th>${L('col_left')}</th>
      </tr></thead>
      <tbody>${meds.map((m) => `<tr>
        ${cell(m, ['name', 'strength', 'form'], `<button type="button" class="link" data-act="goto-med" data-id="${m.id}">${esc(m.name || '—')}</button>
          <span class="muted">${esc(m.strength)} ${L('form_' + m.form)}</span>`)}
        ${cell(m, ['dose'], esc(doseText(m)))}
        ${cell(m, ['times'], timesText(m))}
        ${cell(m, ['food'], foodText(m))}
        ${cell(m, ['duration'], durText(m))}
        ${cell(m, ['left'], esc(m.left === '' ? '—' : m.left))}
      </tr>`).join('')}</tbody>
    </table></div>`;
  }

  function inputSection() {
    return `<details class="rx-input" ${inputOpen ? 'open' : ''}>
      <summary>${L(meds.length ? 'rx_type_again' : 'rx_type_label')}</summary>
      <p class="help">${L('rx_type_help')}</p>
      <textarea id="rx-text" rows="6" aria-label="${L('rx_type_label')}">${esc(sourceText)}</textarea>
      <p class="error" id="parse-error" hidden></p>
      <div class="btn-row">
        <button type="button" class="btn primary" data-act="parse">${L('rx_fill')}</button>
        <button type="button" class="btn secondary" data-act="sample">${L('rx_load_sample')}</button>
      </div>
    </details>`;
  }

  function render(focusSel) {
    document.documentElement.lang = lang;
    document.title = `${L('app_title')} · ${L('rx_title')}`;
    const checks = countChecks();
    const views = ['form', 'timetable', 'table'];
    const body = { form: formView, timetable: timetableView, table: tableView }[view];
    el.innerHTML = `
      <header class="topbar">
        <div>
          <h1>${L('app_title')}</h1>
          <p class="muted">${L('rx_title')} · ${L('rx_pending')}</p>
        </div>
      </header>
      <main class="content">
        ${Object.keys(errors).length ? `<p class="banner error-banner" role="alert">${L(errors._all || 'err_fix')}</p>` : ''}
        <p class="banner error-banner" id="save-error" role="alert" hidden></p>
        ${inputSection()}
        ${meds.length ? `
          <div class="seg" role="tablist">${views.map((v) => `
            <button type="button" role="tab" class="seg-btn ${v === view ? 'active' : ''}" aria-selected="${v === view}"
              data-act="view" data-view="${v}">${L('rx_view_' + v)}</button>`).join('')}
          </div>
          <p class="banner warn-banner" id="checks-banner" ${checks ? '' : 'hidden'}>⚠ ${checksText(checks)}</p>
          <div class="rx-body" role="tabpanel">${body()}</div>`
          : `<p class="help">${L('no_meds')}</p>`}
        ${view === 'form' || !meds.length ? `<button type="button" class="btn ghost wide" data-act="add-med">${L('add_med')}</button>` : ''}
      </main>
      <nav class="bottom-nav">
        <button type="button" class="btn ghost" data-act="exit">${L('back')}</button>
        <button type="button" class="btn primary" data-act="save">${L('save_rx')}</button>
      </nav>`;
    const target = focusSel && el.querySelector(focusSel);
    if (target) target.focus();
    else window.scrollTo(0, 0);
  }

  // ---------- "please check" flags ----------
  function updateChecks() {
    const banner = el.querySelector('#checks-banner');
    if (!banner) return;
    const n = countChecks();
    banner.hidden = n === 0;
    banner.textContent = `⚠ ${checksText(n)}`;
  }

  function clearFlag(m, f) {
    const key = `${m.id}.${f}`;
    m.uncertain = m.uncertain.filter((x) => x !== f);
    delete errors[key];
    const wrap = el.querySelector(`[data-key="${key}"]`);
    if (wrap) {
      wrap.classList.remove('uncertain', 'has-error');
      const row = wrap.querySelector('.check-row');
      if (row) row.remove();
      const err = wrap.querySelector('.error');
      if (err) err.hidden = true;
    }
    updateChecks();
  }

  // ---------- validation and save ----------
  function validate() {
    const err = {};
    meds.forEach((m) => {
      const k = (f) => `${m.id}.${f}`;
      if (!m.name.trim()) err[k('name')] = 'err_required';
      if (!String(m.dose).trim()) err[k('dose')] = 'err_required';
      if (!m.times.length) err[k('times')] = 'err_times';
      if (!m.food) err[k('food')] = 'err_pick';
      if (m.durType === 'days') {
        const d = String(m.days).trim();
        if (!/^\d{1,3}$/.test(d) || Number(d) < 1) err[k('duration')] = 'err_days';
      }
      const left = String(m.left).trim();
      if (!left) { if (isCounted(m)) err[k('left')] = 'err_required'; }
      else if (!/^\d{1,4}$/.test(left)) err[k('left')] = 'err_number';
    });
    return err;
  }

  function save() {
    if (!meds.length) {
      errors = { _all: 'err_need_med' };
      return render();
    }
    errors = validate();
    const first = Object.keys(errors)[0];
    if (first) {
      view = 'form';
      return render(`[data-key="${first}"] input, [data-key="${first}"] select`);
    }
    const schedule = {
      status: 'pending',
      meds: meds.map((m) => ({
        id: m.id,
        name: m.name.trim(), // kept exactly as typed
        strength: m.strength.trim(),
        form: m.form,
        dose: String(m.dose).trim(),
        times: m.times.slice(),
        food: m.food,
        durType: m.durType,
        days: m.durType === 'days' ? Number(m.days) : null,
        left: String(m.left).trim() === '' ? null : Number(m.left), // null: not counted (e.g. syrup)
        notes: m.notes.trim(),
        uncertain: m.uncertain.slice(),
      })),
      sourceText,
      savedAt: new Date().toISOString(),
    };
    if (!Store.set('pendingSchedule', schedule)) {
      const box = el.querySelector('#save-error');
      box.textContent = L('save_failed');
      box.hidden = false;
      return;
    }
    dirty = false;
    onExit(true); // saved: go on to the confirm step
  }

  function fillFrom(text) {
    const errBox = el.querySelector('#parse-error');
    if (!text.trim()) {
      errBox.textContent = L('err_required');
      errBox.hidden = false;
      return;
    }
    const parsed = RxParse.parse(text);
    if (!parsed.length) {
      errBox.textContent = L('rx_nothing_found');
      errBox.hidden = false;
      return;
    }
    if (meds.length && !window.confirm(L('rx_replace_confirm'))) return;
    meds = parsed.map((p) => ({ ...blankMed(), ...p, id: newId() }));
    errors = {};
    inputOpen = false;
    view = 'form';
    dirty = true;
    render();
  }

  // ---------- events ----------
  function onClick(e) {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    const m = btn.dataset.id && findMed(btn.dataset.id);
    if (act === 'parse') fillFrom(sourceText);
    else if (act === 'sample') {
      sourceText = SAMPLE_TEXT;
      el.querySelector('#rx-text').value = SAMPLE_TEXT;
      fillFrom(SAMPLE_TEXT);
    } else if (act === 'view') {
      view = btn.dataset.view;
      render();
    } else if (act === 'ok' && m) clearFlag(m, btn.dataset.f);
    else if (act === 'add-med') {
      const nm = blankMed();
      meds.push(nm);
      view = 'form';
      dirty = true;
      errors = {};
      render(`[id="f-${nm.id}.name"]`);
    } else if (act === 'del-med' && m) {
      const i = meds.indexOf(m);
      if (!window.confirm(L('confirm_delete_med', { name: m.name || L('med_n', { n: i + 1 }) }))) return;
      meds.splice(i, 1);
      dirty = true;
      errors = {};
      render();
    } else if (act === 'goto-med' && m) {
      view = 'form';
      render();
      const card = el.querySelector(`#med-${m.id}`);
      if (card) card.scrollIntoView({ block: 'start' });
    } else if (act === 'save') save();
    else if (act === 'exit') {
      if (dirty && !window.confirm(L('unsaved_leave'))) return;
      onExit(false);
    }
  }

  function onInput(e) {
    const inp = e.target;
    if (inp.id === 'rx-text') {
      sourceText = inp.value;
      const errBox = el.querySelector('#parse-error');
      if (errBox) errBox.hidden = true;
      return;
    }
    const m = inp.dataset.id && findMed(inp.dataset.id);
    const f = inp.dataset.f;
    if (!m || !f) return;
    if (f === 'times') {
      const set = new Set(m.times);
      if (inp.checked) set.add(inp.value);
      else set.delete(inp.value);
      m.times = TIMES.filter((x) => set.has(x));
    } else if (f === 'food') {
      if (!inp.checked) return;
      m.food = inp.value;
    } else {
      m[f] = inp.value;
    }
    dirty = true;
    if (f === 'form') {
      // The "left" label and whether it is required depend on the form.
      clearFlag(m, 'form');
      if (!isCounted(m)) m.uncertain = m.uncertain.filter((x) => x !== 'left');
      delete errors[`${m.id}.left`];
      return render(`[id="f-${m.id}.form"]`);
    }
    if (f === 'durType') {
      const wrap = el.querySelector(`[data-key="${m.id}.duration"] .dur-days`);
      if (wrap) wrap.hidden = inp.value !== 'days';
    }
    if (f === 'name') {
      const label = el.querySelector(`#med-${m.id} .med-name`);
      if (label) label.textContent = inp.value ? '· ' + inp.value : '';
    }
    // Editing a field counts as checking it.
    clearFlag(m, f === 'durType' || f === 'days' ? 'duration' : f);
  }

  function start(container, setup, done) {
    lang = isReadyLang(setup.screenLang) ? setup.screenLang : 'en';
    // Edit the pending schedule if there is one, otherwise start from the live one.
    // Saving always makes a new pending schedule; the live one keeps running.
    const saved = Store.get('pendingSchedule') || Store.get('confirmedSchedule');
    meds = saved && Array.isArray(saved.meds)
      ? saved.meds.map((m) => ({
        ...blankMed(),
        ...m,
        days: m.days == null ? '' : String(m.days),
        left: m.left == null ? '' : String(m.left),
        times: Array.isArray(m.times) ? m.times.slice() : [],
        uncertain: Array.isArray(m.uncertain) ? m.uncertain.slice() : [],
      }))
      : [];
    sourceText = (saved && saved.sourceText) || '';
    inputOpen = meds.length === 0;
    view = 'form';
    errors = {};
    dirty = false;
    onExit = done;

    container.innerHTML = '';
    el = document.createElement('div');
    el.className = 'screen prescription';
    container.appendChild(el);
    el.addEventListener('click', onClick);
    el.addEventListener('input', onInput);
    el.addEventListener('change', onInput);
    // Remember whether the "type it in" box is open across re-renders.
    el.addEventListener('toggle', (e) => {
      if (e.target.classList && e.target.classList.contains('rx-input')) inputOpen = e.target.open;
    }, true);
    render();
  }

  return { start };
})();
