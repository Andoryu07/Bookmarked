// Goodreads library export (CSV) → Bookmarked books and diary entries.
//
// Goodreads: My Books → Import and export → Export library. The file has one
// row per book with the shelf, rating (1–5), review, dates and ISBNs.

import { uid } from './utils.js';
import { newBook, libraryMatcher, setEdition } from './books.js';
import { lookupBook, isbnCoverUrl } from './api.js';

/** RFC 4180 CSV parser (quoted fields, escaped quotes, newlines in fields). */
export function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

const DNF_SHELVES = /^(dnf|did-not-finish|abandoned|gave-up|unfinished|stopped-reading)$/i;

/** Goodreads ISBN cells look like ="0441013597". */
const cleanIsbn = (s) => (s || '').replace(/[^\dxX]/g, '');
/** "2023/05/14" → "2023-05-14". */
const cleanDate = (s) => {
  const m = (s || '').match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/);
  return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : null;
};
const cleanReview = (s) => (s || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/\n{3,}/g, '\n\n').trim();

function formatOf(binding) {
  const b = (binding || '').toLowerCase();
  if (/audio|audible/.test(b)) return 'audio';
  if (/kindle|ebook|e-book|nook|digital/.test(b)) return 'ebook';
  return 'print';
}

/** Parse an export into plain rows. Throws if it doesn't look like Goodreads. */
export function parseGoodreads(text) {
  const rows = parseCSV(text.replace(/^﻿/, ''));
  const head = rows.shift() || [];
  const col = (name) => head.findIndex((h) => h.trim().toLowerCase() === name.toLowerCase());
  const idx = {
    id: col('Book Id'), title: col('Title'), author: col('Author'), more: col('Additional Authors'),
    isbn: col('ISBN'), isbn13: col('ISBN13'), rating: col('My Rating'), pages: col('Number of Pages'),
    year: col('Original Publication Year'), yearPub: col('Year Published'), binding: col('Binding'),
    read: col('Date Read'), added: col('Date Added'), shelves: col('Bookshelves'), shelf: col('Exclusive Shelf'),
    review: col('My Review'), notes: col('Private Notes'), count: col('Read Count'), owned: col('Owned Copies'),
  };
  if (idx.title < 0 || idx.author < 0 || idx.shelf < 0) {
    throw new Error('This doesn’t look like a Goodreads library export. Look for a file named goodreads_library_export.csv.');
  }
  const get = (r, k) => (idx[k] >= 0 ? (r[idx[k]] || '').trim() : '');
  return rows.map((r) => {
    const shelf = get(r, 'shelf');
    const shelves = get(r, 'shelves').split(',').map((x) => x.trim()).filter(Boolean);
    const dnf = DNF_SHELVES.test(shelf) || shelves.some((x) => DNF_SHELVES.test(x));
    const status = dnf ? 'dnf' : shelf === 'read' ? 'read' : shelf === 'currently-reading' ? 'reading' : shelf === 'to-read' ? 'want' : null;
    const rating = Number(get(r, 'rating')) || 0;
    return {
      goodreadsId: get(r, 'id'),
      title: get(r, 'title'),
      authors: [get(r, 'author'), ...get(r, 'more').split(',')].map((x) => x.trim()).filter(Boolean),
      isbn: cleanIsbn(get(r, 'isbn13')) || cleanIsbn(get(r, 'isbn')),
      rating: rating ? rating * 2 : null,
      pages: Number(get(r, 'pages')) || null,
      year: Number(get(r, 'year')) || Number(get(r, 'yearPub')) || null,
      format: formatOf(get(r, 'binding')),
      dateRead: cleanDate(get(r, 'read')),
      dateAdded: cleanDate(get(r, 'added')),
      status,
      tags: shelves.filter((x) => !['read', 'to-read', 'currently-reading', 'favorites'].includes(x) && !DNF_SHELVES.test(x)),
      favorite: shelves.includes('favorites'),
      review: cleanReview(get(r, 'review')),
      notes: cleanReview(get(r, 'notes')),
      readCount: Number(get(r, 'count')) || 0,
      owned: Number(get(r, 'owned')) > 0,
    };
  }).filter((x) => x.title);
}

