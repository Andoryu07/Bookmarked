import { setTopbar, icons, emptyState, renderInChunks } from '../ui.js';
import { esc, formatDate, fold } from '../utils.js';
import * as db from '../db.js';
import { scoreHTML } from '../components/rating.js';
import { coverInner } from '../components/cover.js';
import { inLibrary, progressOf, authorNames } from '../books.js';
import {
  SORTS, sortItems, buildContext, applyAdvanced, activeCount, activeChips, removeChip,
  emptyAdvanced, openFilterSheet, sortIcon,
} from '../components/libfilters.js';
import { qaButtonsHTML, statusBadgeHTML, bindQuickActions } from '../components/quick.js';
import { mountCurrentlyReading } from '../components/progress.js';
import { mountLibraryAside, linksHTML } from '../components/libaside.js';

const STATE_KEY = 'library-state';

export const SHELVES = {
  all: { label: 'All', fn: (x) => inLibrary(x) && x.status !== 'want' },
  reading: { label: 'Reading', fn: (x) => x.status === 'reading' },
  read: { label: 'Read', fn: (x) => x.status === 'read' },
  want: { label: 'To read', fn: (x) => x.status === 'want' },
  dnf: { label: 'Did not finish', fn: (x) => x.status === 'dnf' },
  favorites: { label: 'Favorites', fn: (x) => x.favorite },
  owned: { label: 'Owned', fn: (x) => x.owned },
};

function loadState() {
  try { return JSON.parse(localStorage.getItem(STATE_KEY)) || {}; } catch { return {}; }
}

/** A cover tile linking to the book. `hint` is an extra line (e.g. the sort value). */
export function bookTile(book, hint = '', { badge = false } = {}) {
  const p = book.status === 'reading' ? progressOf(book) : null;
  const author = (book.authors || [])[0]?.name || '';
  return `
    <a class="tile" href="#/book/${book.id}" data-id="${book.id}" data-qa-tile>
      <div class="cover">
        ${coverInner(book)}
        ${book.rating !== null ? scoreHTML(book.rating, 'tile-score') : ''}
        ${book.favorite ? `<span class="tile-fav">${icons.heart}</span>` : ''}
        ${badge ? statusBadgeHTML(book) : ''}
        ${p && p.pct !== null ? `<span class="tile-progress"><i style="width:${Math.max(2, p.pct * 100)}%"></i></span>` : ''}
        ${qaButtonsHTML(book)}
      </div>
      <div class="tile-title">${esc(book.title)}</div>
      <div class="tile-sub">${esc(author)}</div>
      ${hint ? `<div class="tile-hint">${esc(hint)}</div>` : ''}
    </a>`;
}

