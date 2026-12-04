// Book metadata from Open Library (https://openlibrary.org/developers/api).
// No API key needed. Only searching and opening books that aren't in your
// library touch the network; your library itself never leaves the device.

import { cleanSubjects, genresFrom } from './genres.js';
import { matchKey } from './utils.js';
import { bookLanguage, marcOf, wantsEditions } from './lang.js';

const OL = 'https://openlibrary.org';
const COVERS = 'https://covers.openlibrary.org';
const FIELDS = [
  'key', 'title', 'subtitle', 'author_name', 'author_key', 'first_publish_year', 'cover_i',
  'number_of_pages_median', 'ratings_average', 'ratings_count', 'edition_count', 'subject',
  'already_read_count', 'want_to_read_count', 'currently_reading_count', 'publisher', 'language',
  'isbn', 'series_name',
].join(',');
const LIST_FIELDS = 'key,title,subtitle,author_name,author_key,first_publish_year,cover_i,number_of_pages_median,ratings_average,ratings_count,edition_count';
/** The best-matching edition of each work (in your language when `lang` is set). */
const EDITION_FIELDS = 'editions,editions.key,editions.title,editions.subtitle,editions.language,editions.cover_i,editions.isbn,editions.publisher,editions.publish_date';

/** Extra search parameters asking for editions in your language. */
const langParams = () => (wantsEditions() ? `&lang=${bookLanguage()}&fields=${LIST_FIELDS},${EDITION_FIELDS}` : `&fields=${LIST_FIELDS}`);

export class OfflineError extends Error {
  constructor() { super('You\'re offline. Searching needs an internet connection.'); }
}

