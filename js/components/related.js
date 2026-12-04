// Shelves under a book page: more by the same author, and similar books.
// Loaded after the page shows, cached for the session; silently skipped offline.

import { esc } from '../utils.js';
import * as db from '../db.js';
import { worksByAuthor, bySubject } from '../api.js';
import { subjectForGenre, GENRES } from '../genres.js';
import { shelfHTML, bindShelf } from './shelf.js';
import { libraryMatcher } from '../books.js';

async function cached(key, load) {
  try {
    const hit = JSON.parse(sessionStorage.getItem(key));
    if (hit) return hit;
  } catch { /* ignore */ }
  const value = await load();
  try { sessionStorage.setItem(key, JSON.stringify(value)); } catch { /* quota: fine */ }
  return value;
}

/** Mostly Latin letters (so "Title (light novel)" in another script doesn't count). */
const isLatin = (t) => {
  const letters = (t || '').match(/\p{L}/gu) || [];
  return letters.filter((c) => /[a-z\u00c0-\u024f]/i.test(c)).length > letters.length / 2;
};
const key = (t) => (t || '').toLowerCase().replace(/^(the|a|an) /, '').replace(/[^\p{L}\p{N}]+/gu, '').slice(0, 14);

/**
 * Drop translations and repeated editions: titles in another script than the
 * book's own, and titles that start like one already in the list.
 */
function tidy(list, book) {
  const latin = isLatin(book.title);
  const seen = new Set([key(book.title)]);
  return list.filter((r) => {
    if (latin && !isLatin(r.title)) return false;
    const k = key(r.title);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export async function moreByAuthor(book, limit = 14) {
  const author = (book.authors || []).find((a) => a.key);
  if (!author) return null;
  const list = await cached(`by:${author.key}`, async () => (await worksByAuthor(author.key, { limit: 40 })).list);
  const others = tidy(list.filter((r) => r.sourceId !== book.sourceId), book);
  return { author, list: others.slice(0, limit) };
}

const GENRE_NAMES = new Set(GENRES.map(([name]) => name.toLowerCase()));

/**
 * Books sharing the book's main genre and its most specific subject
 * (falls back to the genre alone), excluding the same author.
 */
export async function similarBooks(book, limit = 14) {
  const genre = (book.genres || [])[0];
  if (!genre) return [];
  const main = subjectForGenre(genre);
  const specific = (book.subjects || []).map((x) => x.toLowerCase())
    .find((x) => x !== main && !GENRE_NAMES.has(x) && x.length < 30);
  const authors = new Set((book.authors || []).map((a) => a.name));
  // Several editions is a good sign of a book people actually read.
  const keep = (list) => list.filter((r) => r.sourceId !== book.sourceId && r.cover && (r.editions || 0) >= 5
    && !(r.authors || []).some((a) => authors.has(a.name)));
  return cached(`similar:${book.sourceId || book.id}`, async () => {
    let list = [];
    if (specific) list = keep((await bySubject([main, specific], { limit: 40 })).list);
    if (list.length < 10) {
      const more = keep((await bySubject(main, { limit: 40 })).list);
      list = list.concat(more.filter((r) => !list.some((x) => x.sourceId === r.sourceId)));
    }
    return tidy(list, book).slice(0, limit);
  });
}

/** Render the related shelves into `#related`. */
export async function mountRelated(root, book) {
  const slot = root.querySelector('#related');
  if (!slot) return;
  const books = await db.getAll('books');
  const match = libraryMatcher(books);
  const library = new Map(books.filter((b) => b.sourceId).map((b) => [b.sourceId, b]));

  const show = (id, list, title, action = '') => {
    if (!list?.length || !slot.isConnected) return;
    for (const r of list) { const own = match(r); if (own) library.set(r.sourceId, own); }
    let el = slot.querySelector(`#${id}`);
    if (!el) {
      el = document.createElement('div');
      el.id = id;
      slot.appendChild(el);
    }
    el.innerHTML = shelfHTML(list, library, title, { action });
    bindShelf(el.querySelector('.recs'), list, library);
  };

  try {
    const by = await moreByAuthor(book);
    if (by) {
      show('rel-author', by.list, `More by ${by.author.name}`,
        `<a class="section-link" href="#/author/${esc(by.author.key)}">See all</a>`);
    }
  } catch { /* offline or Open Library down: no shelf */ }
  try {
    const genre = (book.genres || [])[0];
    show('rel-similar', await similarBooks(book), 'You might also like',
      genre ? `<a class="section-link" href="#/genre/${encodeURIComponent(genre)}">More ${esc(genre.toLowerCase())}</a>` : '');
  } catch { /* no shelf */ }
}