export async function render(root) {
  setTopbar({ title: 'Library' });
  const state = { shelf: 'all', sort: 'updated', dir: null, q: '', adv: emptyAdvanced(), ...loadState() };
  if (!SORTS[state.sort]) state.sort = 'updated';
  if (!SHELVES[state.shelf]) state.shelf = 'all';
  state.adv = { ...emptyAdvanced(), ...state.adv };
  const save = () => { try { localStorage.setItem(STATE_KEY, JSON.stringify({ ...state, q: '' })); } catch { /* ignore */ } };

  const [allBooks, reads, sessions] = await Promise.all([db.getAll('books'), db.getAll('reads'), db.getAll('sessions')]);
  const ctx = buildContext(reads);
  const books = allBooks.filter((x) => inLibrary(x));
  const count = (k) => books.filter(SHELVES[k].fn).length;

  root.innerHTML = `
    <div class="lib-layout">
    <div class="lib-main">
    <div id="cr-slot"></div>
    <div class="chips" id="lib-shelf">
      ${Object.entries(SHELVES).map(([k, f]) => {
        const n = count(k);
        return (n || k === 'all' || k === state.shelf) ? `<button class="chip" data-shelf="${k}">${f.label} <span class="count">${n}</span></button>` : '';
      }).join('')}
    </div>
    <div class="toolbar lib-toolbar">
      <div class="search-box">${icons.search}<input id="lib-q" type="search" placeholder="Filter by title or author…" autocomplete="off"></div>
      <div class="toolbar-actions">
        <button class="btn btn-sm filter-btn" id="lib-filters"><svg viewBox="0 0 24 24"><path d="M3 5h18M6 12h12M10 19h4"/></svg>Filters<span class="filter-count" id="lib-fcount"></span></button>
        <select id="lib-sort" aria-label="Sort by"></select>
        <button class="icon-btn dir-btn" id="lib-dir" aria-label="Reverse order"></button>
      </div>
    </div>
    <div class="active-filters" id="lib-active"></div>
    <div id="lib-grid"></div>
    ${allBooks.length ? `<div class="lib-links-phone">${linksHTML(allBooks.reduce((n, b) => n + (b.quotes?.length || 0), 0))}</div>` : ''}
    </div>
    <aside class="lib-aside" id="lib-aside"></aside>
    </div>`;

  mountCurrentlyReading(root.querySelector('#cr-slot'), books, () => render(root));
  mountLibraryAside(root.querySelector('#lib-aside'), { books: allBooks, reads, sessions }, () => render(root));

  const grid = root.querySelector('#lib-grid');
  const sortSel = root.querySelector('#lib-sort');
  const dirBtn = root.querySelector('#lib-dir');

  /** Small line under each cover showing the value you're sorting by. */
  const hintFor = (x) => {
    switch (state.sort) {
      case 'finished': { const d = ctx.lastRead(x); return d ? formatDate(d) : ''; }
      case 'public': return x.publicRating ? `Public ${x.publicRating.value.toFixed(1)}` : '';
      case 'diff': { const v = SORTS.diff.key(x); return v === null ? '' : `${v > 0 ? '+' : ''}${v.toFixed(1)} vs. public`; }
      case 'pages': return x.pages ? `${x.pages} pages` : '';
      case 'year': return x.year ? String(x.year) : '';
      case 'times': return ctx.times(x) ? `Read ${ctx.times(x)}×` : '';
      case 'progress': { const p = progressOf(x); return x.status === 'reading' && p.pct !== null ? `${Math.round(p.pct * 100)}% read` : ''; }
      default: return '';
    }
  };

  function syncControls() {
    sortSel.innerHTML = Object.entries(SORTS).map(([k, s]) => `<option value="${k}">${s.label}</option>`).join('');
    sortSel.value = state.sort;
    const dir = state.dir || SORTS[state.sort].dir;
    dirBtn.innerHTML = sortIcon(dir);
    dirBtn.title = dir === 'asc' ? 'Ascending — tap to reverse' : 'Descending — tap to reverse';
    const n = activeCount(state.adv);
    root.querySelector('#lib-fcount').textContent = n ? String(n) : '';
    root.querySelector('#lib-filters').classList.toggle('on', n > 0);
    const chips = activeChips(state.adv);
    root.querySelector('#lib-active').innerHTML = chips.length
      ? `${chips.map((c, i) => `<button class="chip active removable" data-chip="${i}">${esc(c.label)}<span aria-hidden="true">×</span></button>`).join('')}
         <button class="chip clear-chip" data-clear>Clear all</button>`
      : '';
  }

  function draw() {
    root.querySelectorAll('#lib-shelf .chip').forEach((b) => b.classList.toggle('active', b.dataset.shelf === state.shelf));
    syncControls();

    const q = fold(state.q.trim());
    const onShelf = books.filter(SHELVES[state.shelf].fn);
    const filtered = applyAdvanced(
      onShelf.filter((x) => !q || fold(`${x.title} ${x.subtitle || ''} ${x.work?.title || ''}`).includes(q) || fold(authorNames(x)).includes(q) || (x.tags || []).some((t) => fold(t).includes(q.replace(/^#/, '')))),
      state.adv,
      ctx,
    );
    const list = sortItems(filtered, state.sort, state.dir, ctx);

    if (!books.length) {
      grid.innerHTML = emptyState({
        icon: icons.library,
        title: 'Your library is empty',
        text: 'Search for books you have read, are reading or want to read.',
        action: `<a class="btn btn-primary" href="#/search">${icons.plus} Add a book</a>`,
      });
      return;
    }
    grid.innerHTML = list.length
      ? `<p class="faint small list-count">${list.length} ${list.length === 1 ? 'book' : 'books'}</p><div class="grid"></div>`
      : emptyState({ icon: icons.search, title: 'Nothing here', text: onShelf.length ? 'No books match these filters.' : 'No books on this shelf yet.' });
    const badge = ['all', 'favorites', 'owned'].includes(state.shelf);
    if (list.length) renderInChunks(grid.querySelector('.grid'), list, (x) => bookTile(x, hintFor(x), { badge }), { size: 60 });
  }

  bindQuickActions(grid, (tile) => {
    const item = books.find((x) => x.id === tile.dataset.id);
    return item ? { result: item, own: item } : null;
  }, () => render(root));

  root.querySelector('#lib-filters').addEventListener('click', async () => {
    const res = await openFilterSheet({ adv: state.adv, items: books.filter(SHELVES[state.shelf].fn), ctx });
    if (!res) return;
    state.adv = res;
    save();
    draw();
  });
  root.querySelector('#lib-active').addEventListener('click', (e) => {
    if (e.target.closest('[data-clear]')) {
      state.adv = emptyAdvanced();
    } else {
      const b = e.target.closest('[data-chip]');
      if (!b) return;
      removeChip(state.adv, activeChips(state.adv)[Number(b.dataset.chip)]);
    }
    save();
    draw();
  });
  dirBtn.addEventListener('click', () => {
    state.dir = (state.dir || SORTS[state.sort].dir) === 'asc' ? 'desc' : 'asc';
    save();
    draw();
  });
  root.querySelector('#lib-shelf').addEventListener('click', (e) => {
    const b = e.target.closest('.chip');
    if (!b) return;
    state.shelf = b.dataset.shelf;
    save();
    draw();
  });
  sortSel.addEventListener('change', () => { state.sort = sortSel.value; state.dir = null; save(); draw(); });
  root.querySelector('#lib-q').addEventListener('input', (e) => { state.q = e.target.value.trim(); draw(); });

  draw();
}
