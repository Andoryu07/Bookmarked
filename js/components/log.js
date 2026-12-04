// Reading diary: the "finished a book" sheet and the per-book reading history.
//
// A diary entry ("read") records one finished — or abandoned — read:
// { bookId, date (finished / stopped), started, rating, reread, format, note, dnf, page }

import * as db from '../db.js';
import { esc, uid, todayISO, formatDate, parseISODate, pluralize } from '../utils.js';
import { openSheet, confirmSheet, toast, icons } from '../ui.js';
import { createRatingInput, starsHTML } from './rating.js';
import { coverInner } from './cover.js';
import { FORMATS, progressOf } from '../books.js';

export async function entriesFor(bookId) {
  const list = await db.getByIndex('reads', 'bookId', bookId);
  return list.sort(compareEntries);
}

/** Newest first: by date, then when it was logged. */
export function compareEntries(a, b) {
  return b.date.localeCompare(a.date) || (b.addedAt || '').localeCompare(a.addedAt || '');
}

/** Has this book been finished before (so a new read counts as a reread)? */
export async function readBefore(book) {
  if (book.status === 'read') return true;
  return (await entriesFor(book.id)).some((e) => !e.dnf);
}

export const daysTaken = (e) => (e.started && e.date >= e.started
  ? Math.round((parseISODate(e.date) - parseISODate(e.started)) / 864e5) + 1
  : null);

/**
 * Open the diary sheet for a book. Pass `entry` to edit an existing one.
 * opts.dnf logs an abandoned read; opts.finishDate pre-fills the date.
 * Resolves 'saved' | 'deleted' | undefined.
 */
export async function openLogSheet(book, entry = null, { dnf = false, finishDate = null, openLink = false, pastRead = false } = {}) {
  const existing = await entriesFor(book.id);
  const isNew = !entry;
  const finishedBefore = existing.filter((x) => !x.dnf && (!entry || x.id !== entry.id));
  const seenBefore = isNew
    ? book.status === 'read' || finishedBefore.length > 0
    : finishedBefore.some((x) => x.date <= entry.date) || Boolean(entry.reread);
  const p = progressOf(book);
  const e = entry ? { ...entry } : {
    id: uid(),
    bookId: book.id,
    date: finishDate || (pastRead ? '' : todayISO()),
    started: !pastRead && (book.status === 'reading' || book.status === 'dnf') ? book.startedOn : null,
    rating: dnf ? null : book.rating,
    reread: seenBefore && !dnf,
    format: book.format || 'print',
    note: '',
    dnf,
    page: dnf ? p.page : null,
  };
  const isDnf = Boolean(e.dnf);

  return openSheet((sheet, close) => {
    const title = !isNew ? 'Edit entry' : isDnf ? 'Stopped reading' : seenBefore ? 'Finished again' : 'Finished reading';
    sheet.insertAdjacentHTML('beforeend', `
      <div class="qa-head">
        <div class="cover cover-sm">${coverInner(book, { size: 'sm' })}</div>
        <div><h2>${title}</h2><p class="sheet-sub">${esc(book.title)}${finishedBefore.length ? ` · read ${finishedBefore.length}× before` : ''}</p></div>
      </div>
      <div class="field-row">
        <div class="field"><label for="l-start">Started</label><input type="date" id="l-start" max="${todayISO()}"></div>
        <div class="field"><label for="l-date">${isDnf ? 'Stopped' : 'Finished'}</label><input type="date" id="l-date" max="${todayISO()}"></div>
      </div>
      ${isDnf ? `<div class="field"><label for="l-page">Stopped at page</label><input type="number" id="l-page" inputmode="numeric" min="0" ${book.pages ? `max="${book.pages}" placeholder="of ${book.pages}"` : ''}></div>` : ''}
      <div class="field"><span class="label">Format</span>
        <div class="segmented" id="l-format" style="margin:0">${Object.entries(FORMATS).map(([k, f]) => `<button data-format="${k}">${f.label}</button>`).join('')}</div>
      </div>
      <div class="field"><span class="label">Rating</span><div id="l-rating"></div></div>
      <label class="check rewatch-check" ${seenBefore && !isDnf ? '' : 'hidden'}><input type="checkbox" id="l-reread"> <span class="rewatch-icon">${icons.repeat}</span> This was a reread</label>
      <label class="check"><input type="checkbox" id="l-update" checked> Use this as my rating for “${esc(book.title)}”</label>
      <div class="field"><label for="l-note">Diary note</label><textarea id="l-note" placeholder="${isDnf ? 'Why did you put it down?' : 'Where you read it, how it made you feel…'}"></textarea></div>
      <button class="btn btn-primary btn-block" id="l-save">${isNew ? 'Save to diary' : 'Save'}</button>
      ${openLink ? `<a class="btn btn-block" href="#/book/${book.id}" style="margin-top:10px">Open ${esc(book.title)}</a>` : ''}
      ${isNew ? '' : `<button class="btn btn-danger btn-block" id="l-delete" style="margin-top:10px">${icons.trash} Delete entry</button>`}`);

    const $ = (s) => sheet.querySelector(s);
    $('#l-start').value = e.started || '';
    $('#l-date').value = e.date;
    $('#l-reread').checked = Boolean(e.reread);
    $('#l-note').value = e.note || '';
    if ($('#l-page')) $('#l-page').value = e.page ?? '';
    let format = e.format || 'print';
    const syncFormat = () => sheet.querySelectorAll('#l-format button').forEach((b) => b.classList.toggle('active', b.dataset.format === format));
    $('#l-format').onclick = (ev) => { const b = ev.target.closest('[data-format]'); if (b) { format = b.dataset.format; syncFormat(); } };
    syncFormat();
    const updateRow = $('#l-update').closest('.check');
    let rating = e.rating;
    const syncUpdateRow = () => { updateRow.hidden = rating === null || rating === book.rating; };
    $('#l-rating').appendChild(createRatingInput({ value: rating, label: 'Rating', onChange: (v) => { rating = v; syncUpdateRow(); } }));
    syncUpdateRow();

    $('#l-save').onclick = async () => {
      if (!$('#l-date').value && pastRead) { $('#l-date').focus(); toast('When did you finish it?'); return; }
      e.date = $('#l-date').value || todayISO();
      e.started = $('#l-start').value || null;
      if (e.started && e.started > e.date) e.started = e.date;
      e.rating = rating;
      e.reread = seenBefore && !isDnf && $('#l-reread').checked;
      e.format = format;
      e.note = $('#l-note').value.trim();
      if ($('#l-page')) e.page = Number($('#l-page').value) || null;
      await db.put('reads', e);

      let dirty = Boolean(book.preview); // logging saves an unsaved preview
      if (isNew) {
        // A new entry closes the current read.
        book.status = isDnf ? 'dnf' : 'read';
        book.page = null;
        book.percent = null;
        book.startedOn = null;
        dirty = true;
      }
      if (format !== book.format && isNew) { book.format = format; dirty = true; }
      if (rating !== null && !updateRow.hidden && $('#l-update').checked) { book.rating = rating; dirty = true; }
      if (dirty) await db.put('books', book);

      toast(isNew ? (isDnf ? 'Moved to did not finish' : 'Added to your diary') : 'Entry updated');
      close('saved');
    };

    if (!isNew) {
      $('#l-delete').onclick = async () => {
        if (await confirmSheet({ title: 'Delete this diary entry?', message: 'The book stays in your library.' })) {
          await db.del('reads', e.id);
          toast('Entry deleted');
          close('deleted');
        }
      };
    }
  });
}

