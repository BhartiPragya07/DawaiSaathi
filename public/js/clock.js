// The app's clock. For hand-testing, add ?at=HH:MM to the URL
// (e.g. http://localhost:3000/?at=08:00) to pretend it is that time today.
const Clock = (() => {
  let fixed = null;
  try {
    const m = (new URLSearchParams(location.search).get('at') || '').match(/^(\d{1,2}):(\d{2})$/);
    if (m && +m[1] < 24 && +m[2] < 60) fixed = [+m[1], +m[2]];
  } catch {
    /* no override */
  }

  return {
    now() {
      const d = new Date();
      if (fixed) d.setHours(fixed[0], fixed[1], 0, 0);
      return d;
    },
    testTime: () => (fixed ? `${String(fixed[0]).padStart(2, '0')}:${String(fixed[1]).padStart(2, '0')}` : null),
  };
})();
