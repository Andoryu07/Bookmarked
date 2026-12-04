// Library filtering & sorting: advanced filters (genre, decade, ratings,
// length, format, extras), many sort orders with a direction toggle, and
// the "Filters" sheet.

import { esc, pluralize, compareText } from '../utils.js';
import { openSheet } from '../ui.js';
import { FORMATS, progressOf } from '../books.js';

/** Per-book facts the filters and sorts need (times read, last finished…). */
export function buildContext(reads = []) {
  const count = new Map();
  const last = new Map();
  for (const e of reads) {
    if (e.dnf) continue;
    count.set(e.bookId, (count.get(e.bookId) || 0) + 1);
    if ((last.get(e.bookId) || '') < e.date) last.set(e.bookId, e.date);
  }
  return {
    times: (x) => count.get(x.id) || 0,
    lastRead: (x) => last.get(x.id) || null,
  };
}

const firstAuthor = (x) => {
  const name = (x.authors || [])[0]?.name || '';
  // Sort "Ursula K. Le Guin" under L, "Tolkien, J. R. R." stays as written.
  if (!name || name.includes(',')) return name.toLowerCase();
  const parts = name.split(' ');
  const i = parts.findIndex((p, k) => k > 0 && /^(le|la|de|van|von|du|di)$/i.test(p));
  return (i > 0 ? parts.slice(i).join(' ') : parts.at(-1)).toLowerCase();
};

/** key(x, ctx) → comparable value; null values always sort last. dir is the default direction. */
export const SORTS = {
  updated: { label: 'Recently updated', dir: 'desc', key: (x) => x.updatedAt || null },
  added: { label: 'Date added', dir: 'desc', key: (x) => x.addedAt || null },
  finished: { label: 'Date finished', dir: 'desc', key: (x, c) => c.lastRead(x) },
  rating: { label: 'Your rating', dir: 'desc', key: (x) => x.rating },
  public: { label: 'Public rating', dir: 'desc', key: (x) => x.publicRating?.value ?? null },
  diff: { label: 'You vs. public', dir: 'desc', key: (x) => (x.rating !== null && x.publicRating ? Math.round((x.rating - x.publicRating.value) * 10) / 10 : null) },
  title: { label: 'Title', dir: 'asc', key: (x) => x.title.toLowerCase().replace(/^(the|a|an) /, '') },
  author: { label: 'Author', dir: 'asc', key: (x) => firstAuthor(x) || null },
  year: { label: 'Year published', dir: 'desc', key: (x) => x.year ?? null },
  pages: { label: 'Length', dir: 'desc', key: (x) => x.pages || null },
  times: { label: 'Times read', dir: 'desc', key: (x, c) => c.times(x) || null },
  progress: { label: 'Progress', dir: 'desc', key: (x) => (x.status === 'reading' ? progressOf(x).pct ?? 0 : null) },
};

export function sortItems(list, sortKey, dir, ctx) {
  const s = SORTS[sortKey] || SORTS.updated;
  const d = (dir || s.dir) === 'asc' ? 1 : -1;
  const keyed = list.map((x) => ({ x, k: s.key(x, ctx) }));
  keyed.sort((a, b) => {
    if (a.k === null && b.k === null) return compareText(a.x.title, b.x.title);
    if (a.k === null) return 1;
    if (b.k === null) return -1;
    const c = typeof a.k === 'string' && typeof b.k === 'string' ? compareText(a.k, b.k) : (a.k < b.k ? -1 : a.k > b.k ? 1 : 0);
    return c * d || compareText(a.x.title, b.x.title);
  });
  return keyed.map((k) => k.x);
}

// ---------- Advanced filters ----------

