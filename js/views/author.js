// Author page: photo, bio and their works on Open Library, with how many of
// them you've read. Needs an internet connection; cached for the session.

import { setTopbar, icons, emptyState } from '../ui.js';
import { esc, pluralize } from '../utils.js';
import * as db from '../db.js';
import { getAuthor, worksByAuthor } from '../api.js';
import { shelfHTML, bindShelf } from '../components/shelf.js';
import { libraryMatcher } from '../books.js';
import { clampOverview } from '../components/detail.js';

const CACHE_MS = 6 * 3600 * 1000;

async function loadAuthor(key) {
  const ck = `author:${key}`;
  try {
    const cached = JSON.parse(sessionStorage.getItem(ck));
    if (cached && Date.now() - cached.at < CACHE_MS) return cached.data;
  } catch { /* ignore */ }
  const [author, works] = await Promise.all([getAuthor(key), worksByAuthor(key, { limit: 100 })]);
  const data = { author, works: works.list, total: works.total };
  try { sessionStorage.setItem(ck, JSON.stringify({ at: Date.now(), data })); } catch { /* quota: fine */ }
  return data;
}

function ringHTML(pct) {
  const C = 2 * Math.PI * 27;
  return `<div class="ring progress-ring" aria-hidden="true">
    <svg viewBox="0 0 64 64"><circle class="ring-track" cx="32" cy="32" r="27"/>
      <circle class="ring-bar" cx="32" cy="32" r="27" stroke="var(--accent)" stroke-dasharray="${C.toFixed(2)}" stroke-dashoffset="${(C * (1 - pct / 100)).toFixed(2)}"/></svg>
    <div class="ring-value">${Math.round(pct)}<small>%</small></div>
  </div>`;
}

const FILTERS = {
  all: { label: 'All', fn: () => true },
  read: { label: 'Read', fn: (w) => w.own?.status === 'read' },
  unread: { label: 'Not read', fn: (w) => w.own?.status !== 'read' },
};
const SORTS = {
  popular: { label: 'Most read', fn: () => 0 },
  newest: { label: 'Newest', fn: (a, b) => (b.year ?? 0) - (a.year ?? 0) },
  oldest: { label: 'Oldest', fn: (a, b) => (a.year ?? 9999) - (b.year ?? 9999) },
  rating: { label: 'Top rated', fn: (a, b) => (b.publicScore ?? 0) - (a.publicScore ?? 0) },
};

