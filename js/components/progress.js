// Reading progress: the "update progress" sheet, the progress card on the
// book page and the "Currently reading" strip in the library.
//
// Every update is stored as a session ({ from, to, pages, date }) so stats can
// show pages read per day, streaks and reading pace.

import * as db from '../db.js';
import { esc, uid, todayISO, formatDate, pluralize, parseISODate } from '../utils.js';
import { icons, openSheet, toast } from '../ui.js';
import { haptic, pop } from '../motion.js';
import { progressOf, authorNames, applyStatus } from '../books.js';
import { coverInner } from './cover.js';
import { openLogSheet } from './log.js';

const nowTime = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const daysBetween = (a, b) => Math.round((parseISODate(b) - parseISODate(a)) / 864e5);

export async function sessionsFor(bookId) {
  const list = await db.getByIndex('sessions', 'bookId', bookId);
  return list.sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')) || (b.addedAt || '').localeCompare(a.addedAt || ''));
}

/** Pages per day since the current read started, and an estimated finish date. */
export function paceOf(book) {
  const p = progressOf(book);
  if (!book.startedOn || p.page === null || !p.pages) return null;
  const read = p.page; // a read starts on page 0
  const days = Math.max(1, daysBetween(book.startedOn, todayISO()) + 1);
  const perDay = read / days;
  if (perDay <= 0) return null;
  const left = Math.max(0, p.pages - p.page);
  const eta = new Date();
  eta.setDate(eta.getDate() + Math.ceil(left / perDay));
  return { perDay, daysLeft: Math.ceil(left / perDay), eta };
}

/**
 * Ask for the current page (or percentage). Saves a session and moves the
 * book to "Reading" if needed. Resolves 'saved', 'finished' or undefined.
 */