const RATING = {
  9: { label: '9+', fn: (r) => r >= 9 },
  8: { label: '8+', fn: (r) => r >= 8 },
  7: { label: '7+', fn: (r) => r >= 7 },
  6: { label: '6+', fn: (r) => r >= 6 },
  low: { label: 'Below 6', fn: (r) => r < 6 },
};
const LENGTH = {
  short: { label: 'Under 200 pages', fn: (p) => p < 200 },
  mid: { label: '200–399', fn: (p) => p >= 200 && p < 400 },
  long: { label: '400–599', fn: (p) => p >= 400 && p < 600 },
  epic: { label: '600+', fn: (p) => p >= 600 },
};
const EXTRAS = {
  review: { label: 'Has a review', fn: (x) => Boolean((x.review || '').trim()) },
  quotes: { label: 'Has quotes', fn: (x) => Boolean(x.quotes?.length) },
  owned: { label: 'Owned', fn: (x) => Boolean(x.owned) },
  reread: { label: 'Read more than once', fn: (x, c) => c.times(x) > 1 },
  series: { label: 'Part of a series', fn: (x) => Boolean(x.series) },
  goodreads: { label: 'From Goodreads', fn: (x) => x.importedFrom === 'goodreads' },
};

export const emptyAdvanced = () => ({ genres: [], tags: [], decades: [], formats: [], rating: null, publicRating: null, length: null, extras: [] });

export function activeCount(adv) {
  return adv.genres.length + (adv.tags || []).length + adv.decades.length + adv.formats.length + adv.extras.length
    + ['rating', 'publicRating', 'length'].filter((k) => adv[k]).length;
}

export function applyAdvanced(list, adv, ctx) {
  return list.filter((x) => {
    if (adv.genres.length && !(x.genres || []).some((g) => adv.genres.includes(g))) return false;
    if (adv.tags?.length && !adv.tags.every((t) => (x.tags || []).includes(t))) return false;
    if (adv.decades.length && !(x.year && adv.decades.includes(Math.floor(x.year / 10) * 10))) return false;
    if (adv.formats.length && !adv.formats.includes(x.format || 'print')) return false;
    if (adv.rating === 'none' && x.rating !== null) return false;
    if (adv.rating && adv.rating !== 'none' && !(x.rating !== null && RATING[adv.rating].fn(x.rating))) return false;
    if (adv.publicRating && !(x.publicRating && RATING[adv.publicRating].fn(x.publicRating.value))) return false;
    if (adv.length && !(x.pages && LENGTH[adv.length].fn(x.pages))) return false;
    if (adv.extras.some((k) => !EXTRAS[k]?.fn(x, ctx))) return false;
    return true;
  });
}

const decadeLabel = (d) => `${d}s`;

/** Removable chips for the active filters: [{ group, value, label }] */
export function activeChips(adv) {
  const out = [];
  adv.genres.forEach((g) => out.push({ group: 'genres', value: g, label: g }));
  (adv.tags || []).forEach((t) => out.push({ group: 'tags', value: t, label: `#${t}` }));
  adv.decades.forEach((d) => out.push({ group: 'decades', value: d, label: decadeLabel(d) }));
  adv.formats.forEach((f) => out.push({ group: 'formats', value: f, label: FORMATS[f]?.label || f }));
  if (adv.rating) out.push({ group: 'rating', label: adv.rating === 'none' ? 'Not rated by you' : `You: ${RATING[adv.rating].label}` });
  if (adv.publicRating) out.push({ group: 'publicRating', label: `Public: ${RATING[adv.publicRating].label}` });
  if (adv.length) out.push({ group: 'length', label: LENGTH[adv.length].label });
  adv.extras.forEach((k) => EXTRAS[k] && out.push({ group: 'extras', value: k, label: EXTRAS[k].label }));
  return out;
}

export function removeChip(adv, chip) {
  if (Array.isArray(adv[chip.group])) adv[chip.group] = adv[chip.group].filter((v) => v !== chip.value);
  else adv[chip.group] = null;
}

/**
 * Filters sheet. `items` are the books on the current shelf (for genre /
 * decade options and the live count). Resolves the new filters, or undefined.
 */
