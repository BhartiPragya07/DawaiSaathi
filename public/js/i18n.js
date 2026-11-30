// All on-screen and spoken text lives here, keyed by language code.
// To add a language later: add its strings below and set ready: true in LANGUAGES.

const LANGUAGES = [
  { code: 'en', name: 'English', native: 'English', bcp47: 'en-IN', ready: true },
  { code: 'hi', name: 'Hindi', native: 'हिन्दी', bcp47: 'hi-IN', ready: true },
  { code: 'bn', name: 'Bengali', native: 'বাংলা', bcp47: 'bn-IN', ready: false },
  { code: 'mr', name: 'Marathi', native: 'मराठी', bcp47: 'mr-IN', ready: false },
  { code: 'ta', name: 'Tamil', native: 'தமிழ்', bcp47: 'ta-IN', ready: false },
  { code: 'te', name: 'Telugu', native: 'తెలుగు', bcp47: 'te-IN', ready: false },
  { code: 'kn', name: 'Kannada', native: 'ಕನ್ನಡ', bcp47: 'kn-IN', ready: false },
  { code: 'ml', name: 'Malayalam', native: 'മലയാളം', bcp47: 'ml-IN', ready: false },
  { code: 'gu', name: 'Gujarati', native: 'ગુજરાતી', bcp47: 'gu-IN', ready: false },
  { code: 'pa', name: 'Punjabi', native: 'ਪੰਜਾਬੀ', bcp47: 'pa-IN', ready: false },
  { code: 'or', name: 'Odia', native: 'ଓଡ଼ିଆ', bcp47: 'or-IN', ready: false },
];

