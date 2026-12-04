// Building blocks of the book page.

import { esc, debounce, formatRating } from '../utils.js';
import { icons, openSheet, confirmSheet, toast } from '../ui.js';
import { scoreRingHTML } from './rating.js';
import { coverInner } from './cover.js';
import { refreshIfStale, hasPreview, loadBook, FORMATS } from '../books.js';
import { coverLarge, isbnCoverUrl } from '../api.js';
import { pop, haptic } from '../motion.js';
import * as db from '../db.js';

export const authorLinks = (book) => (book.authors || [])
  .map((a) => (a.key ? `<a class="link" href="#/author/${esc(a.key)}">${esc(a.name)}</a>` : esc(a.name)))
  .join(', ');

export const genreLinks = (book, cls = '') => (book.genres || [])
  .map((g) => `<a class="${cls}" href="#/genre/${encodeURIComponent(g)}">${esc(g)}</a>`).join('');

export function heroHTML(book) {
  const big = coverLarge(book.cover);
  const bg = big ? `<img class="blur" src="${esc(big)}" alt="">` : '';
  const meta = [
    book.year,
    book.pages ? `${book.pages} pages` : '',
    book.format && book.format !== 'print' ? FORMATS[book.format].label : '',
  ].filter(Boolean).join(' · ');
  return `
    <header class="hero">
      <div class="hero-backdrop">${bg}</div>
      <div class="hero-main">
        <div class="cover hero-cover" data-vt="cover">${coverInner({ ...book, coverLarge: big }, { large: true })}</div>
        <div class="hero-text">
          <div class="hero-kicker">${esc(book.series || (book.genres || [])[0] || 'Book')}</div>
          <h1 class="hero-title">${esc(book.title)}</h1>
          ${book.subtitle ? `<div class="hero-subtitle">${esc(book.subtitle)}</div>` : ''}
          ${book.authors?.length ? `<div class="hero-authors">by ${authorLinks(book)}</div>` : ''}
          <div class="hero-meta">${esc(meta)}</div>
        </div>
        <div class="hero-rings">
          <div class="hero-ring public" id="public-ring" ${book.publicRating ? '' : 'hidden'}>${publicRingHTML(book)}</div>
          <div class="hero-ring" id="hero-ring">${scoreRingHTML(book.rating)}</div>
        </div>
      </div>
      ${book.genres?.length ? `<div class="hero-genres">${genreLinks(book)}</div>` : ''}
    </header>`;
}

function publicRingHTML(book) {
  const pr = book.publicRating;
  return scoreRingHTML(pr ? pr.value : null, 'Public', 'Open Library rating');
}

