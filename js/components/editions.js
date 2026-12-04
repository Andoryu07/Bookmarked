// Editions ("variants") of a book: translations, reprints, paperbacks,
// audiobooks. Pick the one you're reading and the book takes its title,
// cover, page count and ISBN; your rating, diary and quotes stay put.

import { openSheet, toast, icons } from '../ui.js';
import { esc, fold, pluralize, compareText } from '../utils.js';
import * as db from '../db.js';
import { getEditions } from '../api.js';
import { setEdition, clearEdition, originalTitle } from '../books.js';
import { bookLanguage, marcOf, languageName } from '../lang.js';
import { coverHTML } from './cover.js';

const cache = new Map(); // sourceId → { total, list }
const PAGE = 40;

async function loadEditions(sourceId) {
  if (!cache.has(sourceId)) cache.set(sourceId, getEditions(sourceId).catch((err) => { cache.delete(sourceId); throw err; }));
  return cache.get(sourceId);
}

/** "Czech · Albatros · 2000 · 302 pages · Paperback" */
export function editionMeta(ed) {
  return [
    ed.language ? languageName(ed.language) : '',
    ed.publisher,
    ed.year || ed.published,
    ed.pages ? `${ed.pages} pages` : '',
    ed.format ? ed.format.charAt(0).toUpperCase() + ed.format.slice(1) : '',
  ].filter(Boolean).join(' · ');
}

/** Your copy's format from an edition's ("Audio CD" → audio), or null if it doesn't say. */
function formatOf(physical) {
  const f = (physical || '').toLowerCase();
  if (/audio|mp3|cd\b|cassette/.test(f)) return 'audio';
  if (/e-?book|kindle|electronic|epub|digital/.test(f)) return 'ebook';
  if (/paperback|hardcover|hardback|mass market|print|board book/.test(f)) return 'print';
  return null;
}

/** The "Edition" card on a book page. */
export function editionCardHTML(book) {
  if (!book.sourceId) return '';
  const ed = book.edition;
  const original = originalTitle(book);
  return `
    <section class="card edition-card" id="edition-card">
      <div class="card-head">
        <h2 class="card-title">${icons.book} ${ed ? 'Your edition' : 'Edition'}</h2>
        ${book.editions > 1 ? `<span class="faint small">${pluralize(book.editions, 'edition')}</span>` : ''}
      </div>
      ${ed ? `
        <div class="ed-current">
          ${coverHTML({ title: ed.title, authors: book.authors, cover: book.edition.fields.includes('cover') ? book.cover : ed.cover || book.cover }, 'cover-sm')}
          <div class="ed-body">
            <div class="ed-title">${esc(ed.title)}</div>
            ${original ? `<div class="ed-original">${esc(original)}</div>` : ''}
            <div class="ed-meta">${esc(editionMeta(ed))}</div>
            ${ed.isbn ? `<div class="ed-meta">ISBN ${esc(ed.isbn)}</div>` : ''}
          </div>
        </div>`
    : `<p class="muted small ed-hint">Reading a translation or a particular printing? Choose it to use its title, cover and page count.</p>`}
      <div class="btn-row ed-actions">
        <button class="btn btn-sm" id="ed-change">${ed ? 'Change edition' : 'Choose your edition'}</button>
        ${ed ? '<button class="btn btn-sm btn-ghost" id="ed-reset">Use original</button>' : ''}
      </div>
    </section>`;
}

/** Wire the card's buttons. `onChange()` re-renders the page. */
export function bindEditionCard(root, book, onChange) {
  const card = root.querySelector('#edition-card');
  if (!card) return;
  const save = async (message) => {
    // A preview isn't saved just because you looked at another edition.
    if (!book.preview) await db.put('books', book);
    toast(message);
    onChange();
  };
  card.querySelector('#ed-change').onclick = async () => {
    const ed = await openEditionSheet(book);
    if (!ed) return;
    setEdition(book, ed, { keepCover: false });
    const format = formatOf(ed.format);
    if (format) book.format = format;
    await save(`Showing “${book.title}”`);
  };
  const reset = card.querySelector('#ed-reset');
  if (reset) {
    reset.onclick = async () => {
      clearEdition(book);
      await save('Back to the original edition');
    };
  }
}

/** Language chips: yours first, then the most common; editions without one last. */
function languageGroups(list) {
  const counts = new Map();
  for (const e of list) counts.set(e.language || '', (counts.get(e.language || '') || 0) + 1);
  const mine = marcOf(bookLanguage());
  return [...counts.entries()]
    .sort(([a, n], [b, m]) => (a === mine ? -1 : b === mine ? 1 : !a ? 1 : !b ? -1 : m - n || compareText(languageName(a), languageName(b))))
    .map(([code, n]) => ({ code, n, label: code ? languageName(code) : 'Other' }));
}

