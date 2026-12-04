import { setTopbar, icons, openSheet, emptyState } from '../ui.js';
import { esc, debounce, todayISO } from '../utils.js';
import { searchBooks, trending, isbnCoverUrl } from '../api.js';
import { shelfHTML, bindShelf } from '../components/shelf.js';
import { qaButtonsHTML, bindQuickActions } from '../components/quick.js';
import { coverHTML } from '../components/cover.js';
import { newBook, bookHref, inLibrary, authorNames, STATUSES } from '../books.js';
import * as db from '../db.js';
import { scanButtonHTML, bindScanButton } from '../components/scanner.js';

const STATE_KEY = 'search-state';

function loadState() {
  try { return JSON.parse(sessionStorage.getItem(STATE_KEY)) || {}; } catch { return {}; }
}
function saveState(state) {
  try { sessionStorage.setItem(STATE_KEY, JSON.stringify(state)); } catch { /* ignore */ }
}

export async function render(root) {
  setTopbar({ title: 'Add' });
  const state = { query: '', ...loadState() };
  let results = [];
  let searchId = 0;

  root.innerHTML = `
    <div class="search-row">
      <div class="search-box">
        ${icons.search}
        <input id="q" type="search" placeholder="Title, author or ISBN…" autocomplete="off" enterkeyhint="search">
      </div>
      ${scanButtonHTML()}
    </div>
    <div id="results"></div>
    <button class="btn btn-ghost btn-block" id="manual">${icons.plus} Add manually</button>`;

  const input = root.querySelector('#q');
  const out = root.querySelector('#results');
  input.value = state.query;

  const libraryIds = async () => {
    const books = await db.getAll('books');
    return new Map(books.filter((x) => x.sourceId).map((x) => [x.sourceId, x]));
  };

  let lastLib = new Map();
  async function runSearch() {
    const q = input.value.trim();
    state.query = q;
    saveState(state);
    const id = ++searchId;
    if (!q) {
      showTrending(id);
      return;
    }
    out.innerHTML = `<ul class="result-list">${'<li class="result skeleton"><div class="cover cover-sm"></div><div class="result-body"><div class="sk-line"></div><div class="sk-line short"></div></div></li>'.repeat(5)}</ul>`;
    try {
      const list = await searchBooks(q);
      if (id !== searchId) return;
      results = list;
      const inLib = await libraryIds();
      if (id !== searchId) return;
      lastLib = inLib;
      out.innerHTML = list.length
        ? `<ul class="result-list">${list.map((r, i) => resultRow(r, i, inLib.get(r.sourceId))).join('')}</ul>`
        : emptyState({ icon: icons.search, title: 'No results', text: 'Try a different spelling, search by author, or add the book manually.' });
    } catch (err) {
      if (id !== searchId) return;
      out.innerHTML = `<p class="hint error">${esc(err.message)}</p>`;
    }
  }

  /** Trending books shown while the search box is empty (cached for an hour). */
  async function showTrending(id) {
    const key = 'trending-weekly';
    let list = null;
    try {
      const cached = JSON.parse(sessionStorage.getItem(key));
      if (cached && Date.now() - cached.at < 3600e3) list = cached.list;
    } catch { /* ignore */ }
    if (!list) {
      out.innerHTML = `<div class="grid trending-skeleton">${'<div class="tile skeleton"><div class="cover"></div><div class="sk-line"></div></div>'.repeat(8)}</div>`;
      try {
        list = await trending('weekly');
        sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), list }));
      } catch {
        if (id === searchId) out.innerHTML = '';
        return;
      }
    }
    if (id !== searchId) return;
    const lib = await libraryIds();
    if (id !== searchId) return;
    out.innerHTML = shelfHTML(list, lib, 'Trending this week', { layout: 'grid', subtitle: 'What Open Library readers are picking up right now.' });
    bindShelf(out.querySelector('.recs'), list, lib);
  }

  function resultRow(r, i, existing) {
    const own = existing && inLibrary(existing) ? existing : null;
    const meta = [r.year, r.pages ? `${r.pages} pages` : '', r.editions > 1 ? `${r.editions} editions` : ''].filter(Boolean).join(' · ');
    return `
      <li class="result" data-i="${i}" data-qa-tile>
        ${coverHTML(r, 'cover-sm')}
        <div class="result-body">
          <div class="result-title">${esc(r.title)}</div>
          ${r.work?.title && r.work.title !== r.title ? `<div class="result-original">${esc(r.work.title)}</div>` : ''}
          ${r.authors.length ? `<div class="result-author">${esc(authorNames(r))}</div>` : ''}
          <div class="result-overview">${esc(meta)}</div>
          ${own ? `<span class="badge">${own.status ? STATUSES[own.status].label : 'In library'}</span>` : ''}
        </div>
        ${qaButtonsHTML(own).replace('qa-btns', 'qa-btns qa-inline')}
      </li>`;
  }

  const debounced = debounce(runSearch, 450);
  input.addEventListener('input', debounced);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { input.blur(); runSearch(); }
  });

  out.addEventListener('click', async (e) => {
    const row = e.target.closest('.result');
    if (!row || row.closest('.recs') || e.target.closest('[data-qa]')) return;
    const r = results[Number(row.dataset.i)];
    const own = (await libraryIds()).get(r.sourceId);
    location.hash = bookHref(r, own);
  });
  // Read / want-to-read buttons on each row, long-press menu on phones.
  bindQuickActions(out, (row) => {
    if (row.closest('.recs')) return null;
    const r = results[Number(row.dataset.i)];
    return r ? { result: r, own: lastLib.get(r.sourceId) || null } : null;
  }, () => runSearch());

  root.querySelector('#manual').onclick = () => manualEntry(input.value.trim());

  // A scanned ISBN opens the book straight away when there's a single match.
  bindScanButton(root, async (isbn) => {
    input.value = isbn;
    await runSearch();
    if (results.length === 1 && input.value === isbn) {
      location.hash = bookHref(results[0], lastLib.get(results[0].sourceId));
    } else if (!results.length) {
      manualEntry('', { isbn });
    }
  });

  runSearch();
}