export function formatCount(n, word = 'vote') {
  if (!n) return '';
  if (n >= 1e6) return `${(n / 1e6).toFixed(1).replace(/\.0$/, '')}M ${word}s`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1).replace(/\.0$/, '')}k ${word}s`;
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

/** "Open Library readers 8.4 · 350 votes — you +0.6" line under the rating input. */
export function compareHTML(pub, mine, votes = 0) {
  if (pub === null || pub === undefined) return '';
  const diff = mine === null || mine === undefined ? null : Math.round((mine - pub) * 10) / 10;
  const diffText = diff === null ? '' : diff === 0
    ? '<span class="cmp-diff same">Same as everyone</span>'
    : `<span class="cmp-diff ${diff > 0 ? 'up' : 'down'}">${diff > 0 ? '▲' : '▼'} ${formatRating(Math.abs(diff))} ${diff > 0 ? 'above' : 'below'} average</span>`;
  return `
    <div class="cmp">
      <span class="cmp-label">Open Library readers</span>
      <span class="cmp-score">${formatRating(pub)}<small>/10</small></span>
      ${votes ? `<span class="faint small">${formatCount(votes)}</span>` : ''}
      ${diffText}
    </div>`;
}

/** Update the public ring + comparison after a background refresh. */
export function updatePublic(root, book) {
  const ring = root.querySelector('#public-ring');
  if (ring) {
    ring.hidden = !book.publicRating;
    ring.innerHTML = publicRingHTML(book);
  }
  const cmp = root.querySelector('#compare');
  if (cmp) {
    const pr = book.publicRating;
    cmp.innerHTML = pr ? compareHTML(pr.value, book.rating, pr.votes) : '';
  }
}

/**
 * For books not in the library yet, details have to be downloaded first.
 * Shows a placeholder right away (so page transitions don't stall), loads the
 * preview, then calls `rerender`. Returns true when it took over.
 */
export async function previewGate(root, ref, rerender) {
  if (!ref.includes(':') || hasPreview(ref)) return false;
  if (await db.findBySource(ref)) return false;
  document.body.classList.remove('overlay-top');
  root.innerHTML = `
    <div class="detail-skeleton">
      <div class="cover skeleton-block"></div>
      <div class="ds-lines"><div class="sk-line"></div><div class="sk-line"></div><div class="sk-line short"></div></div>
    </div>
    <div class="sk-card skeleton-block"></div><div class="sk-card skeleton-block"></div>`;
  loadBook(ref).then(() => {
    if (location.hash.endsWith(`/${ref}`)) rerender();
  }).catch((err) => {
    if (!location.hash.endsWith(`/${ref}`)) return;
    root.innerHTML = `<div class="empty">${icons.search}<h2>${navigator.onLine ? 'Couldn\'t load this book' : 'You\'re offline'}</h2>
      <p>${esc(err.message || 'Books that aren\'t in your library are loaded from the internet.')}</p>
      <button class="btn btn-primary" id="retry">Try again</button></div>`;
    root.querySelector('#retry').onclick = () => previewGate(root, ref, rerender);
  });
  return true;
}

/** Note shown on preview pages, removed as soon as the book is saved. */
export function previewNoteHTML(book) {
  return book.preview ? `<p class="preview-note" id="preview-note">${icons.plus}<span>Not in your library yet — add it to a shelf, rate it or favorite it to save it.</span></p>` : '';
}

export function watchPreviewSave(root, book, onSaved = () => {}) {
  if (!book.preview) return () => {};
  const handler = (e) => {
    if (e.detail.record !== book) return;
    root.querySelector('#preview-note')?.remove();
    document.getElementById('more')?.removeAttribute('hidden');
    onSaved();
  };
  window.addEventListener('db-saved', handler);
  return () => window.removeEventListener('db-saved', handler);
}

/**
 * Fetch fresh details (public rating, page count…) in the background when
 * they're stale. Re-renders the page if the user hasn't touched it yet,
 * otherwise only updates the public score.
 */
export function backgroundRefresh(root, book, rerender) {
  let touched = false;
  const mark = () => { touched = true; };
  root.addEventListener('pointerdown', mark, { once: true });
  root.addEventListener('input', mark, { once: true });
  refreshIfStale(book).then((updated) => {
    if (!updated || !location.hash.endsWith(`/${book.id}`)) return;
    if (touched || document.querySelector('.sheet-backdrop')) updatePublic(root, book);
    else rerender();
  });
}

/** Refresh the score ring after the rating changes. */
export function updateHeroRing(root, value) {
  const el = root.querySelector('#hero-ring');
  if (!el) return;
  const tmp = document.createElement('div');
  tmp.innerHTML = scoreRingHTML(value);
  const bar = el.querySelector('.ring-bar');
  const next = tmp.querySelector('.ring-bar');
  if (bar && next) {
    bar.setAttribute('stroke', next.getAttribute('stroke'));
    bar.setAttribute('stroke-dashoffset', next.getAttribute('stroke-dashoffset'));
    el.querySelector('.ring-value').innerHTML = tmp.querySelector('.ring-value').innerHTML;
  } else {
    el.innerHTML = tmp.innerHTML;
  }
}

export function overviewHTML(book) {
  if (!book.overview) return '';
  return `<p class="overview" id="overview">${esc(book.overview)}</p>`;
}

/** Wire up "show more" on a long description. */
export function clampOverview(root) {
  const p = root.querySelector('#overview');
  if (!p) return;
  p.classList.add('clamped');
  requestAnimationFrame(() => {
    if (p.scrollHeight <= p.clientHeight + 2) { p.classList.remove('clamped'); return; }
    p.addEventListener('click', () => p.classList.toggle('clamped'));
  });
}

/** Shelf buttons (want / reading / read) plus favorite. */
export function shelfButtonsHTML(book) {
  const on = (s) => (book.status === s ? 'on' : '');
  return `
    <div class="action-row">
      <button class="action ${on('want') ? 'on wl' : ''}" data-shelf="want">${icons.bookmark}<span>To read</span></button>
      <button class="action ${on('reading') ? 'on reading' : ''}" data-shelf="reading">${icons.bookOpen}<span>Reading</span></button>
      <button class="action ${on('read') ? 'on seen' : ''} ${on('dnf') ? 'on dnf' : ''}" data-shelf="read">${book.status === 'dnf' ? icons.flag : icons.check}<span>${book.status === 'dnf' ? 'Stopped' : 'Read'}</span></button>
      <button class="action ${book.favorite ? 'on fav' : ''}" data-fav>${icons.heart}<span>Favorite</span></button>
    </div>`;
}

export function syncShelfButtons(root, book) {
  const box = root.querySelector('.action-row');
  if (!box) return;
  const tmp = document.createElement('div');
  tmp.innerHTML = shelfButtonsHTML(book);
  box.querySelectorAll('button').forEach((b, i) => {
    const fresh = tmp.querySelectorAll('button')[i];
    b.className = fresh.className;
    b.innerHTML = fresh.innerHTML;
  });
}

/** Favorite toggle; shelf buttons are handled by the page (they open sheets). */
export function bindFavorite(root, book, onChange = () => {}) {
  const btn = root.querySelector('[data-fav]');
  btn?.addEventListener('click', async () => {
    book.favorite = !book.favorite;
    await db.put('books', book);
    syncShelfButtons(root, book);
    if (book.favorite) pop(btn.querySelector('svg'));
    haptic();
    toast(book.favorite ? 'Added to favorites' : 'Removed from favorites');
    onChange();
  });
}

/** "Your copy": format and whether you own it. */
export function copyCardHTML(book) {
  return `
    <section class="card copy-card">
      <div class="card-head"><h2 class="card-title">Your copy</h2></div>
      <div class="chip-wrap" id="formats">
        ${Object.entries(FORMATS).map(([k, f]) => `<button class="chip ${book.format === k ? 'active' : ''}" data-format="${k}">${icons[f.icon]}${f.label}</button>`).join('')}
      </div>
      <label class="check owned-check"><input type="checkbox" id="owned" ${book.owned ? 'checked' : ''}> I own this book</label>
      <div class="tag-editor">
        <span class="label">Tags</span>
        <div class="chip-wrap" id="tags"></div>
        <input id="tag-input" type="text" list="tag-list" placeholder="Add a tag (e.g. book-club, gift)" autocomplete="off" enterkeyhint="done">
        <datalist id="tag-list"></datalist>
      </div>
    </section>`;
}

const cleanTag = (t) => t.trim().toLowerCase().replace(/^#/, '').replace(/\s+/g, '-').slice(0, 40);

/** Open the library filtered to one tag. */
function openTag(tag) {
  try {
    const state = JSON.parse(localStorage.getItem('library-state')) || {};
    state.shelf = 'all';
    state.adv = { ...(state.adv || {}), tags: [tag] };
    localStorage.setItem('library-state', JSON.stringify(state));
  } catch { /* ignore */ }
  location.hash = '#/library';
}

async function bindTags(root, book, onChange) {
  const wrap = root.querySelector('#tags');
  const input = root.querySelector('#tag-input');
  if (!wrap || !input) return;
  const all = [...new Set((await db.getAll('books')).flatMap((b) => b.tags || []))].sort();
  root.querySelector('#tag-list').innerHTML = all.map((t) => `<option value="${esc(t)}">`).join('');
  const draw = () => {
    wrap.innerHTML = (book.tags || []).map((t) => `
      <span class="chip tag-chip"><button type="button" data-tag="${esc(t)}">#${esc(t)}</button><button type="button" class="tag-x" data-untag="${esc(t)}" aria-label="Remove tag ${esc(t)}">×</button></span>`).join('');
  };
  const save = async () => { await db.put('books', book); onChange('tags'); };
  const add = async () => {
    const tags = input.value.split(',').map(cleanTag).filter(Boolean);
    input.value = '';
    const next = [...new Set([...(book.tags || []), ...tags])];
    if (next.length === (book.tags || []).length) return;
    book.tags = next;
    draw();
    await save();
  };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(); } });
  input.addEventListener('change', add); // picking a suggestion
  wrap.addEventListener('click', async (e) => {
    const x = e.target.closest('[data-untag]');
    if (x) {
      book.tags = (book.tags || []).filter((t) => t !== x.dataset.untag);
      draw();
      await save();
      return;
    }
    const t = e.target.closest('[data-tag]');
    if (t && !book.preview) openTag(t.dataset.tag);
  });
  draw();
}