function spanText(e) {
  const days = daysTaken(e);
  const range = e.started && e.started !== e.date
    ? `${formatDate(e.started, { day: 'numeric', month: 'short', ...(e.started.slice(0, 4) !== e.date.slice(0, 4) ? { year: 'numeric' } : {}) })} – ${formatDate(e.date)}`
    : formatDate(e.date);
  return { range, days };
}

export function readRowsHTML(entries) {
  if (!entries.length) return '<p class="hint">No reads logged yet. When you finish this book, it shows up here with the dates.</p>';
  return `<ul class="mini-diary">${entries.map((e) => {
    const { range, days } = spanText(e);
    return `
    <li data-entry="${e.id}">
      <span class="mini-date">${range}</span>
      <span class="mini-what faint">${e.dnf ? `Stopped${e.page ? ` at p. ${e.page}` : ''}` : days ? pluralize(days, 'day') : ''}</span>
      ${e.dnf ? `<span class="mini-icon dnf-icon" title="Did not finish">${icons.flag}</span>` : ''}
      ${e.reread ? `<span class="mini-icon rewatch-icon" title="Reread">${icons.repeat}</span>` : ''}
      ${e.note ? `<span class="mini-icon" title="Has note">${icons.text}</span>` : ''}
      ${e.rating !== null ? starsHTML(e.rating) : ''}
    </li>`;
  }).join('')}</ul>`;
}

/** Render the "Reading history" card for a book. */
export async function mountReadsSection(root, book, onSaved = () => {}) {
  let container = root.querySelector('#reads-card');
  if (!container) {
    container = document.createElement('section');
    container.className = 'card';
    container.id = 'reads-card';
    const anchor = root.querySelector('#reads-anchor');
    anchor ? anchor.replaceWith(container) : root.appendChild(container);
  }

  async function draw() {
    const entries = await entriesFor(book.id);
    const finished = entries.filter((e) => !e.dnf).length;
    container.innerHTML = `
      <div class="card-head">
        <h2 class="card-title">Reading history</h2>
        <span class="faint small">${finished ? `Read ${finished}×` : ''}</span>
      </div>
      ${readRowsHTML(entries)}
      ${book.preview ? '' : `<button class="btn btn-sm btn-ghost log-past" id="log-past">${icons.plus} Log a past read</button>`}`;
    container.querySelectorAll('[data-entry]').forEach((li) => {
      li.onclick = async () => {
        const entry = entries.find((x) => x.id === li.dataset.entry);
        const res = await openLogSheet(book, entry);
        if (res) { onSaved(res); draw(); }
      };
    });
    container.querySelector('#log-past')?.addEventListener('click', async () => {
      // A past read doesn't change what you're doing now.
      const snapshot = { status: book.status, page: book.page, percent: book.percent, startedOn: book.startedOn };
      const res = await openLogSheet(book, null, { pastRead: true });
      if (res === 'saved' && snapshot.status === 'reading') {
        Object.assign(book, snapshot);
        await db.put('books', book);
      }
      if (res) { onSaved(res); draw(); }
    });
  }

  await draw();
  return { refresh: draw };
}
