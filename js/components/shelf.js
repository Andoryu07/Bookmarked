// Rows / grids of books from Open Library (trending, more by the author,
// similar books, subject pages). Owned books open their library copy,
// others open as a preview.

import { esc, formatRating } from '../utils.js';
import { icons } from '../ui.js';
import { bookHref, authorNames } from '../books.js';
import { coverInner } from './cover.js';
import { qaButtonsHTML, statusBadgeHTML, bindQuickActions, refreshTile } from './quick.js';

/** One tile (used by shelves and subject / author grids). */
export function resultTileHTML(r, own, i, { sub = null } = {}) {
  const line = sub ?? [authorNames(r).split(', ')[0], r.year].filter(Boolean).join(' · ');
  return `
    <div class="rec" data-rec="${i}" data-qa-tile>
      <button class="tile rec-open" type="button" data-id="${own ? own.id : ''}">
        <div class="cover">
          ${coverInner(r)}
          ${r.publicScore ? `<span class="rec-score">${icons.star}${formatRating(r.publicScore)}</span>` : ''}
          ${statusBadgeHTML(own)}
        </div>
        <div class="tile-title">${esc(r.title)}</div>
        <div class="tile-sub">${esc(line)}</div>
      </button>
      ${qaButtonsHTML(own)}
    </div>`;
}

/**
 * `library` maps sourceId → stored book so owned books open directly.
 * layout: 'row' scrolls sideways on phones, 'grid' always wraps.
 */
export function shelfHTML(list, library, title, { layout = 'row', subtitle = '', action = '' } = {}) {
  if (!list?.length) return '';
  return `
    <section class="recs shelf-${layout}">
      <div class="section-head"><h2 class="section-title">${esc(title)}</h2>${action}</div>
      ${subtitle ? `<p class="faint small shelf-sub">${esc(subtitle)}</p>` : ''}
      <div class="rec-row">${list.map((r, i) => resultTileHTML(r, library.get(r.sourceId), i)).join('')}</div>
    </section>`;
}

/** Taps on a shelf open the book (as a preview if it isn't saved); quick actions do the rest. */
export function bindShelf(el, list, library) {
  const row = el?.querySelector('.rec-row') || el;
  if (!row) return;
  const owns = list.map((r) => library.get(r.sourceId) || null);
  row.addEventListener('click', (e) => {
    const box = e.target.closest('[data-rec]');
    if (!box || e.target.closest('[data-qa]')) return;
    const i = Number(box.dataset.rec);
    location.hash = bookHref(list[i], owns[i]);
  });
  bindQuickActions(row, (tile) => {
    const i = Number(tile.dataset.rec);
    return list[i] ? { result: list[i], own: owns[i], i } : null;
  }, (tile, entry) => {
    owns[entry.i] = entry.own;
    library.set(entry.result.sourceId, entry.own);
    refreshTile(tile, entry.own);
  });
}