async function getJSON(url, { timeout = 15000 } = {}) {
  if (!navigator.onLine) throw new OfflineError();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(res.status === 404 ? 'Not found on Open Library.' : `Open Library error (${res.status}). Try again in a moment.`);
    return await res.json();
  } catch (err) {
    if (err.name === 'AbortError') throw new Error('Open Library is taking too long to answer. Try again in a moment.');
    if (err instanceof TypeError) throw new Error('Couldn\'t reach Open Library. Check your connection and try again.');
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

// ---------- Helpers ----------

export const coverUrl = (id, size = 'M') => (id && id > 0 ? `${COVERS}/b/id/${id}-${size}.jpg` : null);
export const authorPhotoUrl = (id, size = 'M') => (id && id > 0 ? `${COVERS}/a/id/${id}-${size}.jpg` : null);
/** Larger version of a stored cover URL (for the book page header). */
export const coverLarge = (url) => (url && url.startsWith(COVERS) ? url.replace(/-M\.jpg$/, '-L.jpg') : url);
/** Cover for an ISBN (used by manual entries and imports when nothing else is known). */
export const isbnCoverUrl = (isbn) => (isbn ? `${COVERS}/b/isbn/${encodeURIComponent(isbn)}-M.jpg?default=false` : null);

const workId = (key) => (key || '').replace('/works/', '');
const authorId = (key) => (key || '').replace('/authors/', '');
const textOf = (v) => (typeof v === 'string' ? v : v && typeof v.value === 'string' ? v.value : '');
/** Open Library averages are 1–5 stars; we use 1–10 everywhere. */
const toTen = (avg) => (avg ? Math.round(avg * 20) / 10 : null);

/** Strip Markdown-ish links and source notes from descriptions and bios. */
function cleanText(s) {
  return textOf(s)
    .replace(/\r\n/g, '\n')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1') // [text](url) → text
    .replace(/\[\d+\]:\s*\S+/g, '') // reference links
    .replace(/-{3,}[\s\S]*$/, '') // "----------" followed by "Also contained in" lists
    .replace(/\(\[source\]\)|\(source\)/gi, '')
    .replace(/[*_]{1,2}([^*_]+)[*_]{1,2}/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const editionId = (key) => (key || '').replace('/books/', '');
const first = (v) => (Array.isArray(v) ? v[0] : v) || '';

/**
 * One edition, from a search document's `editions` or an edition record:
 * { key, title, subtitle, language ('cze'), cover, isbn, publisher, published, year, pages, format }.
 */
export function toEdition(e) {
  if (!e?.key) return null;
  const isbns = [...(e.isbn_13 || []), ...(e.isbn || []), ...(e.isbn_10 || [])];
  const published = first(e.publish_date);
  const lang = (e.languages || []).map((l) => (l.key || '').replace('/languages/', ''))[0] || first(e.language) || null;
  return {
    key: editionId(e.key),
    title: e.title || '',
    subtitle: e.subtitle || '',
    language: lang,
    cover: coverUrl(e.cover_i || (e.covers || []).find((c) => c > 0)),
    isbn: isbns.find((x) => x.length === 13) || isbns[0] || '',
    publisher: first(e.publishers || e.publisher),
    published,
    year: Number(String(published).match(/\d{4}/)?.[0]) || null,
    pages: e.number_of_pages || null,
    format: e.physical_format || '',
  };
}

/** The search document's edition, if it's in your language (or `any` is set, as for ISBN searches). */
function pickEdition(doc, any = false) {
  const ed = toEdition(doc.editions?.docs?.[0]);
  if (!ed?.title) return null;
  if (any) return ed;
  return wantsEditions() && ed.language === marcOf(bookLanguage()) ? ed : null;
}

/** A search hit in the shape shared by search results, shelves and previews. */
export function toResult(doc, { anyEdition = false } = {}) {
  const names = doc.author_name || [];
  const keys = doc.author_key || [];
  const ed = pickEdition(doc, anyEdition);
  const result = {
    type: 'book',
    sourceId: `ol:${workId(doc.key)}`,
    title: doc.title || 'Untitled',
    subtitle: doc.subtitle || '',
    authors: names.slice(0, 4).map((name, i) => ({ name, key: keys[i] || null })),
    year: doc.first_publish_year || null,
    cover: coverUrl(doc.cover_i || doc.cover_id),
    pages: doc.number_of_pages_median || null,
    publicScore: doc.ratings_count >= 3 ? toTen(doc.ratings_average) : null,
    editions: doc.edition_count || 0,
  };
  if (ed) {
    // Show the edition's title and cover; keep the work's cover if the edition has none.
    result.work = { title: result.title, subtitle: result.subtitle, cover: result.cover, pages: result.pages };
    result.title = ed.title;
    result.subtitle = ed.subtitle;
    result.cover = ed.cover || result.cover;
    result.edition = ed;
  }
  return result;
}

const isIsbn = (q) => /^(97[89])?\d{9}[\dx]$/i.test(q.replace(/[\s-]/g, ''));

// ---------- Search ----------

/** Search by title, author or ISBN. */
export async function searchBooks(query, { limit = 30 } = {}) {
  const q = query.trim();
  if (isIsbn(q)) {
    // An ISBN names one edition: show exactly that one, whatever its language.
    const data = await getJSON(`${OL}/search.json?isbn=${encodeURIComponent(q.replace(/[\s-]/g, ''))}&fields=${LIST_FIELDS},${EDITION_FIELDS}&limit=${limit}`);
    return (data.docs || []).map((d) => toResult(d, { anyEdition: true }));
  }
  const data = await getJSON(`${OL}/search.json?q=${encodeURIComponent(q)}${langParams()}&limit=${limit}`);
  return (data.docs || []).map((d) => toResult(d));
}

/** Look up a single book by ISBN (barcode scans, imports). Resolves null when unknown. */
export async function findByIsbn(isbn) {
  const clean = String(isbn || '').replace(/[^\dxX]/g, '');
  if (!clean) return null;
  const data = await getJSON(`${OL}/search.json?isbn=${clean}&fields=${LIST_FIELDS},${EDITION_FIELDS}&limit=1`);
  return data.docs?.length ? toResult(data.docs[0], { anyEdition: true }) : null;
}

/** Look up a book by title and author (imports). Resolves the best match or null. */
export async function findByTitle(title, author = '') {
  const params = `title=${encodeURIComponent(title)}${author ? `&author=${encodeURIComponent(author)}` : ''}`;
  const data = await getJSON(`${OL}/search.json?${params}${langParams()}&limit=5`);
  return data.docs?.length ? toResult(data.docs[0]) : null;
}

/** Trending books on Open Library ('daily', 'weekly', 'monthly'). */
export async function trending(period = 'weekly', limit = 24) {
  const data = await getJSON(`${OL}/trending/${period}.json?limit=${limit}`);
  return (data.works || []).map((d) => toResult(d));
}

/** Popular books for a subject (or several, all required). sort: 'readinglog' (popular), 'rating', 'new' or 'trending'. */
export async function bySubject(subject, { sort = 'readinglog', limit = 24, page = 1 } = {}) {
  const q = [].concat(subject).map((x) => `subject:"${x.replace(/"/g, '')}"`).join(' ');
  const data = await getJSON(`${OL}/search.json?q=${encodeURIComponent(q)}&sort=${sort}${langParams()}&limit=${limit}&page=${page}`);
  return { total: data.numFound || 0, list: (data.docs || []).map((d) => toResult(d)) };
}

/** Works by an author, most read first. */
export async function worksByAuthor(key, { limit = 100, sort = 'readinglog' } = {}) {
  const data = await getJSON(`${OL}/search.json?q=${encodeURIComponent(`author_key:${key}`)}&sort=${sort}${langParams()}&limit=${limit}`);
  return { total: data.numFound || 0, list: (data.docs || []).map((d) => toResult(d)) };
}

// ---------- Details ----------

/**
 * Everything we store about a book, fetched from the work record plus its
 * search document (which carries page count, ratings and reader numbers).
 */
export async function getBookDetails(sourceId) {
  const id = sourceId.replace(/^ol:/, '');
  const [work, search] = await Promise.all([
    getJSON(`${OL}/works/${id}.json`),
    getJSON(`${OL}/search.json?q=${encodeURIComponent(`key:/works/${id}`)}&fields=${FIELDS}&limit=1`).catch(() => ({ docs: [] })),
  ]);
  const doc = search.docs?.[0] || {};
  const subjects = [...(work.subjects || []), ...(doc.subject || [])];
  const authorKeys = (work.authors || []).map((a) => authorId(a.author?.key || a.key)).filter(Boolean);
  // Author names come with the search document; fetch them only if it's missing.
  let authors = (doc.author_name || []).map((name, i) => ({ name, key: doc.author_key?.[i] || null }));
  if (!authors.length && authorKeys.length) {
    authors = await Promise.all(authorKeys.slice(0, 4).map(async (key) => {
      const a = await getJSON(`${OL}/authors/${key}.json`).catch(() => null);
      return { name: a?.name || 'Unknown author', key };
    }));
  }
  const coverId = (work.covers || []).find((c) => c > 0) || doc.cover_i;
  return {
    sourceId: `ol:${id}`,
    title: work.title || doc.title || 'Untitled',
    subtitle: work.subtitle || doc.subtitle || '',
    authors: authors.slice(0, 4),
    year: doc.first_publish_year || Number(String(work.first_publish_date || '').match(/\d{4}/)?.[0]) || null,
    cover: coverUrl(coverId),
    overview: cleanText(work.description),
    firstSentence: cleanText(work.first_sentence),
    pages: doc.number_of_pages_median || null,
    subjects: cleanSubjects(subjects),
    genres: genresFrom(subjects),
    series: (doc.series_name || [])[0] || '',
    publishers: [...new Set(doc.publisher || [])].slice(0, 3),
    languages: (doc.language || []).slice(0, 6),
    editions: doc.edition_count || 0,
    isbn: (doc.isbn || []).find((x) => x.length === 13) || (doc.isbn || [])[0] || '',
    publicRating: doc.ratings_count >= 3
      ? { value: toTen(doc.ratings_average), votes: doc.ratings_count, source: 'Open Library' }
      : null,
    readers: doc.already_read_count || doc.want_to_read_count
      ? { read: doc.already_read_count || 0, want: doc.want_to_read_count || 0, reading: doc.currently_reading_count || 0 }
      : null,
    detailsFetchedAt: new Date().toISOString(),
  };
}

/**
 * Match an imported book (Goodreads) in one request: by ISBN, else by title
 * and author. Returns the metadata a search document carries (no description:
 * that's fetched when the book is first opened), or null.
 */
export async function lookupBook({ isbn = '', title = '', author = '' }) {
  const clean = String(isbn || '').replace(/[^\dxX]/g, '');
  let doc = null;
  let byIsbn = false;
  if (clean) {
    doc = (await getJSON(`${OL}/search.json?isbn=${clean}&fields=${FIELDS},${EDITION_FIELDS}&limit=1`)).docs?.[0];
    byIsbn = Boolean(doc);
  }
  if (!doc && title) {
    // Goodreads titles carry the series: "The Final Empire (Mistborn, #1)".
    const bare = title.replace(/\s*\([^)]*#\d+[^)]*\)\s*$/, '').split(':')[0].trim();
    // A general query ranks the original work first, even when Goodreads uses
    // another edition's title ("Sorcerer's Stone" vs "Philosopher's Stone").
    const q = encodeURIComponent(`${bare} ${author}`.trim());
    const norm = matchKey;
    // Only accept books by the same author (surname), never a random popular hit.
    const surname = norm(author.split(/\s+/).at(-1));
    const docs = ((await getJSON(`${OL}/search.json?q=${q}${wantsEditions() ? `&lang=${bookLanguage()}` : ''}&fields=${FIELDS},${EDITION_FIELDS}&limit=5`)).docs || [])
      .filter((d) => !surname || (d.author_name || []).some((n) => norm(n).includes(surname)));
    const same = docs.find((d) => norm(d.title) === norm(bare));
    doc = same && (same.edition_count || 0) >= (docs[0]?.edition_count || 0) ? same : docs[0];
  }
  if (!doc) return null;
  const subjects = doc.subject || [];
  return {
    // The ISBN on a Goodreads shelf is the edition you own.
    ...toResult(doc, { anyEdition: byIsbn }),
    subjects: cleanSubjects(subjects),
    genres: genresFrom(subjects),
    series: (doc.series_name || [])[0] || '',
    publishers: [...new Set(doc.publisher || [])].slice(0, 3),
    languages: (doc.language || []).slice(0, 6),
    publicRating: doc.ratings_count >= 3
      ? { value: toTen(doc.ratings_average), votes: doc.ratings_count, source: 'Open Library' }
      : null,
  };
}

// ---------- Editions ----------

/** One edition record (with page count and format, which search doesn't carry). */
export async function getEdition(key) {
  return toEdition(await getJSON(`${OL}/books/${editionId(key)}.json`));
}

/** A work's editions, up to 500 at a time: { total, list }. */
export async function getEditions(sourceId, { offset = 0, limit = 500 } = {}) {
  const id = sourceId.replace(/^ol:/, '');
  const data = await getJSON(`${OL}/works/${id}/editions.json?limit=${limit}&offset=${offset}`, { timeout: 25000 });
  return { total: data.size || 0, list: (data.entries || []).map(toEdition).filter((e) => e?.title) };
}

/** Author page data: bio, photo, dates and links. */
export async function getAuthor(key) {
  const a = await getJSON(`${OL}/authors/${key}.json`);
  const photo = (a.photos || []).find((p) => p > 0);
  const wiki = a.wikipedia || (a.links || []).find((l) => /wikipedia/.test(l.url || ''))?.url || '';
  return {
    key,
    name: a.name || a.personal_name || 'Unknown author',
    bio: cleanText(a.bio),
    photo: authorPhotoUrl(photo, 'L'),
    birth: a.birth_date || '',
    death: a.death_date || '',
    wikipedia: wiki,
    alternateNames: (a.alternate_names || []).slice(0, 4),
  };
}