export function summarizeRows(rows) {
  const n = (fn) => rows.filter(fn).length;
  return {
    total: rows.length,
    read: n((r) => r.status === 'read'),
    reading: n((r) => r.status === 'reading'),
    want: n((r) => r.status === 'want'),
    dnf: n((r) => r.status === 'dnf'),
    rated: n((r) => r.rating),
    reviews: n((r) => r.review),
    dated: n((r) => r.dateRead),
  };
}

/**
 * Turn rows into book + diary records. `lookup` matches books on Open Library
 * (covers, genres, author pages); otherwise they're kept as manual entries.
 * Books already in the library are updated without losing anything.
 */
export async function importRows(rows, { existing, existingReads, lookup = true, onProgress = () => {}, signal } = {}) {
  const match = libraryMatcher(existing);
  const byGoodreads = new Map(existing.filter((b) => b.goodreadsId).map((b) => [b.goodreadsId, b]));
  const readKeys = new Set(existingReads.map((e) => `${e.bookId}|${e.date}`));
  const books = [];
  const reads = [];
  const result = { added: 0, updated: 0, unmatched: 0, entries: 0 };
  let done = 0;

  async function one(row) {
    let meta = null;
    if (lookup && !byGoodreads.has(row.goodreadsId)) {
      try { meta = await lookupBook({ isbn: row.isbn, title: row.title, author: row.authors[0] }); } catch { meta = null; }
    }
    const probe = meta || { sourceId: null, title: row.title, authors: row.authors.map((name) => ({ name })) };
    let book = byGoodreads.get(row.goodreadsId) || match(probe);
    const isNew = !book;
    if (isNew) {
      const { edition, work, ...found } = meta || {};
      book = newBook(meta
        ? { ...found, ...work, publicScore: undefined, type: 'book' }
        : {
          title: row.title,
          authors: row.authors.map((name) => ({ name, key: null })),
          year: row.year,
          pages: row.pages,
          cover: isbnCoverUrl(row.isbn),
        });
      delete book.publicScore;
      if (edition) setEdition(book, edition);
      if (!meta) result.unmatched++;
      book.pages = book.pages || row.pages;
      book.status = row.status;
      book.rating = row.rating;
      book.review = row.review;
      book.favorite = row.favorite;
      book.owned = row.owned;
      book.format = row.format;
      book.tags = row.tags;
      if (row.status === 'reading') book.startedOn = row.dateAdded;
      book.addedAt = row.dateAdded ? `${row.dateAdded}T12:00:00.000Z` : new Date().toISOString();
      result.added++;
    } else {
      // Fill gaps; never overwrite what you've already recorded here.
      if (book.rating === null && row.rating) book.rating = row.rating;
      if (!book.review && row.review) book.review = row.review;
      if (!book.status || (book.status === 'want' && row.status && row.status !== 'want')) book.status = row.status || book.status;
      book.favorite = book.favorite || row.favorite;
      book.owned = book.owned || row.owned;
      book.tags = [...new Set([...(book.tags || []), ...row.tags])];
      result.updated++;
    }
    book.importedFrom = book.importedFrom || 'goodreads';
    book.goodreadsId = row.goodreadsId || book.goodreadsId;
    if (row.isbn && !book.isbn) book.isbn = row.isbn;
    book.updatedAt = new Date().toISOString();
    byGoodreads.set(row.goodreadsId, book);
    books.push(book);

    // Diary: one dated entry for the latest read (Goodreads keeps only that date).
    if ((row.status === 'read' || row.status === 'dnf') && row.dateRead && !readKeys.has(`${book.id}|${row.dateRead}`)) {
      readKeys.add(`${book.id}|${row.dateRead}`);
      reads.push({
        id: uid(),
        bookId: book.id,
        date: row.dateRead,
        started: null,
        rating: row.rating,
        reread: row.readCount > 1,
        format: row.format,
        note: row.notes,
        dnf: row.status === 'dnf',
        page: null,
        addedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      result.entries++;
    }
  }

  // A few requests at a time keeps Open Library happy.
  const queue = [...rows];
  const worker = async () => {
    while (queue.length) {
      if (signal?.aborted) return;
      await one(queue.shift());
      done++;
      onProgress(done, rows.length);
    }
  };
  await Promise.all(Array.from({ length: lookup ? 4 : 1 }, worker));
  return { books: [...new Map(books.map((b) => [b.id, b])).values()], reads, result };
}
