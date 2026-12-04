import { setTopbar, icons, emptyState, openSheet, renderInChunks, toast } from '../ui.js';
import { esc, pluralize, compareText } from '../utils.js';
import * as db from '../db.js';
import { bookTile } from './library.js';
import { bindQuickActions } from '../components/quick.js';
import { shelfHTML, bindShelf } from '../components/shelf.js';
import { coverInner } from '../components/cover.js';
import { applyStatus, authorNames } from '../books.js';
import { bySubject } from '../api.js';
import { subjectForGenre } from '../genres.js';

const STATE_KEY = 'toread-state';
const SUGGEST_KEY = 'toread-suggest';

const FILTERS = {
  all: { label: 'All', fn: () => true },
  owned: { label: 'On my shelf', fn: (b) => b.owned },
  short: { label: 'Short reads', fn: (b) => b.pages && b.pages < 300 },
  long: { label: 'Doorstoppers', fn: (b) => b.pages >= 500 },
  series: { label: 'In a series', fn: (b) => Boolean(b.series) },
};

const SORTS = {
  added: { label: 'Newest first', fn: (a, b) => (b.addedAt || '').localeCompare(a.addedAt || '') },
  oldest: { label: 'Oldest first', fn: (a, b) => (a.addedAt || '').localeCompare(b.addedAt || '') },
  title: { label: 'Title', fn: (a, b) => compareText(a.title, b.title) },
  author: { label: 'Author', fn: (a, b) => compareText(authorNames(a), authorNames(b)) || compareText(a.title, b.title) },
  short: { label: 'Shortest', fn: (a, b) => (a.pages || 1e9) - (b.pages || 1e9) },
  long: { label: 'Longest', fn: (a, b) => (b.pages || 0) - (a.pages || 0) },
  public: { label: 'Best rated', fn: (a, b) => (b.publicRating?.value ?? 0) - (a.publicRating?.value ?? 0) },
};

/** Genres you like most: from books rated 8+ or favorited, weighted by rating. */
function likedGenres(books) {
  const score = new Map();
  for (const b of books) {
    if (!(b.favorite || (b.rating ?? 0) >= 8)) continue;
    for (const g of b.genres || []) score.set(g, (score.get(g) || 0) + 1 + ((b.rating ?? 8) - 8) / 2);
  }
  return [...score.entries()].sort((a, b) => b[1] - a[1]).map(([g]) => g);
}

/**
 * Highly rated books from your favourite genres that aren't in your library.
 * Cached for the session so the tab opens instantly the second time.
 */
async function suggestions(books) {
  const genres = likedGenres(books).slice(0, 3);
  if (!genres.length) return { genres, list: [] };
  const key = genres.join('|');
  try {
    const cached = JSON.parse(sessionStorage.getItem(SUGGEST_KEY));
    if (cached?.key === key) return { genres, list: cached.list };
  } catch { /* ignore */ }
  const results = await Promise.allSettled(genres.map((g) => bySubject(subjectForGenre(g), { sort: 'rating', limit: 30 })));
  const owned = new Set(books.map((b) => b.sourceId).filter(Boolean));
  const seen = new Set();
  const lists = results.map((r) => (r.status === 'fulfilled' ? r.value.list : []));
  const list = [];
  // Interleave genres so one doesn't take over the grid.
  for (let i = 0; list.length < 18 && lists.some((l) => i < l.length); i++) {
    for (const l of lists) {
      const r = l[i];
      if (!r || owned.has(r.sourceId) || seen.has(r.sourceId) || !r.cover) continue;
      seen.add(r.sourceId);
      list.push(r);
    }
  }
  if (list.length) try { sessionStorage.setItem(SUGGEST_KEY, JSON.stringify({ key, list })); } catch { /* ignore */ }
  return { genres, list: list.slice(0, 18) };
}