export function openProgressSheet(book) {
  const p = progressOf(book);
  const hasPages = Boolean(book.pages);
  // Pages when we know the page count, unless the last update was a percentage.
  let mode = hasPages && !(book.page === null && book.percent !== null) ? 'page' : 'percent';

  return openSheet((sheet, close) => {
    sheet.insertAdjacentHTML('beforeend', `
      <div class="qa-head">
        <div class="cover cover-sm">${coverInner(book, { size: 'sm' })}</div>
        <div><h2>Update progress</h2><p class="sheet-sub">${esc(book.title)}${book.authors?.length ? ` · ${esc(authorNames(book))}` : ''}</p></div>
      </div>
      <div class="segmented segmented-sm" id="pg-mode" ${hasPages ? '' : 'hidden'}>
        <button data-mode="page">Page</button>
        <button data-mode="percent">Percent</button>
      </div>
      <div class="progress-input">
        <button class="icon-btn step" data-step="-1" aria-label="Back">−</button>
        <label class="pg-value"><input id="pg-num" type="number" inputmode="numeric" min="0"><span id="pg-of"></span></label>
        <button class="icon-btn step" data-step="1" aria-label="Forward">+</button>
      </div>
      <input type="range" id="pg-range" class="pg-range" min="0">
      <div class="chip-wrap pg-quick" id="pg-quick"></div>
      <div class="field-row">
        <div class="field"><label for="pg-date">Date</label><input type="date" id="pg-date" max="${todayISO()}"></div>
        <div class="field"><label for="pg-min">Minutes (optional)</label><input type="number" id="pg-min" inputmode="numeric" min="0" placeholder="–"></div>
      </div>
      <p class="pg-note faint small" id="pg-note"></p>
      <button class="btn btn-primary btn-block" id="pg-save">Save progress</button>
      <button class="btn btn-block" id="pg-finish" style="margin-top:10px">${icons.check} I finished it</button>`);

    const $ = (s) => sheet.querySelector(s);
    const num = $('#pg-num');
    const range = $('#pg-range');
    $('#pg-date').value = todayISO();
    const startPage = p.page ?? 0;
    const startPct = p.pct !== null ? Math.round(p.pct * 1000) / 10 : 0;

    const max = () => (mode === 'page' ? book.pages : 100);
    const current = () => Math.min(max(), Math.max(0, Number(num.value) || 0));

    function paintNote() {
      const v = current();
      const delta = mode === 'page' ? v - startPage : Math.round((v - startPct) * 10) / 10;
      const pct = mode === 'page' ? Math.round((v / book.pages) * 100) : Math.round(v);
      $('#pg-note').textContent = delta > 0
        ? `+${mode === 'page' ? pluralize(delta, 'page') : `${delta}%`} since last time · ${pct}% done`
        : delta < 0 ? `Going back ${mode === 'page' ? pluralize(-delta, 'page') : `${-delta}%`}` : `${pct}% done`;
      range.value = v;
      range.style.setProperty('--pct', `${(v / max()) * 100}%`);
    }

    function setMode(m) {
      // Convert the value so switching doesn't lose the position.
      if (num.value !== '' && m !== mode && hasPages) {
        num.value = m === 'percent'
          ? String(Math.round((current() / book.pages) * 1000) / 10)
          : String(Math.round((current() / 100) * book.pages));
      } else if (num.value === '') {
        num.value = String(m === 'page' ? startPage : startPct);
      }
      mode = m;
      sheet.querySelectorAll('#pg-mode button').forEach((b) => b.classList.toggle('active', b.dataset.mode === m));
      $('#pg-of').textContent = m === 'page' ? `of ${book.pages}` : '%';
      num.max = String(max());
      range.max = String(max());
      range.step = m === 'page' ? '1' : '0.5';
      const steps = m === 'page' ? [10, 25, 50] : [5, 10, 25];
      $('#pg-quick').innerHTML = steps.map((s) => `<button class="chip" data-add="${s}">+${s}${m === 'page' ? '' : '%'}</button>`).join('');
      paintNote();
    }

    $('#pg-mode').onclick = (e) => { const b = e.target.closest('[data-mode]'); if (b) setMode(b.dataset.mode); };
    sheet.querySelectorAll('[data-step]').forEach((b) => {
      b.onclick = () => { num.value = String(Math.min(max(), Math.max(0, current() + Number(b.dataset.step)))); paintNote(); haptic(4); };
    });
    $('#pg-quick').onclick = (e) => {
      const b = e.target.closest('[data-add]');
      if (!b) return;
      num.value = String(Math.min(max(), current() + Number(b.dataset.add)));
      paintNote();
      haptic(4);
    };
    num.addEventListener('input', paintNote);
    num.addEventListener('focus', () => num.select());
    range.addEventListener('input', () => { num.value = range.value; paintNote(); });

    num.value = String(mode === 'page' ? startPage : startPct);
    setMode(mode);

    const commit = async (finished) => {
      const date = $('#pg-date').value || todayISO();
      const v = finished ? max() : current();
      const from = mode === 'page' ? startPage : (hasPages ? Math.round((startPct / 100) * book.pages) : null);
      const to = mode === 'page' ? v : (hasPages ? Math.round((v / 100) * book.pages) : null);
      const pages = from !== null && to !== null ? to - from : null;
      const minutes = Number($('#pg-min').value) || null;
      if (pages || minutes || (mode === 'percent' && v !== startPct)) {
        await db.put('sessions', {
          id: uid(),
          bookId: book.id,
          date,
          time: date === todayISO() ? nowTime() : '',
          from,
          to,
          pages,
          percent: mode === 'percent' ? v : null,
          minutes,
        });
      }
      if (book.status !== 'reading' && !finished) applyStatus(book, 'reading');
      if (mode === 'page') { book.page = v; book.percent = null; } else { book.percent = v; book.page = hasPages ? to : null; }
      if (book.startedOn && date < book.startedOn) book.startedOn = date;
      await db.put('books', book);
      return date;
    };

    $('#pg-save').onclick = async () => {
      const done = current() >= max() && max() > 0;
      await commit(false);
      haptic();
      toast(done ? 'Last page! Tap “I finished it” to log the book.' : 'Progress saved');
      close(done ? 'last-page' : 'saved');
    };
    $('#pg-finish').onclick = async () => {
      const date = await commit(true);
      close({ finished: true, date });
    };
  }).then(async (res) => {
    if (res && res.finished) return finishBook(book, res.date);
    return res;
  });
}

/** Mark a book as finished: the diary sheet records the dates, rating and a note. */
export async function finishBook(book, date = null) {
  const res = await openLogSheet(book, null, { finishDate: date });
  return res === 'saved' ? 'finished' : null;
}

/** Stop reading a book: logged in the diary as "did not finish". */
export async function abandonBook(book) {
  const res = await openLogSheet(book, null, { dnf: true });
  return res === 'saved' ? 'stopped' : null;
}

// ---------- Book page card ----------

export function progressCardHTML() {
  return '<section class="card progress-card" id="progress-card"></section>';
}

