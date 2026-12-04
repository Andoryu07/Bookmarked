// Subject and genre pages: your books on the subject, plus popular, top rated,
// new and trending ones from Open Library to explore.

import { setTopbar, icons } from '../ui.js';
import { esc, average, formatRating, pluralize } from '../utils.js';
import * as db from '../db.js';
import { bySubject } from '../api.js';
import { subjectForGenre } from '../genres.js';
import { shelfHTML, bindShelf } from '../components/shelf.js';
import { inLibrary, libraryMatcher } from '../books.js';

const SORTS = { readinglog: 'Popular', rating: 'Top rated', trending: 'Trending', new: 'Newest' };
const PER_PAGE = 30;
const norm = (s) => (s || '').toLowerCase().trim();

/** kind: 'genre' (one of our broad genres) or 'subject' (an Open Library subject). */
export async function render(root, kind, rawName) {
  const name = decodeURIComponent(rawName);
  const subject = kind === 'genre' ? subjectForGenre(name) : name.toLowerCase();
  setTopbar({ title: name, back: true });

  const books = await db.getAll('books');
  const match = libraryMatcher(books);
  const library = new Map(books.filter((b) => b.sourceId).map((b) => [b.sourceId, b]));
  const mine = books
    .filter((b) => inLibrary(b) && (kind === 'genre'
      ? (b.genres || []).includes(name)
      : (b.subjects || []).some((s) => norm(s) === norm(name))))
    .sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1));
  const avg = average(mine.filter((b) => b.rating !== null).map((b) => b.rating));
  let sort = 'readinglog';
  let token = 0;

  root.innerHTML = `
    <header class="genre-head">
      <span class="label">${kind === 'genre' ? 'Genre' : 'Subject'}</span>
      <h1 class="genre-title">${esc(name)}</h1>
    </header>
    <section class="card genre-mine">
      <div class="card-head wrap">
        <h2 class="card-title">In your library</h2>
        <span class="faint small">${mine.length ? `${pluralize(mine.length, 'book')}${avg !== null ? ` · your average ${formatRating(avg)}` : ''}` : ''}</span>
      </div>
      <div id="s-mine">${mine.length ? '' : `<p class="faint small">No ${esc(name.toLowerCase())} books in your library yet.</p>`}</div>
    </section>
    <div class="toolbar genre-toolbar">
      <h2 class="section-title">Explore</h2>
      <div class="chips" id="s-sort">${Object.entries(SORTS).map(([k, v]) => `<button class="chip" data-sort="${k}">${v}</button>`).join('')}</div>
    </div>
    <p class="faint small" id="s-total"></p>
    <div id="s-explore"></div>`;

  if (mine.length) {
    const items = mine.map((b) => ({
      type: 'book', sourceId: b.sourceId || `local:${b.id}`, title: b.title, authors: b.authors,
      year: b.year, cover: b.cover, publicScore: b.publicRating?.value ?? null,
    }));
    const lib = new Map(mine.map((b) => [b.sourceId || `local:${b.id}`, b]));
    const slot = root.querySelector('#s-mine');
    slot.innerHTML = shelfHTML(items, lib, '');
    slot.querySelector('.section-head')?.remove();
    bindShelf(slot.querySelector('.recs'), items, lib);
  }

  const exploreEl = root.querySelector('#s-explore');
  const totalEl = root.querySelector('#s-total');

  async function explore() {
    const id = ++token;
    root.querySelectorAll('#s-sort .chip').forEach((b) => b.classList.toggle('active', b.dataset.sort === sort));
    exploreEl.innerHTML = `<div class="grid">${'<div class="tile skeleton"><div class="cover"></div><div class="sk-line"></div></div>'.repeat(12)}</div>`;
    totalEl.textContent = '';
    let page = 1;
    let list = [];
    const loadMore = async () => {
      const res = await bySubject(subject, { sort, limit: PER_PAGE, page });
      if (id !== token) return;
      list = list.concat(res.list.filter((r) => !list.some((x) => x.sourceId === r.sourceId)));
      // Your copies (same work or same title and author) open from the library.
      for (const r of list) { const own = match(r); if (own) library.set(r.sourceId, own); }
      totalEl.textContent = res.total ? `${res.total.toLocaleString()} books on Open Library` : '';
      if (!list.length) {
        exploreEl.innerHTML = `<p class="hint">Open Library has no books filed under “${esc(name)}”.</p>`;
        return;
      }
      exploreEl.innerHTML = `${shelfHTML(list, library, '', { layout: 'grid' })}
        ${page * PER_PAGE < res.total && page < 10 ? '<button class="btn btn-block load-more" id="s-more">Load more</button>' : ''}`;
      exploreEl.querySelector('.section-head')?.remove();
      bindShelf(exploreEl.querySelector('.recs'), list, library);
      exploreEl.querySelector('#s-more')?.addEventListener('click', async (e) => {
        e.currentTarget.disabled = true;
        e.currentTarget.textContent = 'Loading…';
        page++;
        try { await loadMore(); } catch (err) { e.currentTarget.textContent = err.message; }
      });
    };
    try {
      await loadMore();
    } catch (err) {
      if (id === token) exploreEl.innerHTML = `<p class="hint error">${icons.search} ${esc(err.message)}</p>`;
    }
  }

  root.querySelector('#s-sort').addEventListener('click', (e) => {
    const b = e.target.closest('[data-sort]');
    if (!b || b.dataset.sort === sort) return;
    sort = b.dataset.sort;
    explore();
  });
  explore();
}
