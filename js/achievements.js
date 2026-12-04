// Achievements: tiered badges computed from the library, diary and progress
// updates. Everything is derived from your data (nothing extra is stored
// except which badges you've already been told about, and unlock dates we
// can't derive).

import * as db from './db.js';
import { collectReading, longestStreak } from './stats.js';
import { GENRES } from './genres.js';
import { allGoals } from './goal.js';

export const TIERS = [
  { key: 'bronze', label: 'Bronze', color: '#d08a4f', deep: '#8a4f24' },
  { key: 'silver', label: 'Silver', color: '#c9d2dc', deep: '#7d8794' },
  { key: 'gold', label: 'Gold', color: '#f5c518', deep: '#b07d00' },
  { key: 'platinum', label: 'Platinum', color: '#6fe3d3', deep: '#1f8f84' },
  { key: 'diamond', label: 'Diamond', color: '#b494ff', deep: '#6a3fd6' },
];

/**
 * Categories. `metric(d)` → { value, dates? } where dates[i] is the date the
 * (i+1)-th unit was reached (sorted), used for unlock dates.
 * `tiers`: [threshold, name] from lowest to highest.
 */
export const CATEGORIES = [
  // ---- Reading
  { id: 'books', group: 'Reading', label: 'Books read', icon: 'book', unit: 'book',
    tiers: [[5, 'Bookworm'], [25, 'Page Turner'], [50, 'Bibliophile'], [100, 'Hundred Club'], [250, 'Living Library']],
    metric: (d) => d.books },
  { id: 'pages', group: 'Reading', label: 'Pages read', icon: 'layers', unit: 'page',
    tiers: [[1000, 'Warming Up'], [5000, 'Well Read'], [10000, 'Ten Thousand Pages'], [25000, 'Marathon Reader'], [50000, 'Page Devourer']],
    metric: (d) => d.pages },
  { id: 'doorstoppers', group: 'Reading', label: 'Doorstoppers', icon: 'brick', unit: 'book',
    tiers: [[1, 'Heavy Lifter'], [5, 'Doorstopper'], [10, 'Tome Raider'], [25, 'Epic Endurance'], [50, 'Unabridged']],
    metric: (d) => d.doorstoppers, hint: 'Books of 500 pages or more' },
  { id: 'bigday', group: 'Reading', label: 'Pages in one day', icon: 'bolt', unit: 'page',
    tiers: [[50, 'Cozy Evening'], [100, 'Couldn’t Put It Down'], [200, 'Readathon'], [300, 'Up All Night'], [500, 'One Sitting']],
    metric: (d) => d.bigday, hint: 'From progress updates' },
  // ---- Rating & reviewing
  { id: 'ratings', group: 'Rating & reviewing', label: 'Books rated', icon: 'star', unit: 'rating',
    tiers: [[5, 'Opinionated'], [25, 'Critic'], [100, 'Tastemaker'], [250, 'Arbiter'], [500, 'Oracle']],
    metric: (d) => d.ratings },
  { id: 'reviews', group: 'Rating & reviewing', label: 'Reviews & notes', icon: 'pen', unit: 'review',
    tiers: [[1, 'Marginalia'], [10, 'Columnist'], [25, 'Essayist'], [50, 'Book Reviewer'], [100, 'Laureate']],
    metric: (d) => d.reviews },
  { id: 'tens', group: 'Rating & reviewing', label: 'Perfect 10s', icon: 'ten', unit: 'perfect 10',
    tiers: [[1, 'Masterpiece'], [5, 'Hall of Fame'], [10, 'Pantheon'], [25, 'Generous Soul'], [50, 'Easily Moved']],
    metric: (d) => d.tens },
  { id: 'contrarian', group: 'Rating & reviewing', label: 'Against the crowd', icon: 'scale', unit: 'book',
    tiers: [[1, 'Contrarian'], [5, 'Hot Take'], [15, 'Black Sheep'], [30, 'Lone Wolf'], [60, 'Heretic']],
    metric: (d) => d.contrarian, hint: 'Rated 2+ points away from Open Library readers' },
  { id: 'quotes', group: 'Rating & reviewing', label: 'Quotes saved', icon: 'quote', unit: 'quote',
    tiers: [[1, 'Underliner'], [10, 'Commonplace Book'], [25, 'Collector of Lines'], [50, 'Anthologist'], [100, 'Quotable']],
    metric: (d) => d.quotes },
  // ---- Habits
  { id: 'updates', group: 'Habits', label: 'Progress updates', icon: 'bookmark', unit: 'update',
    tiers: [[1, 'Bookmarked'], [25, 'Regular'], [100, 'Habit Formed'], [365, 'Daily Reader'], [1000, 'Archivist']],
    metric: (d) => d.updates },
  { id: 'streak', group: 'Habits', label: 'Longest streak', icon: 'flame', unit: 'day',
    tiers: [[3, 'Warming Up'], [7, 'On a Roll'], [14, 'Unstoppable'], [30, 'Monthly Ritual'], [100, 'Iron Reader']],
    metric: (d) => d.streak, hint: 'Days in a row with reading logged' },
  { id: 'rereads', group: 'Habits', label: 'Rereads', icon: 'repeat', unit: 'reread',
    tiers: [[1, 'Déjà Lu'], [5, 'Comfort Read'], [10, 'Encore'], [25, 'Ritualist'], [50, 'Well Thumbed']],
    metric: (d) => d.rereads },
  { id: 'night', group: 'Habits', label: 'Late-night reading', icon: 'moon', unit: 'update',
    tiers: [[1, 'Night Owl'], [5, 'Midnight Oil'], [15, 'Insomniac'], [30, 'Lamplighter'], [60, 'Nocturne']],
    metric: (d) => d.night, hint: 'Progress updates between midnight and 5 am' },
  // ---- Collection
  { id: 'genres', group: 'Collection', label: 'Genres explored', icon: 'compass', unit: 'genre',
    tiers: [[3, 'Curious'], [6, 'Explorer'], [10, 'Wanderer'], [15, 'Omnivore'], [25, 'Every Shelf']],
    metric: (d) => d.genres },
  { id: 'decades', group: 'Collection', label: 'Decades covered', icon: 'hourglass', unit: 'decade',
    tiers: [[2, 'Time Tourist'], [4, 'Throwback'], [6, 'Time Traveller'], [8, 'Historian'], [10, 'Centurion']],
    metric: (d) => d.decades, hint: 'Decades the books you read were first published in' },
  { id: 'author', group: 'Collection', label: 'Favourite author', icon: 'person', unit: 'book',
    tiers: [[3, 'Fan'], [5, 'Big Fan'], [10, 'Superfan'], [15, 'Devotee'], [25, 'Completist']],
    metric: (d) => d.author, hint: 'Most books read by the same author' },
  { id: 'favorites', group: 'Collection', label: 'Favorites', icon: 'heart', unit: 'favorite',
    tiers: [[1, 'Smitten'], [10, 'Collector'], [25, 'Curator'], [50, 'Shrine Keeper'], [100, 'Heart of Gold']],
    metric: (d) => d.favorites },
];