export function bindCopyCard(root, book, onChange = () => {}) {
  root.querySelector('#formats')?.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-format]');
    if (!b || b.dataset.format === book.format) return;
    book.format = b.dataset.format;
    root.querySelectorAll('[data-format]').forEach((x) => x.classList.toggle('active', x === b));
    await db.put('books', book);
    haptic();
    onChange('format');
  });
  root.querySelector('#owned')?.addEventListener('change', async (e) => {
    book.owned = e.target.checked;
    await db.put('books', book);
    toast(book.owned ? 'Added to your collection' : 'Removed from your collection');
    onChange('owned');
  });
  bindTags(root, book, onChange);
}

/** Review text area with autosave. */
export function reviewCardHTML(book) {
  return `
    <section class="card">
      <div class="card-head">
        <h2 class="card-title">Your review</h2>
        <span class="save-state faint small" id="review-state"></span>
      </div>
      <textarea id="review" placeholder="What did you think?">${esc(book.review || '')}</textarea>
    </section>`;
}

export function bindReview(root, book) {
  const ta = root.querySelector('#review');
  const state = root.querySelector('#review-state');
  const save = async () => {
    if (ta.value === (book.review || '')) return;
    book.review = ta.value;
    await db.put('books', book);
    state.textContent = 'Saved';
    setTimeout(() => { state.textContent = ''; }, 1500);
  };
  const debounced = debounce(save, 800);
  ta.addEventListener('input', () => { state.textContent = 'Editing…'; debounced(); });
  ta.addEventListener('blur', save);
  return save; // call on view cleanup to flush
}