export async function render(root, key) {
  setTopbar({ title: 'Loading…', back: true });
  root.innerHTML = `
    <div class="person-head skeleton"><div class="person-big-photo"></div><div><div class="sk-line"></div><div class="sk-line short"></div></div></div>
    <div class="grid" style="margin-top:24px">${'<div class="tile skeleton"><div class="cover"></div><div class="sk-line"></div></div>'.repeat(9)}</div>`;

  let data;
  try {
    data = await loadAuthor(key);
  } catch {
    setTopbar({ title: 'Author', back: true });
    root.innerHTML = emptyState({
      icon: icons.user,
      title: navigator.onLine ? 'Couldn\'t load this author' : 'You\'re offline',
      text: 'Author pages are loaded from Open Library. Check your connection and try again.',
      action: '<button class="btn btn-primary" id="retry">Try again</button>',
    });
    root.querySelector('#retry')?.addEventListener('click', () => render(root, key));
    return;
  }
  if (!location.hash.endsWith(key)) return; // navigated away while loading

  const { author } = data;
  setTopbar({ title: author.name, back: true });
  const books = await db.getAll('books');
  const match = libraryMatcher(books);
  // Your own books by this author that Open Library's list missed (other editions, manual entries).
  // Open Library lists translations and omnibus editions as separate works:
  // keep the most read one per title, and push works without covers to the end.
  const seenTitles = new Set();
  const works = data.works
    .map((w) => ({ ...w, own: match(w) }))
    .filter((w) => {
      const t = w.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
      if (seenTitles.has(t) && !w.own) return false;
      seenTitles.add(t);
      return true;
    })
    .sort((a, b) => Boolean(b.cover || b.own) - Boolean(a.cover || a.own));
  const matched = new Set(works.map((w) => w.own?.id).filter(Boolean));
  for (const b of books) {
    if (matched.has(b.id) || !(b.authors || []).some((a) => a.key === key)) continue;
    works.push({ type: 'book', sourceId: b.sourceId || `local:${b.id}`, title: b.title, authors: b.authors, year: b.year, cover: b.cover, pages: b.pages, publicScore: b.publicRating?.value ?? null, own: b });
  }
  const read = works.filter((w) => w.own?.status === 'read').length;
  const pct = works.length ? (read / works.length) * 100 : 0;
  const life = [author.birth, author.death].filter(Boolean).join(' – ');
  const state = { filter: 'all', sort: 'popular' };

  root.innerHTML = `
    <header class="person-head">
      <div class="person-big-photo">${author.photo ? `<img src="${esc(author.photo)}" alt="" onerror="this.remove()">` : ''}<span>${esc(author.name.split(' ').map((w) => w[0]).slice(0, 2).join(''))}</span></div>
      <div class="person-info">
        <h1 class="person-title">${esc(author.name)}</h1>
        <div class="person-meta">
          <span>Author</span>
          ${life ? `<span>${esc(life)}</span>` : ''}
          <span>${pluralize(data.total, 'work')} on Open Library</span>
        </div>
      </div>
    </header>
    ${author.bio ? `<p class="overview person-bio" id="overview">${esc(author.bio.charAt(0).toUpperCase() + author.bio.slice(1))}</p>` : ''}
    <div class="author-links">
      ${author.wikipedia ? `<a class="btn btn-sm" href="${esc(author.wikipedia)}" target="_blank" rel="noopener">Wikipedia</a>` : ''}
      <a class="btn btn-sm" href="https://openlibrary.org/authors/${esc(key)}" target="_blank" rel="noopener">Open Library</a>
    </div>
    <section class="card watched-card">
      ${ringHTML(pct)}
      <div>
        <div class="watched-big">${read} of ${works.length}</div>
        <div class="faint small">${read ? `books by ${esc(author.name)} you've read` : `You haven't read anything by ${esc(author.name)} yet`}</div>
      </div>
    </section>
    <div class="toolbar person-toolbar">
      <div class="chips" id="a-filter"></div>
      <select id="a-sort" aria-label="Sort">${Object.entries(SORTS).map(([k, s]) => `<option value="${k}">${s.label}</option>`).join('')}</select>
    </div>
    <div id="a-works"></div>`;
  clampOverview(root);

  const slot = root.querySelector('#a-works');
  const draw = () => {
    root.querySelector('#a-filter').innerHTML = Object.entries(FILTERS).map(([k, f]) => {
      const n = works.filter(f.fn).length;
      return `<button class="chip ${k === state.filter ? 'active' : ''}" data-filter="${k}">${f.label} <span class="count">${n}</span></button>`;
    }).join('');
    const list = works.filter(FILTERS[state.filter].fn);
    if (state.sort !== 'popular') list.sort(SORTS[state.sort].fn);
    if (!list.length) {
      slot.innerHTML = '<p class="hint">Nothing here.</p>';
      return;
    }
    const lib = new Map(list.filter((w) => w.own).map((w) => [w.sourceId, w.own]));
    slot.innerHTML = shelfHTML(list, lib, '', { layout: 'grid' });
    slot.querySelector('.section-head')?.remove();
    bindShelf(slot.querySelector('.recs'), list, lib);
  };
  root.querySelector('#a-filter').addEventListener('click', (e) => {
    const c = e.target.closest('[data-filter]');
    if (!c) return;
    state.filter = c.dataset.filter;
    draw();
  });
  root.querySelector('#a-sort').addEventListener('change', (e) => { state.sort = e.target.value; draw(); });
  draw();
}