/** One-off badges (no tiers). */
export const SPECIALS = [
  { id: 'first', label: 'First book', name: 'First Chapter', icon: 'sparkle', desc: 'Finish your first book', test: (d) => d.books.value > 0 },
  { id: 'goal', label: 'Goal', name: 'Mission Accomplished', icon: 'target', desc: 'Reach a yearly reading goal', test: (d) => d.goalReached },
  { id: 'dnf', label: 'Honest reader', name: 'Life’s Too Short', icon: 'flag', desc: 'Put down a book you weren’t enjoying', test: (d) => d.dnf },
  { id: 'sameday', label: 'Speedrun', name: 'Same-Day Finish', icon: 'clock', desc: 'Start and finish a book on the same day', test: (d) => d.sameDay },
  { id: 'classic', label: 'Old soul', name: 'From Another Century', icon: 'scroll', desc: 'Read a book first published before 1900', test: (d) => d.classic },
  { id: 'goodreads', label: 'Moved in', name: 'New Home', icon: 'import', desc: 'Import your shelves from Goodreads', test: (d) => d.goodreads },
  { id: 'backup', label: 'Safe keeping', name: 'Belt and Braces', icon: 'shield', desc: 'Save a backup file', test: () => { try { return Boolean(localStorage.getItem('lastBackup')); } catch { return false; } } },
];

