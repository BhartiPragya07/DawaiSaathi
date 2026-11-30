// Saves app data in this browser (localStorage). Never throws.
const Store = (() => {
  const KEY = 'dawaiSaathi.v1';

  function load() {
    try {
      return JSON.parse(localStorage.getItem(KEY)) || {};
    } catch {
      return {};
    }
  }

  function save(data) {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
      return true;
    } catch {
      return false;
    }
  }

  return {
    get(name) {
      return load()[name];
    },
    set(name, value) {
      const data = load();
      data[name] = value;
      return save(data);
    },
    clear() {
      try {
        localStorage.removeItem(KEY);
      } catch {
        /* storage blocked: nothing to clear */
      }
    },
  };
})();
