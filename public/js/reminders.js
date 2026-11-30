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

  return { TIMES, DEFAULTS, PRESETS, settings, leadMinutes, due };
})();

if (typeof module !== 'undefined') module.exports = Reminders;
