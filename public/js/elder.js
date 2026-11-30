// Slice 4: the elder screen. Opens straight into listening. One big circle
// (green listening, blue speaking, grey thinking) and large captions.
// Answers ONLY from the confirmed schedule; a pending one is ignored.
const Elder = (() => {
  const TIMES = ['morning', 'afternoon', 'evening', 'night'];

  // Hindi, English and mixed speech all match.
  const LEFT_RE = /how many|how much|\bleft\b|remain|kitni|kitne|kitna|bachi|bache|baki|baaki|कितनी|कितने|कितना|बची|बचे|बाकी|बाक़ी/i;
  const TAKEN_RE = /\btaken\b|\btook\b|\bhad (it|my|the)\b|\b(le|kha) (li|liya|lee|lia|chuk)|ले (ली|लिया|लीं|लिये|चुक)|खा (ली|लिया|लीं|चुक)|ली है|लिया है/i;
  // "I have eaten" must never count as "I took my tablets" ("खाना खा लिया" vs "दवा खा ली").
  const FOOD_RE = /\b(food|breakfast|lunch|dinner|meal|meals|eaten|ate|snack|khana|khaana|nashta|naashta|bhojan|roti)\b|खाना|नाश्ता|भोजन|रोटी|लंच|डिनर/i;
  const MED_RE = /\b(medicine|medicines|medication|tablet|tablets|pill|pills|capsule|dawai|dawa|davai|goli|goliyan)\b|दवा|दवाई|दवाइयाँ|गोली|गोलियाँ/i;
  // Safety (checked before anything else). Never give medical advice.
  const EMERGENCY_RE = /chest pain|pain in (my )?chest|heart pain|can'?t breathe|cannot breathe|breathless|short(ness)? of breath|difficulty (in )?breathing|faint|passed out|unconscious|seene? (me|mein) dard|chhati (me|mein) dard|saans (nahi|phool)|behosh|सीने में दर्द|छाती में दर्द|साँस|सांस|बेहोश/i;
  const MEDICAL_RE = /dizz|giddy|chakkar|चक्कर|side ?effect|reaction|rash|itch|khujli|खुजली|swelling|सूजन|vomit|nausea|ulti|उल्टी|जी मिचला|headache|pain|dard|दर्द|fever|bukhar|बुखार|weak|kamzori|कमज़ोरी|कमजोरी|change (my |the )?dose|double (the )?dose|extra (tablet|dose|goli)|half (the )?dose|increase|decrease|reduce|stop (taking|the|my)|skip|should i (take|stop)|can i (take|stop|skip)|dose (badha|kam|badal)|बढ़ा|कम कर|बंद कर|छोड़ दूँ|छोड़ दूं|ज़्यादा ले|ज्यादा ले|डबल/i;
  const KHA_RE = /\bkha (li|liya|lee|lia|chuk)|खा (ली|लिया|लीं|चुक)/i;
  const NEG_RE = /\b(not|no|haven'?t|didn'?t|nahi|nahin|nai|abhi nahi)\b|नहीं|नही|अभी नहीं/i;
  const WEAK_TAKEN_RE = /\b(done|finished)\b|ho gaya|ho gayi|हो गया|हो गई|हो गयी/i;
  const APPT_RE = /doctor|appointment|visit|check ?up|clinic|hospital|daktar|डॉक्टर|डाक्टर|अपॉइंटमेंट|मुलाक़ात|मुलाकात|दिखाने/i;
  const NOW_RE = /which|what|when|kaun|kon|konsi|kaunsi|कौन|क्या|\bkya\b|\bnow\b|abhi|अभी|\bab\b|अब|medicine|dawai|dawa|दवा|दवाई|goli|गोली|tablet/i;
  // (?![a-z]) instead of \b, because \b does not work after Hindi letters.
  const YES_RE = /^\s*(yes|yeah|yep|haan|han|haa|ha|ji|jee|ok|okay|sure|theek|thik|हाँ|हां|हा|जी|ठीक)(?![a-z])/i;
  const NO_RE = /^\s*(no|nope|nahin|nahi|nai|na)(?![a-z])|नहीं|नही/i;

  let el;
  let setup;
  let onFamily;
  let voiceLang;
  let capLang;
  let active = false;
  let loopToken = 0;
  let question = null; // a yes/no question waiting for an answer
  let busy = false; // speaking right now
  let unspoken = null; // a reply the browser blocked (needs a tap first)
  let pendingDose = null; // a dose reminder waiting for a reply
  let remindTimer = null;

  const Tv = (k, v) => t(voiceLang, k, v); // spoken
  const Tc = (k, v) => t(capLang, k, v); // captions on screen
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const $ = (sel) => el.querySelector(sel);

  // ---------- schedule and dose log ----------
  function schedule() {
    const s = Store.get('confirmedSchedule');
    return s && Array.isArray(s.meds) && s.meds.length ? s : null;
  }

  // Courses with a set number of days stop after those days.
  function activeMeds(s, now) {
    const start = new Date(s.confirmedAt || 0);
    return s.meds.filter((m) => {
      if (m.durType !== 'days' || !m.days) return true;
      const end = new Date(start);
      end.setDate(end.getDate() + Number(m.days));
      return now < end;
    });
  }

  function slotOf(d) {
    const h = d.getHours();
    if (h >= 5 && h < 12) return 'morning';
    if (h >= 12 && h < 17) return 'afternoon';
    if (h >= 17 && h < 20) return 'evening';
    return 'night';
  }

  // Doses after midnight (before 5 AM) belong to the previous day's night.
  function dayKey(d) {
    const x = new Date(d);
    if (x.getHours() < 5) x.setDate(x.getDate() - 1);
    const p = (n) => String(n).padStart(2, '0');
    return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`;
  }

  const doseLog = () => Store.get('doseLog') || [];
  const isTaken = (day, slot, id) => doseLog().some((e) => e.day === day && e.slot === slot && e.medId === id);

  function doseCount(dose) {
    const d = String(dose).trim();
    if (d === '½') return 0.5;
    return /^\d+(\.\d+)?$/.test(d) ? Number(d) : 0; // "5 ml" etc: not counted in tablets
  }

  // Log the doses and lower the tablet counts in the confirmed schedule.
  function logDoses(meds, slot, day, via) {
    const s = schedule();
    const log = doseLog();
    const at = Clock.now().toISOString();
    meds.forEach((m) => {
      log.push({ day, slot, medId: m.id, name: m.name, at, via });
      const live = s.meds.find((x) => x.id === m.id);
      // Syrups etc. without a count stay without a count.
      if (live && live.left != null && live.left !== '') live.left = Math.max(0, Number(live.left) - doseCount(live.dose));
    });
    Store.set('doseLog', log);
    Store.set('confirmedSchedule', s);
    return s.meds.filter((x) => meds.some((m) => m.id === x.id));
  }

  // Misheard names: only this elder's own medicines can match.
  function namedIn(meds, text) {
    const low = text.toLowerCase();
    return meds.filter((m) => {
      const n = m.name.toLowerCase().trim();
      return n.length >= 3 && (low.includes(n) || (n.length >= 5 && low.includes(n.slice(0, 5))));
    });
  }

  // ---------- what gets said ----------
  function doseFor(m, T) {
    const d = String(m.dose);
    if (/[a-z]/i.test(d)) return d;
    return `${d === '½' ? T('dose_half') : d} ${T('form_' + m.form)}`;
  }

  function itemLine(m, T) {
    return T('say_item', {
      name: m.name, strength: m.strength, dose: doseFor(m, T),
      food: m.food ? T('food_' + m.food) : '', dur: '',
    }).replace(/\s+,/g, ',').replace(/,\s*$/, '').replace(/\s{2,}/g, ' ').trim();
  }

  function joinList(items, T) {
    if (items.length < 2) return items[0] || '';
    return items.slice(0, -1).join(', ') + T('and_word') + items[items.length - 1];
  }

  const fmt = (n) => (Number.isInteger(Number(n)) ? String(Number(n)) : Number(n).toFixed(1));
  const leftLine = (meds, T) => T('el_left_list', { items: meds.map((m) => T('el_left_item', { name: m.name, n: fmt(m.left) })).join('; ') });

  function nextSlot(meds, slot) {
    const i = TIMES.indexOf(slot);
    for (let k = 1; k <= 4; k++) {
      const s = TIMES[(i + k) % 4];
      const list = meds.filter((m) => m.times.includes(s));
      if (list.length) return { slot: s, meds: list };
    }
    return null;
  }

  // ---------- screen ----------
  function setState(state) {
    const orb = $('.orb');
    if (!orb) return;
    orb.className = `orb ${state}`;
    const key = { listening: 'el_listening', speaking: 'el_speaking', thinking: 'el_thinking', idle: 'el_idle' }[state];
    $('#orb-state').textContent = Tc(key);
    orb.setAttribute('aria-label', Tc(key));
  }

  function setCaption(text) {
    const c = $('#el-caption');
    if (c.textContent !== text) {
      c.classList.remove('urgent');
      $('#el-112').hidden = true;
    }
    c.textContent = text;
    delete c.dataset.kind;
  }

  function setHeard(text) {
    const h = $('#el-heard');
    h.textContent = text ? Tc('el_you_said', { text }) : '';
    h.hidden = !text;
  }

  function showNote(text) {
    const n = $('#el-note');
    n.textContent = text || '';
    n.hidden = !text;
  }

  function showYesNo(show) {
    $('#el-yesno').hidden = !show;
  }

  // Say something: captions in the elder's screen language, voice in their voice language.
  async function respond(build) {
    setCaption(build(Tc));
    setState('speaking');
    busy = true;
    const r = await Voice.speak(build(Tv), voiceLang);
    busy = false;
    if (!Voice.supported()) showNote(Tc('no_speech_support'));
    else if (!r.ok && r.error === 'not-allowed') {
      // The browser blocks speech until the page is tapped once. Say it on the next tap.
      unspoken = build;
      showNote(Tc('el_tap_for_voice'));
    }
  }

  function ask(q, build) {
    question = q;
    showYesNo(true);
    return respond(build);
  }

  function clearQuestion() {
    question = null;
    showYesNo(false);
  }

  // ---------- answers ----------
  function whichNow() {
    const s = schedule();
    if (!s) return respond((T) => T('el_no_schedule'));
    const now = Clock.now();
    const slot = slotOf(now);
    const day = dayKey(now);
    const meds = activeMeds(s, now);
    const inSlot = meds.filter((m) => m.times.includes(slot));
    const untaken = inSlot.filter((m) => !isTaken(day, slot, m.id));
    if (untaken.length) {
      return respond((T) => T('el_now_list', { slot: T('slot_' + slot), items: untaken.map((m) => itemLine(m, T)).join('; ') }));
    }
    const nx = nextSlot(meds, slot);
    return respond((T) => [
      inSlot.length ? T('el_now_done', { slot: T('slot_' + slot) }) : T('el_none_now'),
      nx ? T('el_next', { slot: T('slot_' + nx.slot), items: nx.meds.map((m) => itemLine(m, T)).join('; ') }) : '',
    ].join(' ').trim());
  }

  function howManyLeft(text) {
    const s = schedule();
    if (!s) return respond((T) => T('el_no_schedule'));
    const meds = activeMeds(s, Clock.now());
    const named = namedIn(meds, text);
    // Medicines without a count (e.g. syrup with no bottle count) are left out.
    const list = (named.length ? named : meds).filter((m) => m.left != null && m.left !== '');
    if (!list.length) return respond((T) => T('el_left_none'));
    return respond((T) => leftLine(list, T));
  }

  function logAndSay(meds, slot, day, via) {
    const updated = logDoses(meds, slot, day, via).filter((m) => m.left != null && m.left !== '');
    return respond((T) => `${T('el_taken_done', { names: joinList(meds.map((m) => m.name), T) })} ${updated.length ? leftLine(updated, T) : ''}`.trim());
  }

  function taken(text, weak) {
    const s = schedule();
    if (!s) return respond((T) => T('el_no_schedule'));
    const now = Clock.now();
    const slot = slotOf(now);
    const day = dayKey(now);
    const meds = activeMeds(s, now);
    const inSlot = meds.filter((m) => m.times.includes(slot));
    const untaken = inSlot.filter((m) => !isTaken(day, slot, m.id));
    if (untaken.length) {
      const named = namedIn(untaken, text);
      const target = named.length ? named : untaken;
      // Unsure ("done", "ho gaya"): confirm before logging.
      if (weak) {
        return ask({ type: 'taken', slot, day, ids: target.map((m) => m.id) },
          (T) => T('el_ask_taken', { slot: T('slot_' + slot), names: joinList(target.map((m) => m.name), T) }));
      }
      return logAndSay(target, slot, day, 'voice');
    }
    if (inSlot.length) return respond((T) => T('el_already', { slot: T('slot_' + slot) }));
    // Nothing due now: maybe an earlier dose today was taken late. Ask, don't guess.
    for (let i = TIMES.indexOf(slot) - 1; i >= 0; i--) {
      const sl = TIMES[i];
      const late = meds.filter((m) => m.times.includes(sl) && !isTaken(day, sl, m.id));
      if (late.length) {
        return ask({ type: 'taken', slot: sl, day, ids: late.map((m) => m.id) },
          (T) => T('el_ask_taken', { slot: T('slot_' + sl), names: joinList(late.map((m) => m.name), T) }));
      }
    }
    return respond((T) => T('el_none_now'));
  }

  // ---------- reminders (slice 5): the app speaks first ----------
  const remState = () => Store.get('reminderLog') || {};

  function saveRem(key, patch) {
    const s = remState();
    s[key] = { ...(s[key] || {}), ...patch };
    Store.set('reminderLog', s);
  }

  const inMinutes = (n) => new Date(Clock.now().getTime() + n * 60000).toISOString();

  function fmtDur(mins, T) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    const parts = [];
    if (h) parts.push(h === 1 ? T('dur_hour') : T('dur_hours', { n: h }));
    if (m) parts.push(m === 1 ? T('dur_minute') : T('dur_minutes', { n: m }));
    return parts.join(T('and_word'));
  }

  const itemsOf = (meds, T) => meds.map((m) => itemLine(m, T)).join('; ');
  const namesOf = (meds, T) => joinList(meds.map((m) => m.name), T);

  // Order: dose reminders first, then doctor visits, then running low.
  function checkReminders() {
    if (!active || busy) return;
    const s = schedule();
    const now = Clock.now();
    if (s) {
      const ev = Reminders.due(now, setup, activeMeds(s, now), dayKey(now), isTaken, remState());
      if (ev) {
        if (ev.type === 'pre') firePre(ev);
        else fireDose(ev);
        return;
      }
    }
    if (checkAppointment(now)) return;
    if (s) checkLow(s, now);
  }

  // ---------- slice 6: doctor visits ----------
  const appointments = () => Store.get('appointments') || [];
  const whoOf = (a) => [a.doctor, a.purpose].filter(Boolean).join(', ');

  function checkAppointment(now) {
    const ev = Reminders.apptDue(now, appointments(), remState());
    if (!ev) return false;
    const st = remState();
    const firedAt = now.toISOString();
    [ev.key, ...ev.alsoKeys].forEach((k) => { st[k] = { firedAt }; });
    Store.set('reminderLog', st);
    const a = ev.appt;
    Alerts.add(setup, 'appointment', { apptId: a.id, doctor: a.doctor, purpose: a.purpose, date: a.date, time: a.time, when: ev.when });
    stopAll();
    clearQuestion();
    const key = ev.when === 'today' ? 'el_appt_today' : 'el_appt_tomorrow';
    respond((T) => T(key, { who: whoOf(a), time: Reminders.fmtTime(a.time, T === Tv ? voiceLang : capLang) })).then(startListening);
    return true;
  }

  function nextVisit() {
    const now = Clock.now();
    const a = Reminders.nextAppt(now, appointments());
    if (!a) return respond((T) => T('el_appt_none'));
    return respond((T) => {
      const lang = T === Tv ? voiceLang : capLang;
      return T('el_appt_next', { who: whoOf(a), day: Reminders.fmtDay(a.date, now, T, lang), time: Reminders.fmtTime(a.time, lang) });
    });
  }

  // ---------- slice 6: running low ----------
  // Family is alerted once per medicine (until a refill is ordered);
  // the elder is told once a day.
  function checkLow(s, now) {
    const low = activeMeds(s, now).filter((m) => !m.refillOrderedAt && Reminders.isLow(m, s.confirmedAt, now));
    if (!low.length) return false;
    let changed = false;
    low.forEach((m) => {
      const live = s.meds.find((x) => x.id === m.id);
      if (live && !live.lowAlertedAt) {
        live.lowAlertedAt = now.toISOString();
        Alerts.add(setup, 'refill', { medId: m.id, name: m.name, left: m.left, days: Reminders.daysLeft(m) });
        changed = true;
      }
    });
    if (changed) Store.set('confirmedSchedule', s);
    const day = dayKey(now);
    const st = remState();
    const tell = low.filter((m) => !st[`low|${m.id}|${day}`]);
    if (!tell.length) return false;
    tell.forEach((m) => { st[`low|${m.id}|${day}`] = { firedAt: now.toISOString() }; });
    Store.set('reminderLog', st);
    stopAll();
    clearQuestion();
    respond((T) => T('el_low', {
      items: tell.map((m) => {
        const n = Reminders.daysLeft(m);
        return n > 0 ? T('el_low_item', { name: m.name, n }) : T('el_low_item_out', { name: m.name });
      }).join('; '),
    })).then(startListening);
    return true;
  }

  // Heads-up before the dose.
  async function firePre(ev) {
    const st = remState();
    const firedAt = Clock.now().toISOString();
    [ev.key, ...ev.alsoKeys].forEach((k) => { st[k] = { firedAt }; });
    Store.set('reminderLog', st);
    stopAll();
    clearQuestion();
    const after = ev.meds.some((m) => m.food === 'after');
    const before = ev.meds.some((m) => m.food === 'before');
    await respond((T) => [
      T('rm_pre', { when: fmtDur(ev.minutesLeft, T), slot: T('slot_' + ev.slot), names: namesOf(ev.meds, T) }),
      after ? T('rm_pre_eat', { meal: T('meal_' + ev.slot) }) : (before ? T('rm_pre_before') : ''),
    ].join(' ').trim());
    startListening();
  }

  // At dose time. After-meal doses start with "Have you had lunch?".
  async function fireDose(ev) {
    saveRem(ev.key, { firedAt: Clock.now().toISOString(), nextAt: null });
    stopAll();
    const afterMeal = ev.meds.some((m) => m.food === 'after');
    pendingDose = { ...ev, afterMeal, repeated: false };
    const ids = ev.meds.map((m) => m.id);
    if (afterMeal) {
      await ask({ type: 'meal', slot: ev.slot, day: ev.day, ids, key: ev.key },
        (T) => T('rm_dose_meal', { slot: T('slot_' + ev.slot), meal: T('meal_' + ev.slot) }));
    } else {
      clearQuestion();
      await respond((T) => T('rm_dose', { slot: T('slot_' + ev.slot), items: itemsOf(ev.meds, T) }));
    }
    startListening();
  }

  // Silence after a dose reminder: repeat once, shorter. Silent again: retry in
  // 10 minutes. Two silent tries: mark Missed and alert family.
  async function doseSilence() {
    const pd = pendingDose;
    const ids = pd.meds.map((m) => m.id);
    if (!pd.repeated) {
      pd.repeated = true;
      if (pd.afterMeal) {
        return ask({ type: 'meal', slot: pd.slot, day: pd.day, ids, key: pd.key },
          (T) => T('rm_short_meal', { meal: T('meal_' + pd.slot) }));
      }
      return ask({ type: 'taken', slot: pd.slot, day: pd.day, ids },
        (T) => T('rm_short_taken', { slot: T('slot_' + pd.slot), names: namesOf(pd.meds, T) }));
    }
    pendingDose = null;
    clearQuestion();
    const silentTries = ((remState()[pd.key] || {}).silentTries || 0) + 1;
    if (silentTries >= 2) {
      saveRem(pd.key, { silentTries, status: 'missed' });
      Alerts.add(setup, 'missed', { slot: pd.slot, day: pd.day, names: pd.meds.map((m) => m.name) });
      setCaption(Tc('rm_missed_caption'));
    } else {
      saveRem(pd.key, { silentTries, nextAt: inMinutes(10) });
      setCaption(Tc('rm_retry_caption'));
    }
    return null;
  }

  function answerYes() {
    const q = question;
    clearQuestion();
    if (q && q.type === 'meal') {
      const s = schedule();
      const meds = s ? s.meds.filter((m) => q.ids.includes(m.id)) : [];
      return respond((T) => T('rm_take_now', { items: itemsOf(meds, T) }));
    }
    if (q && q.type === 'taken') {
      const s = schedule();
      const meds = s ? s.meds.filter((m) => q.ids.includes(m.id) && !isTaken(q.day, q.slot, m.id)) : [];
      if (!meds.length) return respond((T) => T('el_already', { slot: T('slot_' + q.slot) }));
      return logAndSay(meds, q.slot, q.day, 'confirmed');
    }
    return whichNow();
  }

  function answerNo() {
    const q = question;
    clearQuestion();
    if (q && q.type === 'meal') {
      // Not eaten yet: ask again in 15 minutes.
      saveRem(q.key, { nextAt: inMinutes(15) });
      const s = schedule();
      const meds = s ? s.meds.filter((m) => q.ids.includes(m.id)) : [];
      return respond((T) => T('rm_eat_first', { items: itemsOf(meds, T) }));
    }
    return respond((T) => T(q && q.type === 'taken' ? 'el_not_logged' : 'el_ok'));
  }

  // Demo: play the dose reminder for the current (or next) time with untaken medicines,
  // whatever the clock says. Any earlier "missed" state for that dose is cleared.
  function triggerNow() {
    const s = schedule();
    if (!s) return fromButton(() => respond((T) => T('el_no_schedule')));
    const now = Clock.now();
    const day = dayKey(now);
    const meds = activeMeds(s, now);
    const i = TIMES.indexOf(slotOf(now));
    for (const slot of [...TIMES.slice(i), ...TIMES.slice(0, i)]) {
      const untaken = meds.filter((m) => m.times.includes(slot) && !isTaken(day, slot, m.id));
      if (untaken.length) {
        const key = `${day}|${slot}|dose`;
        saveRem(key, { status: null, silentTries: 0, nextAt: null });
        return fireDose({ type: 'dose', slot, day, key, meds: untaken });
      }
    }
    return fromButton(() => respond((T) => T('el_none_now')));
  }

  // Medical question: "Please ask your doctor". Emergency: "Call a doctor or 112 now".
  // Both alert the family straight away. No advice is ever given.
  function safety(kind, said) {
    clearQuestion();
    pendingDose = null;
    Alerts.add(setup, kind, { said });
    const speaking = respond((T) => T(kind === 'emergency' ? 'el_emergency' : 'el_ask_doctor'));
    if (kind === 'emergency') {
      // After respond() has set the caption: make it red and show a big "Call 112".
      $('#el-caption').classList.add('urgent');
      $('#el-112').hidden = false;
    }
    return speaking;
  }

  // "I have eaten" / "I have not eaten": talk about the next medicine due, log nothing.
  function ateFood(eaten) {
    const s = schedule();
    if (!s) return respond((T) => T('el_ok'));
    const now = Clock.now();
    const day = dayKey(now);
    const times = Reminders.settings(setup).times;
    const meds = activeMeds(s, now);
    // The dose that is due now or coming next today.
    const next = TIMES.map((slot) => {
      const doseAt = new Date(now);
      const [h, m] = times[slot].split(':').map(Number);
      doseAt.setHours(h, m, 0, 0);
      return { slot, doseAt, untaken: meds.filter((x) => x.times.includes(slot) && !isTaken(day, slot, x.id)) };
    }).find((d) => d.untaken.length && d.doseAt.getTime() >= now.getTime() - 90 * 60000);
    if (!next) return respond((T) => `${T(eaten ? 'el_ate_ok' : 'el_ok')} ${T('el_none_now')}`);
    if (!eaten) return respond((T) => T('rm_eat_first', { items: itemsOf(next.untaken, T) }));
    const minutes = Math.round((next.doseAt - now) / 60000);
    if (minutes > 0) {
      return respond((T) => T('el_ate_wait', { when: fmtDur(minutes, T), items: itemsOf(next.untaken, T) }));
    }
    return respond((T) => T('rm_take_now', { items: itemsOf(next.untaken, T) }));
  }

  function notUnderstood() {
    return ask({ type: 'now' }, (T) => `${T('el_not_understood')} ${T('el_offer_now')}`);
  }

  async function handle(alternatives) {
    const all = alternatives.join(' | ');
    // Safety first, before any other meaning: emergency, then medical questions.
    if (EMERGENCY_RE.test(all)) return safety('emergency', alternatives[0] || all);
    if (MEDICAL_RE.test(all)) return safety('medical', alternatives[0] || all);
    // Talking about food (and not about medicine) is about eating, never "taken".
    const aboutFood = FOOD_RE.test(all) && !MED_RE.test(all);
    const notEaten = aboutFood && NEG_RE.test(all);
    if (question) {
      // "I have had breakfast" answers "Have you had breakfast?" with yes; "not yet" with no.
      if (question.type === 'meal' && aboutFood) return notEaten ? answerNo() : answerYes();
      if (alternatives.some((a) => YES_RE.test(a))) return answerYes();
      if (alternatives.some((a) => NO_RE.test(a))) return answerNo();
    }
    if (aboutFood && !LEFT_RE.test(all)) { clearQuestion(); return ateFood(!notEaten); }
    // A bare "खा लिया" / "kha liya" could be food or tablets: never log it straight away.
    if (KHA_RE.test(all) && !MED_RE.test(all)) {
      if (question && question.type === 'meal') return answerYes();
      clearQuestion();
      return taken(all, true); // asks "Did you take your ... medicines?" first
    }
    if (LEFT_RE.test(all)) { clearQuestion(); return howManyLeft(all); }
    if (TAKEN_RE.test(all)) { clearQuestion(); return taken(all, false); }
    if (WEAK_TAKEN_RE.test(all)) { clearQuestion(); return taken(all, true); }
    if (APPT_RE.test(all)) { clearQuestion(); return nextVisit(); }
    if (NOW_RE.test(all)) { clearQuestion(); return whichNow(); }
    // Never guess.
    return notUnderstood();
  }

  // ---------- listening loop ----------
  async function run(token) {
    let silent = 0;
    while (active && token === loopToken) {
      setState('listening');
      const r = await Voice.listen(voiceLang, { timeoutMs: 7000 });
      if (!active || token !== loopToken) return;
      if (!r.ok && r.error === 'no-speech' && pendingDose) {
        await doseSilence();
        if (!active || token !== loopToken) return;
        continue;
      }
      if (!r.ok) {
        if (r.error === 'no-speech' && ++silent < 3) continue;
        if (r.error === 'not-allowed' || r.error === 'service-not-allowed') {
          showNote(`${Tc('el_mic_blocked')}${unspoken ? ' ' + Tc('el_tap_for_voice') : ''}`);
          if (!question) {
            question = { type: 'now' };
            // Keep a reminder on screen; only replace the greeting.
            if ($('#el-caption').dataset.kind === 'hello') setCaption(Tc('el_offer_now_q'));
          }
          showYesNo(true);
        }
        setState('idle');
        return;
      }
      silent = 0;
      pendingDose = null; // they answered
      setHeard(r.text);
      setState('thinking');
      await wait(300);
      await handle(r.alternatives.length ? r.alternatives : [r.text]);
    }
  }

  function startListening() {
    if (!active) return;
    if (!Voice.canListen()) {
      setState('idle');
      return;
    }
    Voice.stop();
    loopToken++;
    run(loopToken);
  }

  function stopAll() {
    loopToken++;
    Voice.stop();
  }

  // Answer from a button, then go back to listening.
  async function fromButton(fn) {
    stopAll();
    setState('thinking');
    await fn();
    if (!Voice.canListen()) {
      // No microphone: keep offering a Yes/No choice instead.
      if (!question) {
        question = { type: 'now' };
        showYesNo(true);
      }
      setState('idle');
      return;
    }
    startListening();
  }

  function onClick(e) {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    if (act === 'family') {
      active = false;
      clearInterval(remindTimer);
      stopAll();
      onFamily();
    } else if (act === 'orb') {
      showNote('');
      if (unspoken) {
        // First tap: now the browser lets us speak the reply it blocked.
        const say = unspoken;
        unspoken = null;
        stopAll();
        respond(say).then(startListening);
        return;
      }
      const orb = $('.orb');
      if (orb.classList.contains('listening')) {
        stopAll();
        setState('idle');
      } else {
        startListening(); // also stops speaking
      }
    } else if (act === 'gear') {
      const panel = $('#demo-panel');
      panel.hidden = !panel.hidden;
      btn.setAttribute('aria-expanded', String(!panel.hidden));
    } else if (act === 'demo-trigger') {
      $('#demo-panel').hidden = true;
      triggerNow();
    } else if (act === 'demo-reset') {
      if (window.confirm(Tc('confirm_erase_all'))) {
        active = false;
        clearInterval(remindTimer);
        stopAll();
        Store.clear();
        location.href = location.pathname; // back to a fresh setup
      }
    } else if (act === 'yes') fromButton(answerYes);
    else if (act === 'no') fromButton(answerNo);
  }

  function render() {
    const name = (setup.elder.name || '').split(' ')[0];
    const testTime = Clock.testTime();
    document.documentElement.lang = capLang;
    document.title = Tc('app_title');
    el.innerHTML = `
      <header class="elder-top">
        <span class="muted">${Tc('app_title')}${testTime ? ` · <span class="chip warn">${Tc('el_test_time', { time: testTime })}</span>` : ''}</span>
        <span class="elder-top-btns">
          <button type="button" class="elder-gear" data-act="gear" aria-label="${Tc('demo_title')}" aria-expanded="false">⚙</button>
          <button type="button" class="elder-x" data-act="family" aria-label="${Tc('family_screen')}">×</button>
        </span>
      </header>
      <div class="demo-panel" id="demo-panel" hidden>
        <p class="muted">${Tc('demo_title')}</p>
        <button type="button" class="btn secondary wide" data-act="demo-trigger">🔔 ${Tc('demo_trigger')}</button>
        <button type="button" class="btn ghost danger wide" data-act="demo-reset">${Tc('demo_reset')}</button>
      </div>
      <main class="elder-main">
        <button type="button" class="orb idle" data-act="orb" aria-label="${Tc('el_idle')}">
          <span class="orb-icon" aria-hidden="true">🎤</span>
        </button>
        <p class="orb-state" id="orb-state">${Tc('el_idle')}</p>
        <p class="elder-caption" id="el-caption" data-kind="hello" aria-live="polite">${Tc('el_hello', { name })}</p>
        <a class="btn call-112" id="el-112" href="tel:112" hidden>📞 ${Tc('el_call_112')}</a>
        <p class="elder-heard" id="el-heard" hidden></p>
        <div class="yesno" id="el-yesno" hidden>
          <button type="button" class="btn yes" data-act="yes">${Tc('el_yes')}</button>
          <button type="button" class="btn no" data-act="no">${Tc('el_no')}</button>
        </div>
        <p class="note" id="el-note" hidden></p>
        <p class="elder-hint">${Tc('el_hint')}</p>
      </main>`;
  }

  function start(container, theSetup, toFamily) {
    setup = theSetup;
    onFamily = toFamily;
    voiceLang = isReadyLang(setup.elder.voiceLang) ? setup.elder.voiceLang : 'hi';
    capLang = isReadyLang(setup.elder.screenLang) ? setup.elder.screenLang : voiceLang;
    question = null;
    pendingDose = null;
    unspoken = null;
    busy = false;
    active = true;
    // Check for due reminders now and every 15 seconds while this screen is open.
    clearInterval(remindTimer);
    remindTimer = setInterval(checkReminders, 15000);
    setTimeout(checkReminders, 1200);
    container.innerHTML = '';
    el = document.createElement('div');
    el.className = 'screen elder';
    container.appendChild(el);
    el.addEventListener('click', onClick);
    render();
    if (Voice.canListen()) {
      startListening(); // opens straight into listening
    } else {
      showNote(Tc('el_no_mic'));
      ask({ type: 'now' }, (T) => T('el_offer_now_q')).then(() => setState('idle'));
    }
  }

  return { start };
})();