export function manualEntry(title = '', extra = {}) {
  return openSheet((sheet, close) => {
    sheet.insertAdjacentHTML('beforeend', `
      <h2>Add manually</h2>
      <p class="sheet-sub">For books Open Library doesn't have, or a particular edition you own.</p>
      <div class="field"><label for="m-title">Title</label><input id="m-title" type="text" required></div>
      <div class="field"><label for="m-author">Author(s)</label><input id="m-author" type="text" placeholder="Separate several with commas"></div>
      <div class="field-row">
        <div class="field"><label for="m-year">Year</label><input id="m-year" type="number" inputmode="numeric" min="1" max="2100"></div>
        <div class="field"><label for="m-pages">Pages</label><input id="m-pages" type="number" inputmode="numeric" min="1"></div>
      </div>
      <div class="field"><label for="m-isbn">ISBN (optional)</label><input id="m-isbn" type="text" inputmode="numeric" placeholder="Used to find a cover"></div>
      <div class="field"><label for="m-cover">Cover image URL (optional)</label><input id="m-cover" type="text" inputmode="url"></div>
      <div class="field"><label for="m-overview">Description (optional)</label><textarea id="m-overview"></textarea></div>
      <div class="field"><span class="label">Add to</span>
        <div class="segmented" id="m-status" style="margin:0">
          <button data-status="want">To read</button>
          <button data-status="reading">Reading</button>
          <button data-status="read">Read</button>
        </div>
      </div>
      <button class="btn btn-primary btn-block" id="m-save">Add book</button>`);

    const $ = (s) => sheet.querySelector(s);
    $('#m-title').value = title;
    const { isbn: presetIsbn = '', ...rest } = extra;
    $('#m-isbn').value = presetIsbn;
    let status = 'want';
    const syncStatus = () => sheet.querySelectorAll('#m-status button').forEach((b) => b.classList.toggle('active', b.dataset.status === status));
    $('#m-status').onclick = (e) => { const b = e.target.closest('button'); if (b) { status = b.dataset.status; syncStatus(); } };
    syncStatus();

    $('#m-save').onclick = async () => {
      const name = $('#m-title').value.trim();
      if (!name) { $('#m-title').focus(); return; }
      const isbn = $('#m-isbn').value.replace(/[^\dxX]/g, '');
      const record = newBook({
        title: name,
        authors: $('#m-author').value.split(',').map((a) => a.trim()).filter(Boolean).map((a) => ({ name: a, key: null })),
        year: Number($('#m-year').value) || null,
        pages: Number($('#m-pages').value) || null,
        isbn,
        cover: $('#m-cover').value.trim() || isbnCoverUrl(isbn),
        overview: $('#m-overview').value.trim(),
        manual: true,
        createdOn: todayISO(),
        ...rest,
      });
      record.status = status;
      if (status === 'reading') record.startedOn = todayISO();
      await db.put('books', record);
      close(record);
      location.hash = `#/book/${record.id}`;
    };
  });
}
