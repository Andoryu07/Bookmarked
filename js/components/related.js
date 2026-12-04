// Shelves under a book page: more by the same author, and similar books.
// Loaded after the page shows, cached for the session; silently skipped offline.

import { esc } from '../utils.js';
import * as db from '../db.js';
import { worksByAuthor } from '../api.js';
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

export async function moreByAuthor(book, limit = 16) {
  const author = (book.authors || []).find((a) => a.key);
  if (!author) return null;
  const list = await cached(`by:${author.key}`, async () => (await worksByAuthor(author.key, { limit: 40 })).list);
  const others = list.filter((r) => r.sourceId !== book.sourceId && r.title.toLowerCase() !== book.title.toLowerCase());
  return { author, list: others.slice(0, limit) };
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
}