export const totalBadges = () => CATEGORIES.reduce((n, c) => n + c.tiers.length, 0) + SPECIALS.length;

/** Gather every metric from the database. */
export async function measure() {
  const [books, reads, sessions] = await Promise.all([db.getAll('books'), db.getAll('reads'), db.getAll('sessions')]);
  const { pageEvents, finishes } = collectReading({ books, reads, sessions });
  const byId = new Map(books.map((b) => [b.id, b]));
  const sortDates = (arr) => arr.filter(Boolean).sort();
  const readBooks = [...new Set(finishes.map((f) => f.book))];

  // Books: the first time each book was finished
  const firstFinish = new Map();
  for (const f of finishes) {
    if (!f.date) continue;
    const cur = firstFinish.get(f.book.id);
    if (!cur || f.date < cur) firstFinish.set(f.book.id, f.date);
  }
  const bookDates = sortDates([...firstFinish.values()]);

  // Pages (cumulative, by date)
  const totalPages = pageEvents.reduce((n, e) => n + e.pages, 0);
  const pageDates = [];
  const MILESTONES = CATEGORIES.find((c) => c.id === 'pages').tiers.map(([t]) => t);
  let acc = 0;
  for (const e of pageEvents.filter((x) => x.date).sort((a, b) => a.date.localeCompare(b.date))) {
    const before = acc;
    acc += e.pages;
    // Only the milestone positions matter; fill sparse indexes for those.
    for (const m of MILESTONES) if (before < m && acc >= m) pageDates[m - 1] = e.date;
  }

  // Pages logged on a single day (progress updates only)
  const perDay = new Map();
  for (const e of pageEvents) if (e.date && !e.implied) perDay.set(e.date, (perDay.get(e.date) || 0) + e.pages);
  const bigday = Math.max(0, ...perDay.values());

  const doorDates = sortDates(readBooks.filter((b) => (b.pages || 0) >= 500).map((b) => firstFinish.get(b.id)));

  // Ratings & writing
  const rated = books.filter((b) => b.rating !== null && b.rating !== undefined);
  const reviews = books.filter((b) => (b.review || '').trim()).length + reads.filter((e) => (e.note || '').trim()).length;
  const contrarian = rated.filter((b) => b.publicRating?.value && Math.abs(b.rating - b.publicRating.value) >= 2).length;
  const quoteDates = sortDates(books.flatMap((b) => (b.quotes || []).map((q) => (q.addedAt || '').slice(0, 10))));

  // Habits
  const updateDates = sortDates(sessions.filter((s) => byId.has(s.bookId)).map((s) => s.date));
  const rereadDates = sortDates(reads.filter((e) => e.reread && !e.dnf).map((e) => e.date));
  const nightDates = sortDates(sessions.filter((s) => s.time && s.time < '05:00').map((s) => s.date));
  const streak = longestStreak([...pageEvents.filter((e) => !e.implied).map((e) => e.date), ...finishes.map((f) => f.date)]);

  // Collection
  const genres = new Set(readBooks.flatMap((b) => b.genres || []));
  const decades = new Set(readBooks.filter((b) => b.year).map((b) => Math.floor(b.year / 10)));
  const perAuthor = new Map();
  for (const b of readBooks) {
    for (const a of b.authors || []) {
      const k = a.key || a.name;
      perAuthor.set(k, { n: (perAuthor.get(k)?.n || 0) + 1, name: a.name });
    }
  }
  const topAuthor = [...perAuthor.values()].sort((a, b) => b.n - a.n)[0];

  // Specials
  const goals = allGoals();
  const goalReached = Object.entries(goals).some(([year, n]) => n && finishes.filter((f) => f.date?.startsWith(year)).length >= n);

  const v = (value, dates = null, extra = {}) => ({ value, dates, ...extra });
  return {
    books: v(readBooks.length, bookDates),
    pages: v(totalPages, pageDates),
    doorstoppers: v(readBooks.filter((b) => (b.pages || 0) >= 500).length, doorDates),
    bigday: v(bigday),
    ratings: v(rated.length),
    reviews: v(reviews),
    tens: v(rated.filter((b) => b.rating === 10).length),
    contrarian: v(contrarian),
    quotes: v(quoteDates.length, quoteDates),
    updates: v(updateDates.length, updateDates),
    streak: v(streak.best, streak.reachedOn),
    rereads: v(rereadDates.length, rereadDates),
    night: v(nightDates.length, nightDates),
    genres: v(Math.min(genres.size, GENRES.length)),
    decades: v(decades.size),
    author: v(topAuthor?.n || 0, null, { note: topAuthor ? topAuthor.name : '' }),
    favorites: v(books.filter((b) => b.favorite).length),
    goalReached,
    dnf: books.some((b) => b.status === 'dnf') || reads.some((e) => e.dnf),
    sameDay: reads.some((e) => !e.dnf && e.started && e.started === e.date),
    classic: readBooks.some((b) => b.year && b.year < 1900),
    goodreads: books.some((b) => b.importedFrom === 'goodreads'),
  };
}

