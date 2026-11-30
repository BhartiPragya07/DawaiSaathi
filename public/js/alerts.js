// Family alerts. Nothing is really sent (no real messages or calls): each alert
// is saved with who should get it and how, for the dashboard's Alerts log.
const Alerts = (() => {
  function add(setup, type, details) {
    const list = Store.get('alerts') || [];
    const alert = {
      id: 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      at: Clock.now().toISOString(),
      type, // e.g. 'missed'
      ...details,
      to: ((setup && setup.contacts) || []).map((c) => ({ name: c.name, phone: c.phone, via: c.alertBy })),
    };
    list.push(alert);
    Store.set('alerts', list);
    return alert;
  }

  return { add, list: () => Store.get('alerts') || [] };
})();
