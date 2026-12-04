// Quick actions on covers: want to read, start reading, mark as read,
// favorite — without opening the book.
//  - Mouse: buttons appear when hovering a cover.
//  - Touch: press and hold a cover for a menu (right-click works too).

import * as db from '../db.js';
import { esc } from '../utils.js';
import { icons, openSheet, toast } from '../ui.js';
import { haptic } from '../motion.js';
import { loadBook, addFromSearch, bookHref, resultRef, applyStatus, authorNames } from '../books.js';
import { coverHTML } from './cover.js';
import { openLogSheet } from './log.js';

const TIP_KEY = 'tip-longpress';
const isRead = (x) => x?.status === 'read';

/** Hover buttons placed inside a cover tile. */
export function qaButtonsHTML(own) {
  return `<div class="qa-btns">
    <button class="qa-btn ${isRead(own) ? 'on' : ''}" type="button" data-qa="read" title="${isRead(own) ? 'Log a reread' : 'Mark as read'}" aria-label="Mark as read">${isRead(own) ? icons.repeat : icons.check}</button>
    <button class="qa-btn ${own?.status === 'want' ? 'on' : ''}" type="button" data-qa="want" title="${own?.status === 'want' ? 'Remove from want to read' : 'Want to read'}" aria-label="Want to read">${icons.bookmark}</button>
  </div>`;
}

/** Small status badge shown on covers (read / reading / want to read). */
export function statusBadgeHTML(own) {
  if (!own) return '';
  if (own.status === 'read') return `<span class="rec-own seen-badge" title="Read">${icons.check}</span>`;
  if (own.status === 'reading') return `<span class="rec-own reading-badge" title="Reading">${icons.bookOpen}</span>`;
  if (own.status === 'want') return `<span class="rec-own" title="Want to read">${icons.bookmark}</span>`;
  if (own.status === 'dnf') return `<span class="rec-own dnf-badge" title="Did not finish">${icons.flag}</span>`;
  return '';
}

/** The library record for a book, or a freshly loaded (unsaved) preview. */
async function recordFor(entry) {
  if (entry.own) return entry.own;
  return loadBook(resultRef(entry.result));
}

async function setStatus(entry, status, message) {
  const item = await recordFor(entry);
  applyStatus(item, status);
  await db.put('books', item);
  entry.own = item;
  toast(message);
  haptic();
  return true;
}

/** Mark as read (or log a reread): the diary sheet asks for dates and a rating. */
async function doRead(entry) {
  const item = await recordFor(entry);
  const res = await openLogSheet(item);
  if (res === 'saved') entry.own = item;
  return res === 'saved';
}

async function doWant(entry) {
  const title = entry.result.title;
  if (entry.own?.status === 'want') return setStatus(entry, null, `Removed “${title}” from want to read`);
  if (!entry.own && entry.result.sourceId) {
    entry.own = await addFromSearch(entry.result, { status: 'want' });
    toast(`Added “${title}” to want to read`);
    haptic();
    return true;
  }
  return setStatus(entry, 'want', `Added “${title}” to want to read`);
}

async function doFavorite(entry) {
  const item = await recordFor(entry);
  item.favorite = !item.favorite;
  await db.put('books', item);
  entry.own = item;
  toast(item.favorite ? 'Added to favorites' : 'Removed from favorites');
  haptic();
  return true;
}

/** Menu shown on long-press / right-click. */
async function openMenu(entry) {
  const r = entry.result;
  const own = entry.own;
  const action = await openSheet((sheet, close) => {
    sheet.insertAdjacentHTML('beforeend', `
      <div class="qa-head">
        ${coverHTML(r, 'cover-sm')}
        <div><h2>${esc(r.title)}</h2><p class="sheet-sub">${esc([authorNames(r), r.year].filter(Boolean).join(' · '))}</p></div>
      </div>
      <div class="menu">
        ${own?.status === 'reading' ? '' : `<button class="menu-item" data-a="start">${icons.bookOpen}<span>${isRead(own) ? 'Start rereading' : 'Start reading'}</span></button>`}
        <button class="menu-item" data-a="read">${isRead(own) ? icons.repeat : icons.check}<span>${isRead(own) ? 'Log a reread…' : 'Mark as read…'}</span></button>
        <button class="menu-item" data-a="want">${icons.bookmark}<span>${own?.status === 'want' ? 'Remove from want to read' : 'Want to read'}</span></button>
        <button class="menu-item" data-a="favorite">${icons.heart}<span>${own?.favorite ? 'Remove from favorites' : 'Add to favorites'}</span></button>
        <button class="menu-item" data-a="open">${icons.book}<span>Open</span></button>
      </div>`);
    sheet.querySelectorAll('[data-a]').forEach((b) => { b.onclick = () => close(b.dataset.a); });
  });
  if (action === 'open') { location.hash = bookHref(r, entry.own); return false; }
  return run(action, entry);
}