/** Sheet listing every edition. Resolves the chosen edition, or undefined. */
export function openEditionSheet(book) {
  const mine = marcOf(bookLanguage());
  return openSheet((sheet, close) => {
    sheet.classList.add('edition-sheet');
    sheet.insertAdjacentHTML('beforeend', `
      <h2>Editions</h2>
      <p class="sheet-sub">${esc(book.work?.title || book.title)}</p>
      <div id="ed-body"><div class="spinner"></div></div>`);
    const body = sheet.querySelector('#ed-body');
    const state = { lang: null, q: '', shown: PAGE };
    let all = [];
    let total = 0;

    const filtered = () => {
      const q = fold(state.q.trim());
      return all.filter((e) => (state.lang === null || (e.language || '') === state.lang)
        && (!q || fold(`${e.title} ${e.subtitle} ${e.publisher} ${e.isbn} ${e.year || ''}`).includes(q)));
    };

    const rowHTML = (e) => {
      const current = book.edition?.key === e.key;
      return `
        <button class="ed-row ${current ? 'current' : ''}" data-key="${esc(e.key)}">
          ${coverHTML({ title: e.title, authors: book.authors, cover: e.cover }, 'cover-xs')}
          <span class="ed-body">
            <span class="ed-title">${esc(e.title)}${e.subtitle ? `<span class="faint">: ${esc(e.subtitle)}</span>` : ''}</span>
            <span class="ed-meta">${esc(editionMeta(e)) || 'No details'}</span>
            ${e.isbn ? `<span class="ed-meta faint">ISBN ${esc(e.isbn)}</span>` : ''}
          </span>
          ${current ? `<span class="ed-check">${icons.check}</span>` : ''}
        </button>`;
    };

    const drawList = () => {
      const list = filtered();
      const listEl = body.querySelector('#ed-list');
      listEl.innerHTML = list.length
        ? list.slice(0, state.shown).map(rowHTML).join('')
          + (list.length > state.shown ? `<button class="btn btn-block btn-ghost" id="ed-more">Show ${Math.min(PAGE, list.length - state.shown)} more of ${list.length - state.shown}</button>` : '')
        : '<p class="hint">No editions match.</p>';
      body.querySelectorAll('#ed-langs .chip').forEach((c) => c.classList.toggle('active', 'all' in c.dataset ? state.lang === null : c.dataset.lang === state.lang));
    };

    const draw = () => {
      const groups = languageGroups(all);
      body.innerHTML = `
        <div class="chips" id="ed-langs">
          <button class="chip" data-all>All <span class="count">${all.length}</span></button>
          ${groups.map((g) => `<button class="chip" data-lang="${esc(g.code)}">${esc(g.label)} <span class="count">${g.n}</span></button>`).join('')}
        </div>
        <div class="search-box">${icons.search}<input type="search" id="ed-q" placeholder="Title, publisher, year or ISBN" autocomplete="off"></div>
        ${total > all.length ? `<p class="faint small">Showing the first ${all.length} of ${total} editions.</p>` : ''}
        <div class="ed-list" id="ed-list"></div>`;
      body.querySelector('#ed-q').addEventListener('input', (e) => { state.q = e.target.value; state.shown = PAGE; drawList(); });
      drawList();
    };

    body.addEventListener('click', (e) => {
      const chip = e.target.closest('#ed-langs .chip');
      if (chip) {
        state.lang = 'all' in chip.dataset ? null : chip.dataset.lang;
        state.shown = PAGE;
        drawList();
        return;
      }
      if (e.target.closest('#ed-more')) { state.shown += PAGE; drawList(); return; }
      const row = e.target.closest('.ed-row');
      if (row) close(all.find((x) => x.key === row.dataset.key));
    });

    loadEditions(book.sourceId).then((res) => {
      total = res.total;
      // Your edition first, then ones in your language, then those with a cover, newest first.
      all = [...res.list].sort((a, b) => (b.key === book.edition?.key) - (a.key === book.edition?.key)
        || (b.language === mine) - (a.language === mine)
        || Boolean(b.cover) - Boolean(a.cover)
        || (b.year || 0) - (a.year || 0));
      if (!all.length) { body.innerHTML = '<p class="hint">Open Library doesn\'t list any editions of this book.</p>'; return; }
      // Start on your language when there's an edition in it.
      if (all.some((x) => x.language === mine) && mine !== 'eng') state.lang = mine;
      draw();
    }).catch((err) => {
      body.innerHTML = `<p class="hint error">${esc(err.message)}</p>`;
    });
  });
}
