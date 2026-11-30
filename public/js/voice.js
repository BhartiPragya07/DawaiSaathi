// One voice module for all speech. Engines are swappable: register another
// engine later and call Voice.use(name). Today only the browser engine exists.
const Voice = (() => {
  const engines = {};
  let active = null;

  function register(name, engine) {
    engines[name] = engine;
    if (!active) active = name;
  }

  function use(name) {
    if (engines[name]) active = name;
  }

  function engine() {
    return engines[active];
  }

  return {
    register,
    use,
    supported: () => !!engine() && engine().supported(),
    // Resolves to { supported, hasVoice, fallbackLang }.
    check: (langCode) => engine().check(langCode),
    // Resolves to { ok } when speech ends. Never rejects.
    speak: (text, langCode) => engine().speak(text, langCode),
    stop: () => engine() && engine().stop(),
  };
})();

// Browser engine: the built-in speechSynthesis API.
Voice.register('browser', (() => {
  const FALLBACK = { hi: 'en', en: 'hi' };

  function supported() {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  // Voices load asynchronously in Chrome, so wait briefly for them.
  function getVoices() {
    return new Promise((resolve) => {
      const now = speechSynthesis.getVoices();
      if (now.length) return resolve(now);
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        resolve(speechSynthesis.getVoices());
      };
      speechSynthesis.addEventListener('voiceschanged', finish, { once: true });
      setTimeout(finish, 1500);
    });
  }

  function findVoice(voices, code) {
    const bcp = langInfo(code).bcp47.toLowerCase();
    const norm = (v) => v.lang.replace('_', '-').toLowerCase();
    return voices.find((v) => norm(v) === bcp) || voices.find((v) => norm(v).startsWith(code + '-') || norm(v) === code);
  }

  // Pick a voice for a language. No voice for it: use a Hindi or English voice.
  async function pick(code) {
    if (!supported()) return { supported: false, voice: null, fallbackLang: null };
    const voices = await getVoices();
    let voice = findVoice(voices, code);
    let fallbackLang = null;
    if (!voice && FALLBACK[code]) {
      voice = findVoice(voices, FALLBACK[code]);
      if (voice) fallbackLang = FALLBACK[code];
    }
    return { supported: true, voice, fallbackLang };
  }

  async function check(code) {
    const p = await pick(code);
    return { supported: p.supported, hasVoice: !!p.voice && !p.fallbackLang, fallbackLang: p.fallbackLang };
  }

  async function speak(text, code) {
    const p = await pick(code);
    if (!p.supported) return { ok: false };
    return new Promise((resolve) => {
      let settled = false;
      const done = (ok) => {
        if (settled) return;
        settled = true;
        resolve({ ok });
      };
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = p.voice ? p.voice.lang : langInfo(code).bcp47;
      if (p.voice) u.voice = p.voice;
      u.rate = 0.9; // a little slower for older listeners
      u.onend = () => done(true);
      u.onerror = () => done(false);
      speechSynthesis.speak(u);
      // Some browsers never fire onend; do not hang forever.
      setTimeout(() => done(true), 2000 + text.length * 120);
    });
  }

  function stop() {
    if (supported()) speechSynthesis.cancel();
  }

  return { supported, check, speak, stop };
})());
