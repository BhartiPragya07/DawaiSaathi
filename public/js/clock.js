// The app's clock. For hand-testing, add to the URL:
//   ?at=HH:MM   pretend it is that time today (e.g. ?at=08:00)
//   &day=N      and N days from today (e.g. ?at=07:00&day=1 is tomorrow 7 AM)
const Clock = (() => {
  let fixed = null;
  let dayOffset = 0;
  try {
    const params = new URLSearchParams(location.search);
    const m = (params.get('at') || '').match(/^(\d{1,2}):(\d{2})$/);
    if (m && +m[1] < 24 && +m[2] < 60) fixed = [+m[1], +m[2]];
    const d = Number(params.get('day'));
    if (Number.isInteger(d) && Math.abs(d) <= 60) dayOffset = d;
  } catch {
    /* no override */
  }

  return {
    now() {
      const d = new Date();
      if (dayOffset) d.setDate(d.getDate() + dayOffset);
      if (fixed) d.setHours(fixed[0], fixed[1], 0, 0);
      return d;
    },
    testTime() {
      if (!fixed && !dayOffset) return null;
      const time = fixed ? `${String(fixed[0]).padStart(2, '0')}:${String(fixed[1]).padStart(2, '0')}` : '';
      return `${time}${dayOffset ? ` ${dayOffset > 0 ? '+' : ''}${dayOffset}d` : ''}`.trim();
    },
  };
})();