/** "More" menu in the top bar: edit details / delete. */
export function openMoreMenu(book, extraItems = []) {
  return openSheet((sheet, close) => {
    sheet.insertAdjacentHTML('beforeend', `
      <h2>${esc(book.title)}</h2>
      <div class="menu">
        ${extraItems.map((x, i) => `<button class="menu-item" data-extra="${i}">${x.icon || ''}<span>${esc(x.label)}</span></button>`).join('')}
        <button class="menu-item" data-act="edit">${icons.edit}<span>Edit details</span></button>
        ${book.sourceId ? `<a class="menu-item" href="https://openlibrary.org/works/${esc(book.sourceId.replace(/^ol:/, ''))}" target="_blank" rel="noopener">${icons.bookOpen}<span>Open on Open Library</span></a>` : ''}
        <button class="menu-item danger" data-act="delete">${icons.trash}<span>Delete from library</span></button>
      </div>`);
    sheet.querySelectorAll('[data-extra]').forEach((b) => {
      b.onclick = () => { close(); extraItems[Number(b.dataset.extra)].run(); };
    });
    sheet.querySelector('[data-act="edit"]').onclick = () => close('edit');
    sheet.querySelector('[data-act="delete"]').onclick = () => close('delete');
  }).then(async (action) => {
    if (action === 'edit') return editDetails(book);
    if (action === 'delete') {
      const ok = await confirmSheet({
        title: `Delete “${book.title}”?`,
        message: 'Your rating, review, quotes, progress and diary entries for it will be removed too.',
      });
      if (ok) {
        await db.deleteBook(book.id);
        toast('Deleted');
        history.length > 1 ? history.back() : (location.hash = '#/library');
      }
    }
    return null;
  });
}

const EDITABLE = ['title', 'authors', 'year', 'pages', 'cover', 'genres', 'overview', 'isbn', 'series'];

