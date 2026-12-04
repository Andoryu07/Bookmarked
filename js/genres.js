// Turning Open Library's free-form subjects into something usable.
//
// Subjects on Open Library are a mix of genres, places, characters, award
// lists ("nyt:hardcover-fiction=2021-05-23") and library housekeeping
// ("Protected DAISY"). We keep a cleaned list of subjects for browsing and
// derive a short list of canonical genres for filters, stats and badges.
import { matchKey } from './utils.js';

/** Canonical genres: [name, Open Library subject used for browsing, matchers]. */
export const GENRES = [
  ['Science Fiction', 'science fiction', [/science[ -]?fiction/, /\bsci-?fi\b/, /space opera/, /cyberpunk/, /time travel/]],
  ['Fantasy', 'fantasy', [/fantasy/, /\bmagic\b/, /dragons/, /wizards/]],
  ['Mystery', 'mystery', [/myster/, /detective/, /whodunit/, /private investigators/]],
  ['Thriller', 'thriller', [/thriller/, /suspense/, /espionage/, /\bspy\b/, /spies/]],
  ['Crime', 'crime', [/\bcrime\b/, /murder/, /criminal/, /police/]],
  ['Horror', 'horror', [/horror/, /ghost stor/, /vampires/, /zombies/, /supernatural/]],
  ['Romance', 'romance', [/romance/, /love stories/]],
  ['Historical Fiction', 'historical fiction', [/historical fiction/, /fiction, historical/]],
  ['Literary Fiction', 'literary fiction', [/literary fiction/, /fiction, literary/, /psychological fiction/]],
  ['Classics', 'classic literature', [/classic/]],
  ['Dystopian', 'dystopias', [/dystopi/, /utopia/, /post-?apocalyptic/]],
  ['Adventure', 'adventure', [/adventure/]],
  ['Young Adult', 'young adult fiction', [/young adult/, /\bya\b/, /juvenile fiction/, /teen/]],
  ["Children's", 'children', [/children/, /juvenile literature/, /picture books/]],
  ['Comics & Graphic Novels', 'comics', [/comic/, /graphic novel/, /manga/]],
  ['Poetry', 'poetry', [/poetry/, /poems/]],
  ['Drama', 'drama', [/\bdrama\b/, /\bplays\b/, /tragedies/, /comedies/]],
  ['Short Stories', 'short stories', [/short stories/, /anthologies/]],
  ['Humor', 'humor', [/humou?r/, /satire/, /wit and/]],
  ['Biography & Memoir', 'biography', [/biograph/, /memoir/, /autobiograph/, /diaries/]],
  ['History', 'history', [/\bhistory\b/, /historical\b(?! fiction)/, /world war/, /civilization/]],
  ['Science', 'science', [/^science$/, /physics/, /biology/, /chemistry/, /astronomy/, /evolution/, /cosmology/, /popular works/]],
  ['Philosophy', 'philosophy', [/philosoph/, /ethics/, /stoic/]],
  ['Psychology', 'psychology', [/psycholog/, /mental health/, /\bmind\b/, /behavior/]],
  ['Self-Help', 'self-help', [/self-help/, /self help/, /personal development/, /success/, /habit/, /motivation/]],
  ['Business & Economics', 'business', [/business/, /economics/, /management/, /finance/, /entrepreneur/, /leadership/]],
  ['Politics & Society', 'political science', [/politic/, /sociology/, /social (science|conditions)/, /government/]],
  ['Religion & Spirituality', 'religion', [/religio/, /spiritual/, /christian/, /bible/, /buddhis/, /theology/]],
  ['Technology', 'computers', [/computer/, /programming/, /technology/, /software/, /internet/, /artificial intelligence/]],
  ['Mathematics', 'mathematics', [/mathemat/]],
  ['Nature', 'nature', [/\bnature\b/, /animals/, /ecology/, /environment/, /climate/]],
  ['Travel', 'travel', [/travel/, /voyages/, /description and travel/]],
  ['Art & Design', 'art', [/\bart\b/, /design/, /photography/, /architecture/, /painting/]],
  ['Music', 'music', [/\bmusic/]],
  ['Food & Cooking', 'cooking', [/cook/, /recipes/, /\bfood\b/, /gastronomy/]],
  ['Health & Fitness', 'health', [/health/, /fitness/, /nutrition/, /diet/, /medicine/]],
  ['Sports', 'sports', [/sports?\b/, /football/, /baseball/, /basketball/, /soccer/]],
  ['True Crime', 'true crime', [/true crime/]],
  ['Essays', 'essays', [/essays/]],
  ['Fiction', 'fiction', [/^fiction$/, /^fiction, general$/, /^novels?$/]],
];

const BY_NAME = new Map(GENRES.map(([name, subject]) => [name, subject]));

/** Open Library subject to browse for a genre (or the genre itself). */
export const subjectForGenre = (name) => BY_NAME.get(name) || name.toLowerCase();

// Subjects that are about the record, not the book.
const NOISE = [
  /[:=]/, /\bnyt\b/, /new york times/, /bestseller/, /best ?seller/, /award/, /reviewed/, /protected daisy/,
  /accessible book/, /in library/, /lending library/, /open library/, /staff picks/, /large type/, /large print/,
  /reading level/, /^english/, /translations? into/, /^language/, /^readers?$/, /textbooks/, /^general$/, /^ficci[oó]n/,
  /^roman/, /^romans?,/, /^novela/, /^literatura/, /^\d/, /^long now/, /^juvenile works$/, /^open_syllabus/, /^series:/,
  /internet archive/, /^american /, /^british /, /^english /, /^fiction, general$/, /^literature$/, /^nonfiction$/,
  /^fiction$/, /^juvenile (fiction|literature)$/, /^novels?$/,
];

const SMALL = new Set(['and', 'of', 'the', 'in', 'on', 'a', 'an', 'for', 'to', 'with', 'de', 'du']);
const titleCase = (s) => s.split(' ')
  .map((w, i) => (i > 0 && SMALL.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
  .join(' ');

/** Clean, de-duplicated subjects (max `limit`), most specific first as given. */
export function cleanSubjects(subjects = [], limit = 14) {
  const seen = new Set();
  const out = [];
  for (const raw of subjects) {
    if (typeof raw !== 'string') continue;
    // BISAC style "Fiction / Thrillers / Suspense" → "Suspense"
    const s = raw.split(' / ').pop().replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim().replace(/[.;,]+$/, '');
    const low = s.toLowerCase();
    if (!s || s.length > 40 || NOISE.some((re) => re.test(low))) continue;
    // "Fiction, science fiction, general" → "Science fiction"
    const parts = low.split(',').map((p) => p.trim()).filter((p) => p && !['fiction', 'general', 'juvenile fiction'].includes(p));
    const key = matchKey(parts[0] || low);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(titleCase(parts[0] || low));
    if (out.length >= limit) break;
  }
  return out;
}

/** Canonical genres (max `limit`) found in a list of subjects. */
export function genresFrom(subjects = [], limit = 4) {
  const lows = subjects.filter((s) => typeof s === 'string').map((s) => s.toLowerCase());
  const scores = new Map();
  for (const [name, , matchers] of GENRES) {
    let hits = 0;
    lows.forEach((s, i) => { if (matchers.some((re) => re.test(s))) hits += 1 + Math.max(0, 10 - i) / 10; });
    if (hits) scores.set(name, hits);
  }
  // A generic "Fiction" tag only when nothing more specific was found.
  if (scores.size > 1) scores.delete('Fiction');
  return [...scores.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([name]) => name);
}
