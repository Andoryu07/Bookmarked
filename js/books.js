// Creating, updating and reasoning about book records.

import * as db from './db.js';
import { uid, todayISO, matchKey } from './utils.js';
import { getBookDetails } from './api.js';

/** Reading statuses ("shelves"). A book has at most one. */
export const STATUSES = {
  want: { label: 'Want to read', short: 'To read', icon: 'bookmark' },
  reading: { label: 'Reading', short: 'Reading', icon: 'bookOpen' },
  read: { label: 'Read', short: 'Read', icon: 'check' },
  dnf: { label: 'Did not finish', short: 'DNF', icon: 'flag' },
};

export const FORMATS = {
  print: { label: 'Print', icon: 'book' },
  ebook: { label: 'E-book', icon: 'tablet' },
  audio: { label: 'Audiobook', icon: 'headphones' },
};

export function newBook(details = {}) {
  return {
    id: uid(),
    type: 'book',
    sourceId: null,
    title: 'Untitled',
    subtitle: '',
    authors: [],
    year: null,
    cover: null,
    overview: '',
    pages: null,
    subjects: [],
    genres: [],
    ...details,
    status: null,
    rating: null,
    review: '',
    favorite: false,
    owned: false,
    format: 'print',
    page: null, // current page while reading
    percent: null, // current position when the page count is unknown (e-books, audiobooks)
    startedOn: null, // start date of the current read
    quotes: [],
    tags: [],
  };
}

export const authorNames = (book) => (book.authors || []).map((a) => a.name).join(', ');

/** Is this book really part of the library (vs. an opened-but-untouched preview)? */
export function inLibrary(x) {
  return Boolean(x && (x.status || x.rating !== null || x.favorite || x.owned || (x.review || '').trim() || x.quotes?.length));
}

export const isRead = (x) => Boolean(x && (x.status === 'read' || (x.timesRead || 0) > 0));

/** Reading position as { page, pages, pct (0–1 or null) }. */
export function progressOf(book) {
  const pages = book.pages || null;
  if (pages && book.page !== null && book.page !== undefined) {
    return { page: book.page, pages, pct: Math.min(1, book.page / pages) };
  }
  if (book.percent !== null && book.percent !== undefined) {
    return { page: pages ? Math.round((book.percent / 100) * pages) : null, pages, pct: book.percent / 100 };
  }
  return { page: book.page ?? null, pages, pct: book.status === 'read' ? 1 : null };
}

// ---------- Metadata refresh ----------

/** Copy fresh metadata onto a book, skipping fields the user edited by hand. */
function applyMeta(book, meta) {
  const locked = new Set(book.locked || []);
  for (const [k, v] of Object.entries(meta)) {
    if (locked.has(k)) continue;
    // Never replace something with nothing (e.g. a cover the database lost).
    if ((v === null || v === '' || (Array.isArray(v) && !v.length)) && book[k]) continue;
    book[k] = v;
  }
}

/** Re-download details for a stored book. Saved without bumping `updatedAt`. */
export async function refreshBook(book) {
  applyMeta(book, await getBookDetails(book.sourceId));
  await db.putRaw('books', book);
}

const STALE_MS = 7 * 24 * 60 * 60 * 1000;

export function isStale(book) {
  if (!book.sourceId || book.preview) return false;
  return !book.detailsFetchedAt || Date.now() - new Date(book.detailsFetchedAt).getTime() > STALE_MS;
}

/** Quietly refresh a book's details if they are stale and we're online. Never throws. */
export async function refreshIfStale(book) {
  if (!isStale(book) || !navigator.onLine) return false;
  try {
    await refreshBook(book);
    return true;
  } catch (err) {
    console.warn('Background refresh failed', err);
    return false;
  }
}

// ---------- Previews ----------

const previews = new Map();

/**
 * Load a book for its page. `ref` is a library id, or an Open Library id
 * like "ol:OL82563W" for books you haven't saved: those open as an unsaved
 * preview (`preview: true`) and only join the library once you shelve, rate
 * or favorite them (any db.put saves them).
 */
export async function loadBook(ref) {
  if (!ref.includes(':')) return db.get('books', ref);
  const own = await db.findBySource(ref);
  if (own) return own;
  if (previews.has(ref)) return previews.get(ref);
  const record = newBook(await getBookDetails(ref));
  record.preview = true;
  previews.set(ref, record);
  return record;
}

export const hasPreview = (ref) => previews.has(ref);

const normTitle = (t) => matchKey(String(t || '').replace(/^(the|a|an) /i, ''));

/**
 * Find the library copy of a search result: the same Open Library work,
 * else the same title by the same first author (other editions, manual entries).
 */
export function libraryMatcher(books) {
  const bySource = new Map();
  const byTitle = new Map();
  for (const b of books) {
    if (b.sourceId) bySource.set(b.sourceId, b);
    for (const t of new Set([b.title, b.work?.title].filter(Boolean))) byTitle.set(`${normTitle(t)}|${normTitle(b.authors?.[0]?.name)}`, b);
  }
  return (r) => bySource.get(r.sourceId) || byTitle.get(`${normTitle(r.title)}|${normTitle(r.authors?.[0]?.name)}`) || null;
}

/** Link to a book's page: the library copy if there is one, else a preview. */
export const bookHref = (result, own) => `#/book/${own ? own.id : result.sourceId}`;

/**
 * Add a search result to the library (or return the existing copy).
 * `extra` lets callers set fields such as { status: 'want' }.
 */
export async function addFromSearch(result, extra = {}) {
  const existing = await db.findBySource(result.sourceId);
  if (existing) {
    if (Object.keys(extra).length) {
      Object.assign(existing, extra);
      await db.put('books', existing);
    }
    return existing;
  }
  let details;
  try {
    details = await getBookDetails(result.sourceId);
  } catch (err) {
    if (!result.title) throw err;
    details = { ...result }; // offline or flaky: keep what the search gave us
    delete details.publicScore;
  }
  const record = newBook(details);
  Object.assign(record, extra);
  return db.put('books', record);
}

// ---------- Status changes ----------

/**
 * Move a book to a shelf and keep the related fields consistent.
 * Diary entries (finished / abandoned reads) are written by the log sheet.
 */
export function applyStatus(book, status) {
  const prev = book.status;
  book.status = status;
  if (status === 'reading') {
    if (prev !== 'reading') {
      book.startedOn = todayISO();
      // Starting again after finishing: begin from the first page.
      if (prev === 'read' || prev === 'dnf') { book.page = null; book.percent = null; }
    }
  } else {
    book.page = null;
    book.percent = null;
    book.startedOn = status === 'read' || status === 'dnf' ? book.startedOn : null;
  }
  return book;
}

export const newSessionId = uid;
