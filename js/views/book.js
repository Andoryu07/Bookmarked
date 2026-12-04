import { setTopbar, icons, emptyState, toast, openSheet } from '../ui.js';
import { esc } from '../utils.js';
import * as db from '../db.js';
import { createRatingInput } from '../components/rating.js';
import { loadBook, applyStatus, STATUSES } from '../books.js';
import { haptic, pop } from '../motion.js';
import { progressCardHTML, mountProgressCard, finishBook, abandonBook } from '../components/progress.js';
import { mountReadsSection } from '../components/log.js';
import { mountQuotes } from '../components/quotes.js';
import { mountRelated } from '../components/related.js';
import { editionCardHTML, bindEditionCard } from '../components/editions.js';
import {
  heroHTML, overviewHTML, clampOverview, shelfButtonsHTML, syncShelfButtons, bindFavorite,
  copyCardHTML, bindCopyCard, reviewCardHTML, bindReview, openMoreMenu, updateHeroRing,
  updatePublic, backgroundRefresh, factsHTML, previewGate, previewNoteHTML, watchPreviewSave,
} from '../components/detail.js';

export async function render(root, id) {
  if (await previewGate(root, id, () => render(root, id))) return undefined;
  const book = await loadBook(id).catch(() => null);
  if (!book) {
    setTopbar({ title: 'Not found', back: true });
    root.innerHTML = emptyState({ title: 'Book not found', text: 'It may have been deleted.' });
    return undefined;
  }

  setTopbar({ title: book.title, back: true, overlay: true, actions: `<button class="icon-btn" id="more" aria-label="More" ${book.preview ? 'hidden' : ''}>${icons.more}</button>` });

  root.innerHTML = `
    ${heroHTML(book)}
    <div class="detail-grid">
      <aside class="detail-side">
        ${shelfButtonsHTML(book)}
        ${book.status === 'reading' ? progressCardHTML() : ''}
        ${previewNoteHTML(book)}
        ${book.firstSentence ? `<blockquote class="first-line">${esc(book.firstSentence)}</blockquote>` : ''}
        ${overviewHTML(book)}
        ${editionCardHTML(book)}
        ${factsHTML(book)}
        ${subjectsHTML(book)}
      </aside>
      <div class="detail-main">
        <section class="card">
          <h2 class="card-title">Your rating</h2>
          <div id="rating"></div>
          <div id="compare"></div>
        </section>
        ${reviewCardHTML(book)}
        <div id="reads-anchor"></div>
        ${book.preview ? '' : '<section class="card" id="quotes-card"></section>'}
        ${copyCardHTML(book)}
      </div>
    </div>
    <div id="related"></div>`;

  clampOverview(root);
  bindFavorite(root, book);
  bindCopyCard(root, book);
  bindEditionCard(root, book, () => render(root, id));
  const flushReview = bindReview(root, book);

  const rerender = () => render(root, id);
  const ratingInput = createRatingInput({
    value: book.rating,
    label: 'Your rating',
    onChange: async (value) => {
      book.rating = value;
      // Rating something you haven't shelved counts as having read it.
      if (value !== null && (!book.status || book.status === 'want')) {
        applyStatus(book, 'read');
        toast('Rated and marked as read');
      }
      await db.put('books', book);
      syncShelfButtons(root, book);
      updateHeroRing(root, value);
      updatePublic(root, book);
    },
  });
  root.querySelector('#rating').appendChild(ratingInput);

  root.querySelector('.action-row').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-shelf]');
    if (!btn) return;
    const changed = await onShelf(book, btn.dataset.shelf);
    if (!changed) return;
    syncShelfButtons(root, book);
    if (book.status) pop(btn.querySelector('svg'));
    haptic();
    if (changed === 'rerender') rerender();
  });

  document.getElementById('more').onclick = async () => {
    if ((await openMoreMenu(book)) === 'saved') rerender();
  };

  mountProgressCard(root, book, rerender);
  mountReadsSection(root, book, rerender);
  mountQuotes(root, book);
  mountRelated(root, book);
  updatePublic(root, book);
  backgroundRefresh(root, book, rerender);

  const stopWatching = watchPreviewSave(root, book);
  return () => { flushReview(); stopWatching(); };
}

function subjectsHTML(book) {
  if (!book.subjects?.length) return '';
  return `
    <section class="subjects">
      <h2 class="label">Subjects</h2>
      <div class="chip-wrap">${book.subjects.map((s) => `<a class="chip" href="#/subject/${encodeURIComponent(s)}">${esc(s)}</a>`).join('')}</div>
    </section>`;
}

async function save(book, status, message) {
  applyStatus(book, status);
  await db.put('books', book);
  if (message) toast(message);
  return 'rerender';
}

/** A shelf button was tapped. Resolves truthy when something changed. */
async function onShelf(book, shelf) {
  const s = book.status;
  if (shelf === 'want') {
    return save(book, s === 'want' ? null : 'want', s === 'want' ? 'Removed from want to read' : 'Added to want to read');
  }
  if (shelf === 'reading' && s !== 'reading') {
    return save(book, 'reading', s === 'read' ? 'Started rereading' : 'Started reading');
  }
  if (shelf === 'read' && s !== 'read' && s !== 'dnf') {
    return (await finishBook(book)) ? 'rerender' : false;
  }
  // Tapping the active shelf offers the ways out of it.
  const options = shelfOptions(book);
  const choice = await openSheet((sheet, close) => {
    sheet.insertAdjacentHTML('beforeend', `
      <h2>${esc(STATUSES[s].label)}</h2>
      <p class="sheet-sub">${esc(book.title)}</p>
      <div class="menu">${options.map((o, i) => `<button class="menu-item ${o.danger ? 'danger' : ''}" data-i="${i}">${icons[o.icon]}<span>${esc(o.label)}</span></button>`).join('')}</div>`);
    sheet.querySelectorAll('[data-i]').forEach((b) => { b.onclick = () => close(options[Number(b.dataset.i)]); });
  });
  if (!choice) return false;
  if (choice.status === 'read') return (await finishBook(book)) ? 'rerender' : false;
  if (choice.status === 'dnf') return (await abandonBook(book)) ? 'rerender' : false;
  return save(book, choice.status, choice.toast);
}

function shelfOptions(book) {
  const remove = { label: 'Remove from shelves', icon: 'x', status: null, toast: 'Removed from shelves', danger: true };
  if (book.status === 'reading') {
    return [
      { label: 'I finished it', icon: 'check', status: 'read', toast: 'Marked as read' },
      { label: 'Stop reading (did not finish)', icon: 'flag', status: 'dnf', toast: 'Moved to did not finish' },
      { label: 'Move back to want to read', icon: 'bookmark', status: 'want', toast: 'Moved to want to read' },
      remove,
    ];
  }
  if (book.status === 'dnf') {
    return [
      { label: 'Pick it up again', icon: 'bookOpen', status: 'reading', toast: 'Started reading again' },
      { label: 'Mark as read after all', icon: 'check', status: 'read', toast: 'Marked as read' },
      remove,
    ];
  }
  return [
    { label: 'Read it again', icon: 'repeat', status: 'reading', toast: 'Started rereading' },
    { label: 'Mark as not read', icon: 'x', status: null, toast: 'Marked as not read', danger: true },
  ];
}