function editDetails(book) {
  // Titles and authors of Open Library books follow the database; manual books can change everything.
  const manual = !book.sourceId;
  return openSheet((sheet, close) => {
    sheet.insertAdjacentHTML('beforeend', `
      <h2>Edit details</h2>
      ${manual ? `
        <div class="field"><label for="e-title">Title</label><input id="e-title" type="text"></div>
        <div class="field"><label for="e-authors">Author(s)</label><input id="e-authors" type="text" placeholder="Separate several with commas"></div>` : ''}
      <div class="field-row">
        <div class="field"><label for="e-year">Year</label><input id="e-year" type="number" inputmode="numeric"></div>
        <div class="field"><label for="e-pages">Pages</label><input id="e-pages" type="number" inputmode="numeric"></div>
      </div>
      <p class="faint small field-note">Set the page count of the edition you're reading so your progress adds up.</p>
      <div class="field"><label for="e-series">Series</label><input id="e-series" type="text" placeholder="e.g. Discworld #4"></div>
      <div class="field"><label for="e-isbn">ISBN</label><input id="e-isbn" type="text" inputmode="numeric"></div>
      <div class="field"><label for="e-cover">Cover image URL</label><input id="e-cover" type="text" inputmode="url"></div>
      <div class="field"><label for="e-genres">Genres (comma separated)</label><input id="e-genres" type="text"></div>
      <div class="field"><label for="e-overview">Description</label><textarea id="e-overview"></textarea></div>
      <button class="btn btn-primary btn-block" id="e-save">Save</button>`);
    const $ = (s) => sheet.querySelector(s);
    if (manual) {
      $('#e-title').value = book.title;
      $('#e-authors').value = (book.authors || []).map((a) => a.name).join(', ');
    }
    $('#e-year').value = book.year ?? '';
    $('#e-pages').value = book.pages ?? '';
    $('#e-series').value = book.series ?? '';
    $('#e-isbn').value = book.isbn ?? '';
    $('#e-cover').value = book.cover ?? '';
    $('#e-genres').value = (book.genres || []).join(', ');
    $('#e-overview').value = book.overview ?? '';
    $('#e-save').onclick = async () => {
      const before = Object.fromEntries(EDITABLE.map((k) => [k, JSON.stringify(book[k] ?? null)]));
      if (manual) {
        book.title = $('#e-title').value.trim() || book.title;
        book.authors = $('#e-authors').value.split(',').map((a) => a.trim()).filter(Boolean).map((name) => ({ name, key: null }));
      }
      book.year = Number($('#e-year').value) || null;
      book.pages = Number($('#e-pages').value) || null;
      book.series = $('#e-series').value.trim();
      book.isbn = $('#e-isbn').value.replace(/[^\dxX]/g, '');
      book.cover = $('#e-cover').value.trim() || (manual ? isbnCoverUrl(book.isbn) : null) || null;
      book.genres = $('#e-genres').value.split(',').map((g) => g.trim()).filter(Boolean);
      book.overview = $('#e-overview').value.trim();
      // Remember hand-edited fields so automatic refreshes don't overwrite them.
      const changed = EDITABLE.filter((k) => before[k] !== JSON.stringify(book[k] ?? null));
      if (changed.length) book.locked = [...new Set([...(book.locked || []), ...changed])];
      if (book.page && book.pages && book.page > book.pages) book.page = book.pages;
      await db.put('books', book);
      close('saved');
    };
  });
}

// ---------- Details card ----------

const LANGS = {
  eng: 'English', ger: 'German', fre: 'French', spa: 'Spanish', ita: 'Italian', por: 'Portuguese', dut: 'Dutch',
  rus: 'Russian', jpn: 'Japanese', chi: 'Chinese', kor: 'Korean', pol: 'Polish', cze: 'Czech', swe: 'Swedish',
  fin: 'Finnish', nor: 'Norwegian', dan: 'Danish', tur: 'Turkish', gre: 'Greek', heb: 'Hebrew', ara: 'Arabic',
  hun: 'Hungarian', rum: 'Romanian', ukr: 'Ukrainian', slo: 'Slovak', cat: 'Catalan', hin: 'Hindi',
};

/** Key facts as a definition list card. */
export function factsHTML(book) {
  const rows = [];
  const add = (label, value, html = false) => { if (value) rows.push([label, html ? value : esc(value)]); };
  add(book.authors?.length > 1 ? 'Authors' : 'Author', authorLinks(book), true);
  add('First published', book.year ? String(book.year) : '');
  add('Pages', book.pages ? `${book.pages}${book.sourceId && !(book.locked || []).includes('pages') ? ' (typical edition)' : ''}` : '');
  add('Series', book.series);
  add('Publishers', (book.publishers || []).join(', '));
  add('Editions', book.editions > 1 ? `${book.editions} on Open Library` : '');
  add('Languages', (book.languages || []).map((l) => LANGS[l] || l).slice(0, 6).join(', '));
  add('ISBN', book.isbn);
  if (book.publicRating) {
    add('Open Library rating', `${formatRating(book.publicRating.value)} / 10 · ${formatCount(book.publicRating.votes)}`);
  }
  if (book.readers) {
    add('On Open Library', [
      book.readers.read ? `${formatCount(book.readers.read, 'reader').replace(/s$/, 's')} read it` : '',
      book.readers.want ? `${book.readers.want.toLocaleString()} want to` : '',
    ].filter(Boolean).join(' · '));
  }
  if (!rows.length) return '';
  return `
    <section class="card facts-card">
      <h2 class="card-title">Details</h2>
      <dl class="facts">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>
    </section>`;
}
