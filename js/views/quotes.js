import { setTopbar, icons, emptyState } from '../ui.js';
import * as db from '../db.js';
import { quoteHTML, openQuoteSheet } from '../components/quotes.js';
import { debounce, matches } from '../utils.js';

export async function render(root) {
  setTopbar({ title: 'Quotes', back: true });
  const books = (await db.getAll('books')).filter((b) => b.quotes?.length);
  const all = books.flatMap((book) => book.quotes.map((q) => ({ q, book })))
    .sort((a, b) => b.q.addedAt.localeCompare(a.q.addedAt));

  if (!all.length) {
    root.innerHTML = emptyState({
      icon: icons.quote,
      title: 'No quotes yet',
      text: 'Open a book and use Add a quote to keep passages you love. They all collect here.',
      action: '<a class="btn btn-primary" href="#/library">Go to library</a>',
    });
    return;
  }

  root.innerHTML = `
    <div class="narrow">
      <div class="toolbar">
        <div class="search-box">${icons.search}<input id="qs-q" type="search" placeholder="Search ${all.length} quotes…" autocomplete="off"></div>
      </div>
      <div class="quote-list" id="qs-list"></div>
    </div>`;
  const list = root.querySelector('#qs-list');
  const input = root.querySelector('#qs-q');

  const draw = () => {
    const term = input.value.trim();
    const shown = term
      ? all.filter(({ q, book }) => matches(`${q.text} ${q.note} ${book.title} ${(book.authors || []).map((a) => a.name).join(' ')}`, term))
      : all;
    list.innerHTML = shown.length
      ? shown.map(({ q, book }) => quoteHTML(q, { book })).join('')
      : '<p class="hint">No quotes match.</p>';
  };
  input.addEventListener('input', debounce(draw, 150));
  list.addEventListener('click', async (e) => {
    const fig = e.target.closest('[data-quote]');
    if (!fig || e.target.closest('a')) return;
    const hit = all.find(({ q }) => q.id === fig.dataset.quote);
    if (hit && (await openQuoteSheet(hit.book, hit.q))) render(root);
  });
  draw();
}