const STRINGS = {
  en: {
    app_title: 'Dawai Saathi',
    setup_title: 'Setup',
    step_of: 'Step {n} of {total}',
    step1_title: 'Languages',
    step2_title: 'About the elder',
    step3_title: 'Family contacts',
    step4_title: 'Check and save',

    your_screen_lang: 'Your screen language',
    your_screen_lang_help: 'The language you read on this screen.',
    elder_voice_lang: "Elder's voice language",
    elder_voice_lang_help: 'The app speaks and listens to the elder in this language.',
    elder_screen_lang: "Elder's screen language",
    elder_screen_lang_help: "Captions on the elder's screen use this language.",
    coming_soon: 'Coming soon',
    hear_sample: 'Hear a sample',
    voice_sample: 'Namaste. I am Dawai Saathi. I will remind you when it is time for your medicine.',
    no_voice_note: 'This device has no {lang} voice. Showing captions and using a {fallback} voice.',
    no_speech_support: 'This browser cannot speak. Captions will be shown instead.',
    sarvam_not_set: 'Sarvam key not set, using basic voice',

    elder_name: "Elder's name",
    name_ph: 'e.g. Ramesh Sharma',
    elder_age: 'Age',
    elder_phone: "Elder's phone number",
    phone_ph: '10-digit mobile number',
    phone_type: 'Type of phone',
    phone_smart: 'Smartphone (uses the app)',
    phone_basic: 'Basic keypad phone (gets a call)',

    contact_n: 'Contact {n}',
    contact_name: 'Name',
    contact_name_ph: 'e.g. Priya',
    contact_relation: 'Relation',
    relation_ph: 'e.g. Daughter',
    contact_phone: 'Phone number',
    alert_by: 'Send alerts by',
    alert_message: 'Message',
    alert_call: 'Call',
    alert_both: 'Both',
    alert_lang: 'Alert language',
    add_contact: '+ Add another contact',
    remove: 'Remove',
    max_contacts: 'You can add up to {n} contacts.',

    back: 'Back',
    next: 'Next',
    save: 'Save setup',
    save_changes: 'Save changes',
    cancel: 'Cancel',
    edit: 'Edit',
    fill_sample: 'Fill sample',
    years: '{n} years',
    optional: 'optional',

    err_required: 'Please fill this in.',
    err_age: 'Enter an age between 18 and 120.',
    err_phone: 'Enter a 10-digit Indian mobile number.',
    err_fix: 'Please fix the highlighted fields.',
    save_failed: 'Could not save on this device. Storage may be full or blocked.',

    saved_title: 'Setup complete',
    saved_body: 'Saved on this device.',
    edit_setup: 'Edit setup',
    erase_setup: 'Erase setup',
    confirm_erase: 'Erase the whole setup on this device? This cannot be undone.',
  },

  hi: {
    app_title: 'दवाई साथी',
    setup_title: 'सेटअप',
    step_of: 'चरण {n} / {total}',
    step1_title: 'भाषा',
    step2_title: 'बुज़ुर्ग की जानकारी',
    step3_title: 'परिवार के संपर्क',
    step4_title: 'जाँचें और सेव करें',

    your_screen_lang: 'आपकी स्क्रीन की भाषा',
    your_screen_lang_help: 'इस स्क्रीन पर आप जो भाषा पढ़ेंगे।',
    elder_voice_lang: 'बुज़ुर्ग की बोलने की भाषा',
    elder_voice_lang_help: 'ऐप बुज़ुर्ग से इसी भाषा में बोलेगा और सुनेगा।',
    elder_screen_lang: 'बुज़ुर्ग की स्क्रीन की भाषा',
    elder_screen_lang_help: 'बुज़ुर्ग की स्क्रीन पर कैप्शन इसी भाषा में होंगे।',
    coming_soon: 'जल्द आ रहा है',
    hear_sample: 'नमूना सुनें',
    voice_sample: 'नमस्ते। मैं दवाई साथी हूँ। दवाई का समय होने पर मैं आपको याद दिलाऊँगा।',
    no_voice_note: 'इस डिवाइस में {lang} आवाज़ नहीं है। कैप्शन दिखा रहे हैं और {fallback} आवाज़ का उपयोग कर रहे हैं।',
    no_speech_support: 'यह ब्राउज़र बोल नहीं सकता। इसकी जगह कैप्शन दिखाए जाएँगे।',
    sarvam_not_set: 'Sarvam key सेट नहीं है, साधारण आवाज़ का उपयोग हो रहा है',

    elder_name: 'बुज़ुर्ग का नाम',
    name_ph: 'जैसे रमेश शर्मा',
    elder_age: 'उम्र',
    elder_phone: 'बुज़ुर्ग का फ़ोन नंबर',
    phone_ph: '10 अंकों का मोबाइल नंबर',
    phone_type: 'फ़ोन का प्रकार',
    phone_smart: 'स्मार्टफ़ोन (ऐप चलाएँगे)',
    phone_basic: 'साधारण कीपैड फ़ोन (कॉल आएगी)',

    contact_n: 'संपर्क {n}',
    contact_name: 'नाम',
    contact_name_ph: 'जैसे प्रिया',
    contact_relation: 'रिश्ता',
    relation_ph: 'जैसे बेटी',
    contact_phone: 'फ़ोन नंबर',
    alert_by: 'अलर्ट कैसे भेजें',
    alert_message: 'मैसेज',
    alert_call: 'कॉल',
    alert_both: 'दोनों',
    alert_lang: 'अलर्ट की भाषा',
    add_contact: '+ एक और संपर्क जोड़ें',
    remove: 'हटाएँ',
    max_contacts: 'आप ज़्यादा से ज़्यादा {n} संपर्क जोड़ सकते हैं।',

    back: 'पीछे',
    next: 'आगे',
    save: 'सेटअप सेव करें',
    save_changes: 'बदलाव सेव करें',
    cancel: 'रद्द करें',
    edit: 'बदलें',
    fill_sample: 'नमूना भरें',
    years: '{n} वर्ष',
    optional: 'वैकल्पिक',

    err_required: 'कृपया यह भरें।',
    err_age: '18 से 120 के बीच उम्र लिखें।',
    err_phone: '10 अंकों का भारतीय मोबाइल नंबर लिखें।',
    err_fix: 'कृपया लाल रंग वाले खाने ठीक करें।',
    save_failed: 'इस डिवाइस पर सेव नहीं हो सका। स्टोरेज भरा या बंद हो सकता है।',

    saved_title: 'सेटअप पूरा हुआ',
    saved_body: 'इस डिवाइस पर सेव हो गया।',
    edit_setup: 'सेटअप बदलें',
    erase_setup: 'सेटअप मिटाएँ',
    confirm_erase: 'इस डिवाइस से पूरा सेटअप मिटाएँ? यह वापस नहीं होगा।',
  },
};

// Translate a key. Falls back to English, then to the key itself.
function t(lang, key, vars) {
  const table = STRINGS[lang] || STRINGS.en;
  const text = table[key] != null ? table[key] : (STRINGS.en[key] != null ? STRINGS.en[key] : key);
  return text.replace(/\{(\w+)\}/g, (_, k) => (vars && vars[k] != null ? vars[k] : ''));
}

function langInfo(code) {
  return LANGUAGES.find((l) => l.code === code) || LANGUAGES[0];
}

// Only languages marked ready can be chosen.
function isReadyLang(code) {
  const l = LANGUAGES.find((x) => x.code === code);
  return !!(l && l.ready && STRINGS[code]);
}