// ---------- Unlock state ----------

const SEEN_KEY = 'achievements-seen';

function loadSeen() {
  try { return JSON.parse(localStorage.getItem(SEEN_KEY)); } catch { return null; }
}
function saveSeen(s) {
  try { localStorage.setItem(SEEN_KEY, JSON.stringify(s)); } catch { /* ignore */ }
}

/**
 * Full achievement state: for each category its value, unlocked tier count,
 * next goal and per-tier unlock dates; plus specials and totals.
 */
export async function evaluate() {
  const d = await measure();
  const seen = loadSeen() || {};
  const today = new Date().toISOString().slice(0, 10);
  const cats = CATEGORIES.map((c) => {
    const m = c.metric(d);
    const unlocked = c.tiers.filter(([t]) => m.value >= t).length;
    const tiers = c.tiers.map(([threshold, name], i) => {
      const done = m.value >= threshold;
      const derived = done && m.dates && m.dates[threshold - 1];
      const stored = seen[`${c.id}:${i}`];
      return { threshold, name, done, tier: TIERS[i], date: done ? derived || (stored && stored !== 'early' ? stored : null) : null };
    });
    const next = c.tiers[unlocked];
    const prevT = unlocked ? c.tiers[unlocked - 1][0] : 0;
    return {
      ...c,
      value: m.value,
      note: m.note || '',
      unlocked,
      tiers,
      next: next ? { threshold: next[0], name: next[1], progress: Math.min(1, (m.value - prevT) / (next[0] - prevT)) } : null,
    };
  });
  const specials = SPECIALS.map((s) => {
    const done = Boolean(s.test(d));
    const stored = seen[`special:${s.id}`];
    return { ...s, done, date: done && stored && stored !== 'early' ? stored : null };
  });
  const unlocked = cats.reduce((n, c) => n + c.unlocked, 0) + specials.filter((s) => s.done).length;
  return { cats, specials, unlocked, total: totalBadges(), today };
}

/**
 * Compare with what the user has already been told about. Returns newly
 * unlocked badges. The very first run only records a baseline (no flood of
 * notifications for existing history).
 */
export async function checkNewUnlocks() {
  const state = await evaluate();
  const prev = loadSeen();
  const seen = { ...(prev || {}) };
  const fresh = [];
  const today = state.today;
  for (const c of state.cats) {
    c.tiers.forEach((t, i) => {
      const k = `${c.id}:${i}`;
      if (t.done && !seen[k]) {
        seen[k] = t.date || (prev ? today : 'early'); // 'early' = already had it before the check ran
        if (prev) fresh.push({ kind: 'tier', cat: c, tier: t, index: i });
      }
    });
  }
  for (const s of state.specials) {
    const k = `special:${s.id}`;
    if (s.done && !seen[k]) {
      seen[k] = prev ? today : 'early';
      if (prev) fresh.push({ kind: 'special', special: s });
    }
  }
  if (!prev || fresh.length) saveSeen(seen);
  return fresh;
}
