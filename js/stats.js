// Reading statistics: turns the library, diary and progress sessions into
// dated events and aggregates them per period (month, year or all time).
//
// - Pages come from progress updates (sessions). When a book is finished,
//   pages that were never logged as progress are counted on the finish day,
//   so a book read without updates still adds its full length.
// - Finished books count once per diary entry (rereads included).
// - Books marked read without a diary entry have no date: they only count
//   in "All time".

import { average } from './utils.js';

export function collectReading({ books, reads, sessions }) {
  const byId = new Map(books.map((b) => [b.id, b]));
  const pageEvents = [];
  const finishes = [];
  const logged = new Set();

  const sessionsOf = new Map();
  for (const s of sessions) {
    const book = byId.get(s.bookId);
    if (!book) continue;
    if (!sessionsOf.has(s.bookId)) sessionsOf.set(s.bookId, []);
    sessionsOf.get(s.bookId).push(s);
    if (s.pages > 0 || s.minutes) pageEvents.push({ kind: 'pages', date: s.date, pages: Math.max(0, s.pages || 0), minutes: s.minutes || 0, book });
  }

  for (const r of reads) {
    const book = byId.get(r.bookId);
    if (!book) continue;
    // Pages of this read that weren't logged as progress.
    const target = r.dnf ? r.page || 0 : book.pages || 0;
    if (target) {
      const covered = (sessionsOf.get(r.bookId) || [])
        .filter((s) => s.date <= r.date && (!r.started || s.date >= r.started))
        .reduce((n, s) => n + Math.max(0, s.pages || 0), 0);
      const rest = Math.max(0, target - covered);
      if (rest) pageEvents.push({ kind: 'pages', date: r.date, pages: rest, minutes: 0, book, implied: true });
    }
    if (r.dnf) continue;
    logged.add(r.bookId);
    finishes.push({ kind: 'finish', date: r.date, book, rating: r.rating ?? book.rating, read: r, pages: book.pages || 0 });
  }
  // Marked as read without a diary entry: counts, but without a date.
  for (const b of books) {
    if (b.status === 'read' && !logged.has(b.id)) {
      finishes.push({ kind: 'finish', date: null, book: b, rating: b.rating, read: null, pages: b.pages || 0 });
      if (b.pages) pageEvents.push({ kind: 'pages', date: null, pages: b.pages, minutes: 0, book: b, implied: true });
    }
  }
  return { pageEvents, finishes };
}

/** period: { mode: 'month', key: 'YYYY-MM' } | { mode: 'year', key: 'YYYY' } | { mode: 'all' } */
export function inPeriod(ev, period) {
  if (period.mode === 'all') return true;
  return Boolean(ev.date && ev.date.startsWith(period.key));
}

export function summarize(pageEvents, finishes) {
  const pages = pageEvents.reduce((n, e) => n + e.pages, 0);
  const minutes = pageEvents.reduce((n, e) => n + (e.minutes || 0), 0);
  const finished = finishes.filter((f) => f.book);
  return {
    pages,
    minutes,
    books: finished.length,
    rereads: finished.filter((f) => f.read?.reread).length,
    authors: new Set(finished.flatMap((f) => (f.book.authors || []).map((a) => a.key || a.name))).size,
    activeDays: new Set(pageEvents.filter((e) => e.date && !e.implied).map((e) => e.date)).size,
    avgRating: average(finished.map((f) => f.rating ?? null)),
    avgLength: finished.filter((f) => f.pages).length
      ? Math.round(finished.reduce((n, f) => n + (f.pages || 0), 0) / finished.filter((f) => f.pages).length)
      : null,
  };
}

const pad = (n) => String(n).padStart(2, '0');