async function run(action, entry) {
  try {
    if (action === 'read') return await doRead(entry);
    if (action === 'want') return await doWant(entry);
    if (action === 'favorite') return await doFavorite(entry);
    if (action === 'start') return await setStatus(entry, 'reading', `Started “${entry.result.title}”`);
  } catch (err) {
    toast(err.message);
  }
  return false;
}

/**
 * Wire quick actions for every `[data-qa-tile]` inside `container`.
 * getEntry(tile) → { result: {sourceId, title, authors, year, cover}, own } | null
 * onChange(tile, entry) is called after something changed (refresh badges).
 */
export function bindQuickActions(container, getEntry, onChange = () => {}) {
  if (!container) return;
  container.dataset.qaRoot = '';
  // Only handle tiles that belong to this container (shelves can be nested).
  const tileOf = (target) => {
    const tile = target.closest('[data-qa-tile]');
    return tile && tile.closest('[data-qa-root]') === container ? tile : null;
  };
  let suppressClick = false;
  let timer = null;
  let start = null;

  const fire = async (tile) => {
    const entry = getEntry(tile);
    if (!entry) return;
    haptic(15);
    tile.classList.add('qa-pressed');
    setTimeout(() => tile.classList.remove('qa-pressed'), 250);
    if (await openMenu(entry)) onChange(tile, entry);
  };

  // Buttons (mouse hover)
  container.addEventListener('click', async (e) => {
    if (suppressClick) {
      e.preventDefault();
      e.stopPropagation();
      suppressClick = false;
      return;
    }
    const btn = e.target.closest('[data-qa]');
    const tile = btn && tileOf(btn);
    if (!tile) return;
    e.preventDefault();
    e.stopPropagation();
    const entry = getEntry(tile);
    if (!entry) return;
    btn.classList.add('busy');
    const changed = await run(btn.dataset.qa, entry);
    btn.classList.remove('busy');
    if (changed) onChange(tile, entry);
  }, true);

  // Long-press (touch)
  container.addEventListener('touchstart', (e) => {
    const tile = tileOf(e.target);
    if (!tile || e.touches.length > 1) return;
    start = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      suppressClick = true;
      fire(tile);
    }, 480);
  }, { passive: true });
  const cancel = () => { clearTimeout(timer); timer = null; };
  container.addEventListener('touchmove', (e) => {
    if (!start || !timer) return;
    const t = e.touches[0];
    if (Math.abs(t.clientX - start.x) > 10 || Math.abs(t.clientY - start.y) > 10) cancel();
  }, { passive: true });
  container.addEventListener('touchend', (e) => {
    cancel();
    if (suppressClick) {
      // Stop the browser's follow-up click: it would land on the menu's backdrop.
      e.preventDefault();
      setTimeout(() => { suppressClick = false; }, 400);
    }
  }, { passive: false });
  container.addEventListener('touchcancel', cancel);

  // Right-click on desktop, long-press on Android
  container.addEventListener('contextmenu', (e) => {
    const tile = tileOf(e.target);
    if (!tile) return;
    e.preventDefault();
    if (timer || suppressClick) return; // the touch timer handles it
    fire(tile);
  });

  // One-time hint for touch screens
  if (matchMedia('(hover: none)').matches && container.querySelector('[data-qa-tile]')) {
    try {
      if (!localStorage.getItem(TIP_KEY)) {
        localStorage.setItem(TIP_KEY, '1');
        setTimeout(() => toast('Tip: press and hold a cover for quick actions'), 900);
      }
    } catch { /* ignore */ }
  }
}

/** Refresh the badge + hover buttons of a tile after an action. */
export function refreshTile(tile, own) {
  const cover = tile.querySelector('.cover');
  cover?.querySelector('.rec-own')?.remove();
  cover?.insertAdjacentHTML('beforeend', statusBadgeHTML(own));
  const btns = tile.querySelector('.qa-btns');
  if (btns) btns.outerHTML = qaButtonsHTML(own);
}