export async function render(root) {
  setTopbar({ title: 'To read', actions: `<button class="icon-btn" id="shuffle" aria-label="Pick what to read next">${icons.shuffle}</button>` });
  let state = { filter: 'all', sort: 'added' };
  try { state = { ...state, ...JSON.parse(localStorage.getItem(STATE_KEY)) }; } catch { /* ignore */ }
  if (!FILTERS[state.filter]) state.filter = 'all';
  if (!SORTS[state.sort]) state.sort = 'added';
  const saveState = () => { try { localStorage.setItem(STATE_KEY, JSON.stringify(state)); } catch { /* ignore */ } };

  const books = await db.getAll('books');
  const all = books.filter((b) => b.status === 'want');
  const library = new Map(books.filter((b) => b.sourceId).map((b) => [b.sourceId, b]));

  const mountSuggestions = async () => {
    const slot = root.querySelector('#t-suggest');
    if (!slot) return;
    let res;
    try { res = await suggestions(books); } catch { return; }
    if (!res.list.length || !slot.isConnected) return;
    slot.innerHTML = shelfHTML(res.list, library, 'Suggested for you', {
      layout: 'grid',
      subtitle: `Highly rated ${res.genres.slice(0, 3).join(', ').toLowerCase()} you haven't added yet, based on the books you rated 8+ or favorited.`,
    });
    bindShelf(slot.querySelector('.recs'), res.list, library);
  };

  if (!all.length) {
    document.getElementById('shuffle').hidden = true;
    root.innerHTML = emptyState({
      icon: icons.bookmark,
      title: 'Nothing on your to-read list',
      text: 'Tap the bookmark on a search result, or To read on a book page, to save it for later.',
      action: `<a class="btn btn-primary" href="#/search">${icons.search} Find a book</a>`,
    }) + '<div id="t-suggest"></div>';
    mountSuggestions();
    return;
  }

  const pages = all.reduce((n, b) => n + (b.pages || 0), 0);
  root.innerHTML = `
    <p class="toread-sum faint">${pluralize(all.length, 'book')}${pages ? ` · about ${pages.toLocaleString()} pages` : ''}</p>
    <div class="toolbar diary-toolbar">
      <div class="chips" id="t-filter">
        ${Object.entries(FILTERS).map(([k, f]) => {
          const n = all.filter(f.fn).length;
          return n || k === 'all' || k === state.filter ? `<button class="chip" data-filter="${k}">${f.label} <span class="count">${n}</span></button>` : '';
        }).join('')}
      </div>
      <select id="t-sort" aria-label="Sort">
        ${Object.entries(SORTS).map(([k, s]) => `<option value="${k}">${s.label}</option>`).join('')}
      </select>
    </div>
    <div id="t-grid"></div>
    <div id="t-suggest"></div>`;

  const grid = root.querySelector('#t-grid');
  const sortSel = root.querySelector('#t-sort');
  sortSel.value = state.sort;

  const visible = () => all.filter(FILTERS[state.filter].fn).sort(SORTS[state.sort].fn);
  const hintOf = (b) => (state.sort === 'short' || state.sort === 'long') && b.pages ? `${b.pages} pages` : '';

  function draw() {
    root.querySelectorAll('#t-filter .chip').forEach((c) => c.classList.toggle('active', c.dataset.filter === state.filter));
    const list = visible();
    grid.innerHTML = list.length
      ? '<div class="grid" style="margin-top:12px"></div>'
      : emptyState({ icon: icons.bookmark, title: 'Nothing here', text: 'No books on your list match this filter.' });
    if (list.length) renderInChunks(grid.querySelector('.grid'), list, (b) => bookTile(b, hintOf(b)), { size: 60 });
  }

  root.querySelector('#t-filter').addEventListener('click', (e) => {
    const c = e.target.closest('.chip');
    if (!c) return;
    state.filter = c.dataset.filter;
    saveState();
    draw();
  });
  sortSel.addEventListener('change', () => { state.sort = sortSel.value; saveState(); draw(); });
  // Quick actions: marking a book read (or un-bookmarking it) takes it off the list.
  bindQuickActions(grid, (tile) => {
    const book = all.find((x) => x.id === tile.dataset.id);
    return book ? { result: book, own: book } : null;
  }, () => render(root));

  document.getElementById('shuffle').onclick = () => openPicker(visible(), () => render(root));

  draw();
  mountSuggestions();
}

/** "What should I read next?" — a random pick from the list, with a reroll. */
function openPicker(list, onStart) {
  if (!list.length) return;
  let pick = list[Math.floor(Math.random() * list.length)];
  openSheet((sheet, close) => {
    const body = document.createElement('div');
    sheet.appendChild(body);
    const paint = () => {
      body.innerHTML = `
        <h2>Read this next</h2>
        <div class="pick">
          <div class="cover">${coverInner(pick, { size: 'sm' })}</div>
          <div>
            <div class="pick-title">${esc(pick.title)}</div>
            <div class="faint">${esc(authorNames(pick))}</div>
            <div class="faint small">${[pick.year, pick.pages ? `${pick.pages} pages` : ''].filter(Boolean).join(' · ')}</div>
          </div>
        </div>
        <div class="btn-row">
          <button class="btn" id="again" ${list.length > 1 ? '' : 'disabled'}>${icons.shuffle} Another</button>
          <a class="btn" href="#/book/${pick.id}">Open</a>
        </div>
        <button class="btn btn-primary btn-block" id="start" style="margin-top:10px">${icons.bookOpen} Start reading</button>`;
      body.querySelector('#again').onclick = () => {
        let next;
        do { next = list[Math.floor(Math.random() * list.length)]; } while (next === pick && list.length > 1);
        pick = next;
        paint();
      };
      body.querySelector('#start').onclick = async () => {
        applyStatus(pick, 'reading');
        await db.put('books', pick);
        toast(`Started ${pick.title}`);
        close(true);
        onStart();
      };
    };
    paint();
  });
}