/** Chart buckets for a period with pages read and books finished. */
export function buckets(pageEvents, finishes, period, today = new Date()) {
  let list;
  if (period.mode === 'month') {
    const [y, m] = period.key.split('-').map(Number);
    const days = new Date(y, m, 0).getDate();
    list = Array.from({ length: days }, (_, i) => ({
      key: `${period.key}-${pad(i + 1)}`,
      label: new Date(y, m - 1, i + 1).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }),
      short: String(i + 1),
    }));
  } else if (period.mode === 'year') {
    list = Array.from({ length: 12 }, (_, i) => {
      const d = new Date(Number(period.key), i, 1);
      return {
        key: `${period.key}-${pad(i + 1)}`,
        label: d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }),
        short: d.toLocaleDateString(undefined, { month: 'narrow' }),
      };
    });
  } else {
    const years = [...pageEvents, ...finishes].filter((e) => e.date).map((e) => Number(e.date.slice(0, 4)));
    const last = today.getFullYear();
    const first = years.length ? Math.min(...years, last) : last;
    list = Array.from({ length: last - first + 1 }, (_, i) => ({
      key: String(first + i), label: String(first + i), short: String(first + i),
    }));
  }
  const index = new Map(list.map((b) => [b.key, b]));
  list.forEach((b) => { b.logged = 0; b.finish = 0; b.books = 0; });
  const keyOf = (date) => (period.mode === 'month' ? date : period.mode === 'year' ? date.slice(0, 7) : date.slice(0, 4));
  for (const e of pageEvents) {
    if (!e.date || !e.pages) continue;
    const b = index.get(keyOf(e.date));
    if (b) b[e.implied ? 'finish' : 'logged'] += e.pages;
  }
  for (const f of finishes) {
    if (!f.date) continue;
    const b = index.get(keyOf(f.date));
    if (b) b.books++;
  }
  return list;
}

/** Pages per genre, highest first. */
export function topGenres(finishes, limit = 6) {
  const totals = new Map();
  for (const f of finishes) for (const g of f.book.genres || []) totals.set(g, (totals.get(g) || 0) + 1);
  return [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([genre, books]) => ({ genre, books }));
}

/** Most read authors among finished books. */
export function topAuthors(finishes, limit = 5) {
  const map = new Map();
  for (const f of finishes) {
    for (const a of f.book.authors || []) {
      const k = a.key || a.name;
      const cur = map.get(k) || { name: a.name, key: a.key, books: 0, pages: 0, covers: [] };
      cur.books++;
      cur.pages += f.pages || 0;
      if (cur.covers.length < 3 && !cur.covers.includes(f.book)) cur.covers.push(f.book);
      map.set(k, cur);
    }
  }
  return [...map.values()].sort((a, b) => b.books - a.books || b.pages - a.pages).slice(0, limit);
}

/** Highest-rated books finished (each book once). */
export function topBooks(finishes, limit = 5) {
  const map = new Map();
  for (const f of finishes) {
    if (f.rating === null || f.rating === undefined) continue;
    const cur = map.get(f.book.id);
    if (!cur || f.rating > cur.rating) map.set(f.book.id, { book: f.book, rating: f.rating });
  }
  return [...map.values()].sort((a, b) => b.rating - a.rating).slice(0, limit);
}

/** Count of ratings per whole star (1–10). */
export function ratingDistribution(finishes) {
  const counts = Array(10).fill(0);
  const seen = new Set();
  for (const f of finishes) {
    if (f.rating === null || f.rating === undefined) continue;
    const k = `${f.book.id}:${f.read?.id || ''}`;
    if (seen.has(k)) continue;
    seen.add(k);
    counts[Math.min(9, Math.max(0, Math.floor(f.rating) - 1))]++;
  }
  return counts;
}

/** Longest run of consecutive days with any reading logged (pages or a finish). */
export function longestStreak(dates) {
  const days = [...new Set(dates.filter(Boolean))].sort();
  let best = 0;
  let run = 0;
  let prev = null;
  const reachedOn = []; // reachedOn[i] = date the streak first reached i+1 days
  for (const d of days) {
    const t = Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
    run = prev !== null && t - prev === 864e5 ? run + 1 : 1;
    prev = t;
    if (run > best) { for (let k = best + 1; k <= run; k++) reachedOn.push(d); best = run; }
  }
  return { best, reachedOn };
}

/** Current streak ending today or yesterday. */
export function currentStreak(dates, today) {
  const set = new Set(dates.filter(Boolean));
  const d = new Date(`${today}T12:00:00`);
  if (!set.has(today)) d.setDate(d.getDate() - 1);
  let n = 0;
  const iso = (x) => `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
  while (set.has(iso(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

export const formatPages = (n) => `${Math.round(n).toLocaleString()} ${Math.round(n) === 1 ? 'page' : 'pages'}`;
