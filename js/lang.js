// The language you read in. Search results, author pages and new books use
// the title and cover of an edition in that language when Open Library has
// one (e.g. "Harry Potter a kámen mudrců" for Czech). English keeps each
// book's original edition.

const KEY = 'book-language';

/** ISO 639-1 → the MARC codes Open Library uses for edition languages. */
const MARC = {
  en: 'eng', cs: 'cze', sk: 'slo', de: 'ger', fr: 'fre', es: 'spa', it: 'ita', pt: 'por', pl: 'pol',
  nl: 'dut', sv: 'swe', da: 'dan', no: 'nor', nb: 'nor', fi: 'fin', hu: 'hun', ro: 'rum', ru: 'rus',
  uk: 'ukr', el: 'gre', tr: 'tur', ja: 'jpn', zh: 'chi', ko: 'kor', ar: 'ara', he: 'heb', hi: 'hin',
  ca: 'cat', hr: 'hrv', sr: 'srp', sl: 'slv', bg: 'bul', lt: 'lit', lv: 'lav', et: 'est', is: 'ice',
  id: 'ind', vi: 'vie', fa: 'per', la: 'lat', eo: 'epo', ga: 'gle', cy: 'wel', be: 'bel',
};
const ISO = Object.fromEntries(Object.entries(MARC).filter(([k]) => k !== 'nb').map(([k, v]) => [v, k]));

/** Languages offered in Settings, in this order. */
export const CHOICES = ['en', 'cs', 'sk', 'de', 'fr', 'es', 'it', 'pt', 'pl', 'nl', 'sv', 'da', 'no', 'fi', 'hu', 'ro', 'ru', 'uk', 'el', 'tr', 'ja', 'zh', 'ko'];

export const marcOf = (iso) => MARC[iso] || null;
export const isoOf = (marc) => ISO[marc] || null;

/** The device's language if it's one we know, else English. */
export function deviceLanguage() {
  const iso = (navigator.language || 'en').slice(0, 2).toLowerCase();
  return MARC[iso] ? (iso === 'nb' ? 'no' : iso) : 'en';
}

/** The stored choice: 'auto' or an ISO code. */
export function storedLanguage() {
  try { return localStorage.getItem(KEY) || 'auto'; } catch { return 'auto'; }
}

export function setBookLanguage(value) {
  try {
    if (value === 'auto') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, value);
  } catch { /* ignore */ }
}

/** The language to show books in (ISO code). */
export function bookLanguage() {
  const v = storedLanguage();
  return v !== 'auto' && MARC[v] ? v : deviceLanguage();
}

/** Should lists pick an edition in your language? English keeps the original edition. */
export const wantsEditions = () => bookLanguage() !== 'en';

const englishNames = typeof Intl.DisplayNames === 'function' ? new Intl.DisplayNames(['en'], { type: 'language' }) : null;

/** "Czech" for 'cs' or 'cze'. */
export function languageName(code) {
  const iso = code && code.length === 3 ? isoOf(code) : code;
  if (!iso) return code || '';
  try { return englishNames?.of(iso) || iso; } catch { return iso; }
}

/** "Čeština" — a language's name in that language. */
export function nativeName(iso) {
  try {
    const name = new Intl.DisplayNames([iso], { type: 'language' }).of(iso);
    return name.charAt(0).toLocaleUpperCase(iso) + name.slice(1);
  } catch {
    return languageName(iso);
  }
}