export function openFilterSheet({ adv, items, ctx }) {
  const draft = JSON.parse(JSON.stringify(adv));
  const genres = [...new Set(items.flatMap((x) => x.genres || []))].sort();
  const tags = [...new Set(items.flatMap((x) => x.tags || []))].sort();
  const decades = [...new Set(items.filter((x) => x.year).map((x) => Math.floor(x.year / 10) * 10))].sort((a, b) => b - a);

  return openSheet((sheet, close) => {
    const multi = (group, options) => options.map(([v, label]) => `<button class="chip ${draft[group].includes(v) ? 'active' : ''}" data-multi="${group}" data-v="${esc(String(v))}">${esc(label)}</button>`).join('');
    const single = (group, map, extra = []) => [...Object.entries(map).map(([k, o]) => [k, o.label]), ...extra]
      .map(([k, label]) => `<button class="chip ${draft[group] === k ? 'active' : ''}" data-single="${group}" data-v="${k}">${esc(label)}</button>`).join('');

    const paint = () => {
      const count = applyAdvanced(items, draft, ctx).length;
      sheet.innerHTML = `
        <div class="sheet-handle"></div>
        <div class="filter-head"><h2>Filters</h2><button class="btn btn-sm btn-ghost" data-reset>Reset</button></div>
        ${genres.length ? `<div class="filter-group"><span class="label">Genre</span><div class="chip-wrap">${multi('genres', genres.map((g) => [g, g]))}</div></div>` : ''}
        ${tags.length ? `<div class="filter-group"><span class="label">Tags</span><div class="chip-wrap">${multi('tags', tags.map((t) => [t, `#${t}`]))}</div></div>` : ''}
        ${decades.length ? `<div class="filter-group"><span class="label">Published</span><div class="chip-wrap">${multi('decades', decades.map((d) => [d, decadeLabel(d)]))}</div></div>` : ''}
        <div class="filter-group"><span class="label">Your rating</span><div class="chip-wrap">${single('rating', RATING, [['none', 'Not rated']])}</div></div>
        <div class="filter-group"><span class="label">Public rating</span><div class="chip-wrap">${single('publicRating', { 8: RATING[8], 7: RATING[7], 6: RATING[6] })}</div></div>
        <div class="filter-group"><span class="label">Length</span><div class="chip-wrap">${single('length', LENGTH)}</div></div>
        <div class="filter-group"><span class="label">Format</span><div class="chip-wrap">${multi('formats', Object.entries(FORMATS).map(([k, f]) => [k, f.label]))}</div></div>
        <div class="filter-group"><span class="label">More</span><div class="chip-wrap">${multi('extras', Object.entries(EXTRAS).map(([k, o]) => [k, o.label]))}</div></div>
        <button class="btn btn-primary btn-block filter-apply" data-apply>${count ? `Show ${pluralize(count, 'book')}` : 'No books match'}</button>`;
    };

    sheet.addEventListener('click', (e) => {
      const m = e.target.closest('[data-multi]');
      const s = e.target.closest('[data-single]');
      if (m) {
        const g = m.dataset.multi;
        const v = g === 'decades' ? Number(m.dataset.v) : m.dataset.v;
        draft[g] = draft[g].includes(v) ? draft[g].filter((x) => x !== v) : [...draft[g], v];
      } else if (s) {
        const g = s.dataset.single;
        draft[g] = draft[g] === s.dataset.v ? null : s.dataset.v;
      } else if (e.target.closest('[data-reset]')) {
        Object.assign(draft, emptyAdvanced());
      } else if (e.target.closest('[data-apply]')) {
        close(draft);
        return;
      } else {
        return;
      }
      const top = sheet.scrollTop;
      paint();
      sheet.scrollTop = top;
    });
    paint();
  });
}

export const sortIcon = (dir) => (dir === 'asc'
  ? '<svg viewBox="0 0 24 24"><path d="M12 19V5M5 12l7-7 7 7"/></svg>'
  : '<svg viewBox="0 0 24 24"><path d="M12 5v14M19 12l-7 7-7-7"/></svg>');