/** Render the progress card for a book you're reading. */
export async function mountProgressCard(root, book, onChange = () => {}) {
  const card = root.querySelector('#progress-card');
  if (!card) return;
  const sessions = await sessionsFor(book.id);
  const p = progressOf(book);
  const pace = paceOf(book);
  const pct = p.pct !== null ? Math.round(p.pct * 100) : 0;
  const days = book.startedOn ? daysBetween(book.startedOn, todayISO()) : null;
  const recent = sessions.filter((s) => !book.startedOn || s.date >= book.startedOn).slice(0, 4);

  card.innerHTML = `
    <div class="card-head wrap">
      <h2 class="card-title">${icons.bookOpen} Reading now</h2>
      <span class="faint small">${book.startedOn ? `Started ${formatDate(book.startedOn)}${days > 0 ? ` · day ${days + 1}` : ''}` : ''}</span>
    </div>
    <div class="pc-main">
      <div class="pc-big"><b>${pct}</b><small>%</small></div>
      <div class="pc-text">
        <div>${p.page !== null && p.pages ? `Page <b>${p.page}</b> of ${p.pages}` : p.pct !== null ? `${pct}% through` : 'Not started yet'}</div>
        ${pace ? `<div class="faint small">${Math.round(pace.perDay)} pages a day · done in about ${pluralize(pace.daysLeft, 'day')} (${pace.eta.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })})</div>` : `<div class="faint small">${p.pages ? `${p.pages - (p.page || 0)} pages to go` : 'Add the page count in Edit details to track pages'}</div>`}
      </div>
    </div>
    <div class="progress big"><i style="width:${pct}%"></i></div>
    <div class="btn-row pc-actions">
      <button class="btn btn-primary" id="pc-update">${icons.plus} Update progress</button>
      <button class="btn" id="pc-finish">${icons.check} Finished</button>
    </div>
    ${recent.length ? `<ul class="pc-sessions">${recent.map((s) => `
      <li><span>${formatDate(s.date, { day: 'numeric', month: 'short' })}</span>
        <span class="faint">${s.pages ? `${s.pages > 0 ? '+' : ''}${pluralize(s.pages, 'page')}${s.to !== null ? ` · to p. ${s.to}` : ''}` : s.percent !== null ? `${s.percent}%` : ''}${s.minutes ? ` · ${s.minutes} min` : ''}</span></li>`).join('')}</ul>` : ''}`;

  card.querySelector('#pc-update').onclick = async () => {
    const res = await openProgressSheet(book);
    if (res) onChange(res);
  };
  card.querySelector('#pc-finish').onclick = async () => {
    const res = await finishBook(book);
    if (res) onChange(res);
  };
}

// ---------- Currently reading strip ----------

/** Horizontal strip of the books you're reading, with one-tap progress updates. */
export function mountCurrentlyReading(slot, books, onChange = () => {}) {
  const list = books.filter((b) => b.status === 'reading')
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  if (!slot || !list.length) { if (slot) slot.innerHTML = ''; return; }
  slot.innerHTML = `
    <section class="cw">
      <h2 class="section-title">Currently reading</h2>
      <div class="cw-row">${list.map((b) => {
        const p = progressOf(b);
        const pct = p.pct !== null ? Math.round(p.pct * 100) : 0;
        return `
          <div class="cw-card" data-id="${b.id}">
            <a class="cw-link cr-link" href="#/book/${b.id}">
              <div class="cover cr-cover">${coverInner(b, { size: 'sm' })}</div>
              <div class="cw-body">
                <div class="cw-show">${esc(b.title)}</div>
                <div class="cw-ep">${esc((b.authors || [])[0]?.name || '')}</div>
                <div class="cw-progress"><i style="width:${pct}%"></i></div>
                <div class="cw-count faint">${p.page !== null && p.pages ? `p. ${p.page} / ${p.pages} · ` : ''}<b>${pct}%</b></div>
              </div>
            </a>
            <button class="cw-check" data-progress="${b.id}" aria-label="Update progress" title="Update progress">${icons.plus}</button>
          </div>`;
      }).join('')}</div>
    </section>`;
  slot.querySelectorAll('[data-progress]').forEach((btn) => {
    btn.onclick = async () => {
      const book = list.find((b) => b.id === btn.dataset.progress);
      const res = await openProgressSheet(book);
      if (res) { pop(btn); onChange(res); }
    };
  });
}
