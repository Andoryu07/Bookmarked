// Quotes and passages saved from a book: { id, text, page, note, addedAt }.

import * as db from '../db.js';
import { esc, uid } from '../utils.js';
import { openSheet, confirmSheet, toast, icons } from '../ui.js';
import { authorNames } from '../books.js';

/** Plain-text form for copying and sharing. */
export function quoteText(q, book) {
  const by = [authorNames(book).split(', ')[0], book.title].filter(Boolean).join(', ');
  return `“${q.text}”\n— ${by}${q.page ? `, p. ${q.page}` : ''}`;
}

export function quoteHTML(q, { book = null } = {}) {
  return `
    <figure class="quote" data-quote="${q.id}">
      <blockquote>${esc(q.text).replace(/\n/g, '<br>')}</blockquote>
      <figcaption>
        ${book ? `<a href="#/book/${book.id}" class="quote-book">${esc(book.title)}</a>` : ''}
        ${q.page ? `<span class="faint">p. ${q.page}</span>` : ''}
      </figcaption>
      ${q.note ? `<p class="quote-note">${esc(q.note)}</p>` : ''}
    </figure>`;
}

/** Add or edit a quote. Resolves 'saved' | 'deleted' | undefined. */
export function openQuoteSheet(book, quote = null) {
  const isNew = !quote;
  const q = quote ? { ...quote } : { id: uid(), text: '', page: book.status === 'reading' ? book.page : null, note: '', addedAt: new Date().toISOString() };
  return openSheet((sheet, close) => {
    sheet.insertAdjacentHTML('beforeend', `
      <h2>${isNew ? 'Save a quote' : 'Edit quote'}</h2>
      <p class="sheet-sub">${esc(book.title)}</p>
      <div class="field"><label for="q-text">Quote</label><textarea id="q-text" rows="5" placeholder="Type or paste the passage…"></textarea></div>
      <div class="field"><label for="q-page">Page</label><input type="number" id="q-page" inputmode="numeric" min="1" ${book.pages ? `max="${book.pages}"` : ''}></div>
      <div class="field"><label for="q-note">Your note</label><textarea id="q-note" rows="2" placeholder="Why it stuck with you (optional)"></textarea></div>
      <button class="btn btn-primary btn-block" id="q-save">${isNew ? 'Save quote' : 'Save'}</button>
      ${isNew ? '' : `
        <div class="btn-row" style="margin-top:10px">
          <button class="btn" id="q-copy">${icons.copy} Copy</button>
          ${navigator.share ? `<button class="btn" id="q-share">${icons.share} Share</button>` : ''}
        </div>
        <button class="btn btn-danger btn-block" id="q-delete" style="margin-top:10px">${icons.trash} Delete quote</button>`}`);
    const $ = (s) => sheet.querySelector(s);
    $('#q-text').value = q.text;
    $('#q-page').value = q.page ?? '';
    $('#q-note').value = q.note || '';
    if (isNew) setTimeout(() => $('#q-text').focus(), 250);

    $('#q-save').onclick = async () => {
      const text = $('#q-text').value.trim();
      if (!text) { $('#q-text').focus(); toast('The quote is empty'); return; }
      q.text = text;
      q.page = Number($('#q-page').value) || null;
      q.note = $('#q-note').value.trim();
      const list = (book.quotes || []).filter((x) => x.id !== q.id);
      list.push(q);
      book.quotes = list;
      await db.put('books', book);
      toast(isNew ? 'Quote saved' : 'Quote updated');
      close('saved');
    };
    if (isNew) return;
    $('#q-copy').onclick = async () => {
      try { await navigator.clipboard.writeText(quoteText(q, book)); toast('Copied'); } catch { toast('Couldn’t copy'); }
    };
    $('#q-share')?.addEventListener('click', () => navigator.share({ text: quoteText(q, book) }).catch(() => {}));
    $('#q-delete').onclick = async () => {
      if (!(await confirmSheet({ title: 'Delete this quote?' }))) return;
      book.quotes = (book.quotes || []).filter((x) => x.id !== q.id);
      await db.put('books', book);
      toast('Quote deleted');
      close('deleted');
    };
  });
}

const byPage = (a, b) => (a.page ?? 1e9) - (b.page ?? 1e9) || a.addedAt.localeCompare(b.addedAt);

/** The "Quotes" card on a book page. */
export function mountQuotes(root, book) {
  const card = root.querySelector('#quotes-card');
  if (!card) return;
  const draw = () => {
    const list = [...(book.quotes || [])].sort(byPage);
    card.innerHTML = `
      <div class="card-head">
        <h2 class="card-title">Quotes</h2>
        ${list.length ? `<span class="faint small">${list.length}</span>` : ''}
      </div>
      ${list.length ? `<div class="quote-list">${list.map((q) => quoteHTML(q)).join('')}</div>` : '<p class="hint">Save lines you want to remember, with the page they’re on.</p>'}
      <button class="btn btn-sm btn-ghost log-past" id="add-quote">${icons.plus} Add a quote</button>`;
  };
  card.addEventListener('click', async (e) => {
    if (e.target.closest('#add-quote')) {
      if (await openQuoteSheet(book)) draw();
      return;
    }
    const fig = e.target.closest('[data-quote]');
    if (!fig || e.target.closest('a')) return;
    const q = (book.quotes || []).find((x) => x.id === fig.dataset.quote);
    if (q && (await openQuoteSheet(book, q))) draw();
  });
  draw();
}
