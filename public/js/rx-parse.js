// Turns typed prescription text into medicine rows. One medicine per line.
// Never guesses silently: anything it could not find, or had to assume,
// is listed in `uncertain` so the form can mark it "Please check".
const RxParse = (() => {
  const TIMES = ['morning', 'afternoon', 'evening', 'night'];

  const FORM_WORDS = [
    [/\b(tab|tabs|tablet|tablets|tbl)\b|गोली/i, 'tablet'],
    [/\b(cap|caps|capsule|capsules)\b|कैप्सूल/i, 'capsule'],
    [/\b(syp|syr|syrup|suspension)\b|सिरप/i, 'syrup'],
    [/\b(inj|injection)\b|इंजेक्शन/i, 'injection'],
    [/\b(drop|drops|gtt)\b/i, 'drops'],
    [/\b(inhaler|puffs?|rotacaps?)\b/i, 'inhaler'],
    [/\b(cream|ointment|oint|gel)\b/i, 'cream'],
  ];

  const WORD_TIMES = [
    [/\b(morning|subah|breakfast)\b|सुबह|नाश्त/i, 'morning'],
    [/\b(afternoon|noon|lunch|dopahar|dophar)\b|दोपहर/i, 'afternoon'],
    [/\b(evening|shaam|sham)\b|शाम/i, 'evening'],
    [/\b(night|bedtime|raat|dinner)\b|रात/i, 'night'],
  ];

  // Common prescription shorthand.
  const ABBR = [
    [/\bqid\b/i, ['morning', 'afternoon', 'evening', 'night'], false],
    [/\b(tds|tid)\b|thrice (a day|daily)|3 times (a day|daily)/i, ['morning', 'afternoon', 'night'], false],
    [/\b(bd|bid)\b|twice (a day|daily)|2 times (a day|daily)/i, ['morning', 'night'], false],
    [/\b(hs)\b/i, ['night'], false],
    [/\b(od|qd)\b|once (a day|daily)/i, ['morning'], true], // "once daily": time is a guess
  ];

  const FORM_PREFIX = /^(tab|tabs|tablet|cap|caps|capsule|syp|syr|syrup|inj|injection)\b\.?\s*/i;
  const FORM_SUFFIX = /\s+(tab|tabs|tablet|tablets|cap|caps|capsule|capsules)\.?$/i;

  function normCount(s) {
    const v = String(s).toLowerCase();
    if (v === '½' || v === '1/2' || v === 'half' || v === '0.5') return '½';
    if (v === 'one' || v === 'ek') return '1';
    if (v === 'two' || v === 'do') return '2';
    return v;
  }

  function cleanName(s) {
    return s.replace(FORM_PREFIX, '').replace(FORM_SUFFIX, '').replace(/[\s,.:;\-–(]+$/, '').trim();
  }

  function parseLine(line) {
    const text = line.replace(/^\s*(?:\d+\s*[.)]|[-*•])\s+/, '').trim();
    const unc = new Set();
    const med = {
      name: '', strength: '', form: 'tablet', dose: '', times: [], food: '',
      durType: 'ongoing', days: '', left: '', notes: '',
    };

    // Name and strength: the name is what comes before the strength.
    let rest;
    const sm = text.match(/(\d+(?:\.\d+)?)\s*(mg|mcg|µg|gm|g|ml|iu|units?|%)(?![a-z])/i);
    if (sm) {
      const unit = sm[2].toLowerCase() === 'iu' ? 'IU' : sm[2].toLowerCase();
      med.strength = unit === '%' ? `${sm[1]}%` : `${sm[1]} ${unit}`;
      med.name = cleanName(text.slice(0, sm.index));
      rest = text.slice(sm.index + sm[0].length);
    } else {
      unc.add('strength');
      // No strength: the name runs until a comma, a number or a keyword.
      const head = text.replace(FORM_PREFIX, '');
      const stop = head.search(/[,;(\d]|\s-\s|\b(morning|afternoon|evening|night|before|after|with|daily|once|twice|od|bd|tds|hs|subah|raat)\b|सुबह|दोपहर|शाम|रात|खाने/i);
      med.name = cleanName(stop === -1 ? head : head.slice(0, stop));
      rest = stop === -1 ? '' : head.slice(stop);
      unc.add('name');
    }
    if (!med.name) unc.add('name');

    let work = ` ${rest} `;
    const take = (re) => {
      const m = work.match(re);
      if (m) work = work.replace(m[0], ' ');
      return m;
    };

    // Tablets left.
    let m = take(/(\d+)\s*(?:tablets?|tabs?|capsules?|caps?|pills?|गोलियाँ|गोली)?\s*(?:left|remaining|in stock|bachi|baki|बची|बाकी)/i)
      || take(/(?:left|remaining|stock|qty|quantity)\s*[:=-]?\s*(\d+)/i);
    if (m) med.left = m[1];
    else {
      m = take(/\((\d+)\s*(?:tablets?|tabs?|capsules?|caps?)\)/i);
      if (m) med.left = m[1];
      unc.add('left');
    }

    // Form.
    const formHit = FORM_WORDS.find(([re]) => re.test(text));
    if (formHit) med.form = formHit[1];
    else unc.add('form');

    // How long.
    if ((m = take(/(?:for|x|×)?\s*(\d+)\s*(?:days?|din|दिन)(?![a-z])/i))) {
      med.durType = 'days'; med.days = m[1];
    } else if ((m = take(/(?:for|x|×)?\s*(\d+)\s*(?:weeks?|wks?|hafte|हफ्ते)(?![a-z])/i))) {
      med.durType = 'days'; med.days = String(Number(m[1]) * 7);
    } else if ((m = take(/(?:for|x|×)?\s*(\d+)\s*(?:months?|mahine|महीने)(?![a-z])/i))) {
      med.durType = 'days'; med.days = String(Number(m[1]) * 30); unc.add('duration');
    } else if (take(/ongoing|continue|continuous|long[- ]term|lifelong|regular|lagatar|जारी|लगातार/i)) {
      med.durType = 'ongoing';
    } else {
      unc.add('duration');
    }

    // Time of day: 1-0-1 style first, then shorthand, then words.
    const dash = work.match(/(?<![\d.])([01]|½|1\/2)\s*-\s*([01]|½|1\/2)\s*-\s*([01]|½|1\/2)(?:\s*-\s*([01]|½|1\/2))?(?![\d/])/);
    if (dash) {
      const parts = dash.slice(1).filter((p) => p !== undefined);
      const slots = parts.length === 4 ? TIMES : ['morning', 'afternoon', 'night'];
      med.times = slots.filter((_, i) => parts[i] !== '0');
      const firstOn = parts.find((p) => p !== '0');
      if (firstOn) med.dose = normCount(firstOn);
      work = work.replace(dash[0], ' ');
    } else {
      const abbr = ABBR.find(([re]) => re.test(work));
      if (abbr) {
        med.times = abbr[1].slice();
        if (abbr[2]) unc.add('times');
      } else {
        const found = new Set(WORD_TIMES.filter(([re]) => re.test(work)).map(([, tm]) => tm));
        med.times = TIMES.filter((tm) => found.has(tm));
      }
    }
    if (!med.times.length) unc.add('times');

    // Food.
    const lower = work.toLowerCase();
    const foods = [];
    if (/\bbefore\b|empty stomach|\bac\b|pehle|पहले|khali pet|खाली पेट/.test(lower)) foods.push('before');
    if (/\bafter\b|\bpc\b|baad|बाद/.test(lower)) foods.push('after');
    if (/\bwith (food|meals?|lunch|dinner|breakfast)\b|saath|साथ/.test(lower)) foods.push('with');
    if (/any ?time|irrespective|regardless/.test(lower)) foods.push('any');
    if (foods.length === 1) med.food = foods[0];
    else unc.add('food');

    // Amount per dose (if 1-0-1 did not already give it).
    if (!med.dose) {
      const withUnit = work.match(/(\d+(?:\.\d+)?|½|1\/2|half|one|two)\s*(tablets?|tabs?|capsules?|caps?|ml|puffs?|drops?|गोली)(?![a-z])/i);
      const beforeTime = work.match(/(?:^|\s)(\d|½|1\/2|half|one|two)\s+(?:(?:in the|at|every)\s+)?(morning|afternoon|evening|night|subah|raat|shaam|dopahar)/i);
      if (withUnit) {
        const unit = withUnit[2].toLowerCase();
        const n = normCount(withUnit[1]);
        med.dose = /^ml$|puff|drop/.test(unit) ? `${n} ${unit}` : n;
      } else if (beforeTime) {
        med.dose = normCount(beforeTime[1]);
      } else {
        med.dose = '1';
        unc.add('dose');
      }
    }

    // Syrups and drops: "10 ml" is the amount per dose, not a strength.
    if (['syrup', 'drops'].includes(med.form) && /ml$/.test(med.strength) && unc.has('dose')) {
      med.dose = med.strength;
      med.strength = '';
      unc.delete('dose');
      unc.delete('strength');
    }
    // Only tablets, capsules and injections are counted one by one; for the rest the count is optional.
    if (!['tablet', 'capsule', 'injection'].includes(med.form)) unc.delete('left');

    med.uncertain = [...unc];
    return med;
  }

  function parse(text) {
    return String(text || '')
      .split(/\r?\n|;/)
      .map((l) => l.trim())
      .filter((l) => /[a-zऀ-ॿ]/i.test(l))
      .filter((l) => !/^(rx|dr\.?|doctor|date|patient|age|name\s*:|diagnosis)\b/i.test(l))
      .map(parseLine)
      .filter((m) => m.name);
  }

  return { parse, parseLine };
})();

if (typeof module !== 'undefined') module.exports = RxParse;
