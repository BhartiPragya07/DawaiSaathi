// App entry and navigation.
// The elder screen is home. "×" asks for the PIN, then opens the family dashboard.
(() => {
  const root = document.getElementById('app');

  const getSetup = () => {
    const s = Store.get('setup');
    return s && s.elder && Array.isArray(s.contacts) ? s : null;
  };

  function hooks(setup) {
    return {
      toElder: () => openElder(setup),
      toPrescription: () => openPrescription(setup),
      toConfirm: () => openConfirm(setup, true),
      toSetup: (step) => Setup.start(root, setup, (saved) => openDashboard(saved, 'settings'), {
        step,
        onCancel: () => openDashboard(setup, 'settings'),
      }),
      onErase: () => {
        Voice.stop();
        Store.clear();
        boot();
      },
    };
  }

  function openDashboard(setup, tab) {
    Dashboard.start(root, setup, hooks(setup), { tab });
  }

  function openPrescription(setup) {
    Prescription.start(root, setup, (saved) => (saved ? openConfirm(setup, true) : openDashboard(setup, 'meds')));
  }

  function openConfirm(setup, autoRead) {
    Confirm.start(root, setup, () => openDashboard(setup, 'today'), () => openPrescription(setup), { autoRead });
  }

  // Home for the elder: straight into listening. "×" needs the PIN.
  function openElder(setup) {
    Elder.start(root, setup, () => {
      Dashboard.lock(root, setup, () => openDashboard(setup, 'today'), () => openElder(setup));
    });
  }

  function boot() {
    const setup = getSetup();
    if (setup) openElder(setup);
    // First run: whoever sets it up goes on to the dashboard to add the prescription.
    else Setup.start(root, null, (saved) => openDashboard(saved, 'meds'));
  }

  boot();
})();
