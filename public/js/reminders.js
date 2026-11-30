// Slice 5: works out which reminder is due right now. No screen code here.
// Two kinds: a heads-up before a dose (30/15/5 min or custom), and the dose itself.
const Reminders = (() => {
  const TIMES = ['morning', 'afternoon', 'evening', 'night'];
  const DEFAULTS = {
    times: { morning: '08:00', afternoon: '14:00', evening: '18:00', night: '21:00' },
    presets: [15], // minutes before
    custom: null, // { value, unit: 'min' | 'hour' }
  };
  const PRESETS = [30, 15, 5];
  const DOSE_WINDOW_MIN = 90; // a dose reminder can start up to 90 min after its time

  // Older setups have no reminder settings: use the defaults.
  function settings(setup) {
    const r = (setup && setup.reminders) || {};
    return {
      times: { ...DEFAULTS.times, ...(r.times || {}) },
      presets: Array.isArray(r.presets) ? r.presets.map(Number) : DEFAULTS.presets.slice(),
      custom: r.custom && Number(r.custom.value) > 0 ? { value: Number(r.custom.value), unit: r.custom.unit === 'hour' ? 'hour' : 'min' } : null,
    };
  }

  // All heads-up lead times in minutes, smallest first.
  function leadMinutes(setup) {
    const s = settings(setup);
    const list = s.presets.slice();
    if (s.custom) list.push(s.custom.unit === 'hour' ? s.custom.value * 60 : s.custom.value);
    return [...new Set(list.filter((n) => n > 0))].sort((a, b) => a - b);
  }

  // The calendar day the doses belong to (before 5 AM still counts as last night).
  function baseDate(now) {
    const d = new Date(now);
    if (d.getHours() < 5) d.setDate(d.getDate() - 1);
    d.setHours(0, 0, 0, 0);
    return d;
  }

  function timeOn(base, hhmm) {
    const [h, m] = String(hhmm).split(':').map(Number);
    const d = new Date(base);
    d.setHours(h || 0, m || 0, 0, 0);
    return d;
  }

  // Returns the reminder due now, or null.
  // meds: active confirmed medicines; isTaken(day, slot, id); state: saved reminder log.
  function due(now, setup, meds, day, isTaken, state) {
    const s = settings(setup);
    const base = baseDate(now);
    const leads = leadMinutes(setup);
    for (const slot of TIMES) {
      const untaken = meds.filter((m) => m.times.includes(slot) && !isTaken(day, slot, m.id));
      if (!untaken.length) continue;
      const doseAt = timeOn(base, s.times[slot]);
      if (now >= doseAt) {
        const key = `${day}|${slot}|dose`;
        const st = state[key] || {};
        if (st.status) continue; // already done or missed
        if (now - doseAt >= DOSE_WINDOW_MIN * 60000) continue;
        if (!st.firedAt || (st.nextAt && now >= new Date(st.nextAt))) {
          return { type: 'dose', slot, day, key, meds: untaken, doseAt };
        }
        continue;
      }
      // Before the dose: only the nearest heads-up that has started.
      const started = leads.filter((l) => now >= doseAt - l * 60000);
      if (!started.length) continue;
      const lead = Math.min(...started);
      const key = `${day}|${slot}|pre${lead}`;
      if (state[key]) continue;
      return {
        type: 'pre', slot, day, key,
        alsoKeys: started.filter((l) => l !== lead).map((l) => `${day}|${slot}|pre${l}`),
        meds: untaken,
        minutesLeft: Math.max(1, Math.round((doseAt - now) / 60000)),
        doseAt,
      };
    }
    return null;
  }

  // ---------- slice 6: running low ----------
  function doseCount(dose) {
    const d = String(dose).trim();
    if (d === '½') return 0.5;
    return /^\d+(\.\d+)?$/.test(d) ? Number(d) : 0;
  }

  // Whole days of tablets left, or null when it cannot be counted (e.g. "5 ml").
  function daysLeft(m) {
    const perDay = doseCount(m.dose) * ((m.times && m.times.length) || 0);
    if (m.left == null || m.left === '') return null; // no count given (e.g. syrup)
    return perDay > 0 ? Math.floor(Number(m.left) / perDay) : null;
  }

  // Days left in a fixed course (e.g. 5 days), or null for ongoing medicines.
  function courseDaysLeft(m, confirmedAt, now) {
    if (m.durType !== 'days' || !m.days) return null;
    const end = new Date(confirmedAt || 0);
    end.setDate(end.getDate() + Number(m.days));
    return Math.max(0, Math.ceil((end - now) / 86400000));
  }

  // Running low: 3 days or fewer left, unless that is enough to finish the course.
  function isLow(m, confirmedAt, now) {
    const d = daysLeft(m);
    if (d == null) return false;
    const course = courseDaysLeft(m, confirmedAt, now);
    if (course != null && (course === 0 || d >= course)) return false;
    return d <= 3;
  }

  // ---------- slice 6: appointments ----------
  const apptAt = (a) => new Date(`${a.date}T${a.time}`);

  // Day before (from 9 AM) and morning of (from 6 AM), each once.
  function apptDue(now, appts, state) {
    const upcoming = (appts || []).filter((a) => apptAt(a) > now).sort((a, b) => apptAt(a) - apptAt(b));
    for (const a of upcoming) {
      const at = apptAt(a);
      const morning = new Date(at);
      morning.setHours(6, 0, 0, 0);
      const dayBefore = new Date(morning);
      dayBefore.setDate(dayBefore.getDate() - 1);
      dayBefore.setHours(9, 0, 0, 0);
      const kMorning = `appt|${a.id}|morning`;
      const kBefore = `appt|${a.id}|daybefore`;
      if (now >= morning && !state[kMorning]) return { type: 'appt', when: 'today', appt: a, key: kMorning, alsoKeys: [kBefore] };
      const midnight = new Date(at);
      midnight.setHours(0, 0, 0, 0);
      if (now >= dayBefore && now < midnight && !state[kBefore]) return { type: 'appt', when: 'tomorrow', appt: a, key: kBefore, alsoKeys: [] };
    }
    return null;
  }

  function nextAppt(now, appts) {
    return (appts || []).filter((a) => apptAt(a) > now).sort((a, b) => apptAt(a) - apptAt(b))[0] || null;
  }

  // "11 AM" / "सुबह 11 बजे"
  function fmtTime(hhmm, lang) {
    const [h, m] = String(hhmm).split(':').map(Number);
    const h12 = h % 12 || 12;
    const mm = m ? `:${String(m).padStart(2, '0')}` : '';
    if (lang === 'hi') {
      const part = h < 12 ? 'सुबह' : h < 16 ? 'दोपहर' : h < 20 ? 'शाम' : 'रात';
      return `${part} ${h12}${mm} बजे`;
    }
    return `${h12}${mm} ${h < 12 ? 'AM' : 'PM'}`;
  }

  // "Today" / "Tomorrow" / "5 December"
  function fmtDay(dateStr, now, T, lang) {
    const d = new Date(`${dateStr}T00:00`);
    const today = new Date(now);
    today.setHours(0, 0, 0, 0);
    const diff = Math.round((d - today) / 86400000);
    if (diff === 0) return T('day_today');
    if (diff === 1) return T('day_tomorrow');
    return d.toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'long' });
  }

  return {
    TIMES, DEFAULTS, PRESETS, settings, leadMinutes, due,
    doseCount, daysLeft, courseDaysLeft, isLow, apptAt, apptDue, nextAppt, fmtTime, fmtDay,
  };
})();

if (typeof module !== 'undefined') module.exports = Reminders;
