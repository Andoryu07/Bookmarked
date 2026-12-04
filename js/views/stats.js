import { setTopbar, icons, emptyState } from '../ui.js';
import { esc, formatRating, todayISO, pluralize, RATING_BANDS, ratingBand } from '../utils.js';
import * as db from '../db.js';
import { scoreHTML } from '../components/rating.js';
import { coverHTML } from '../components/cover.js';
import { renderStackedBars } from '../components/barchart.js';
import { countUp } from '../motion.js';
import { FORMATS } from '../books.js';
import {
  collectReading, inPeriod, summarize, buckets, topGenres, topAuthors, topBooks,
  ratingDistribution, longestStreak, currentStreak, formatPages,
} from '../stats.js';
import { goalProgress, goalCardHTML, bindGoalButtons } from '../goal.js';

const STATE_KEY = 'stats-period';
const SERIES = [
  { key: 'logged', label: 'Progress updates', color: 'var(--series-logged)' },
  { key: 'finish', label: 'Counted at finish', color: 'var(--series-finish)' },
];

function periodLabel(p) {
  if (p.mode === 'all') return 'All time';
  if (p.mode === 'year') return p.key;
  const [y, m] = p.key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

function shift(p, dir) {
  if (p.mode === 'year') return { ...p, key: String(Number(p.key) + dir) };
  if (p.mode === 'month') {
    const [y, m] = p.key.split('-').map(Number);
    const d = new Date(y, m - 1 + dir, 1);
    return { ...p, key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` };
  }
  return p;
}

function defaultPeriod(mode) {
  const t = todayISO();
  if (mode === 'month') return { mode, key: t.slice(0, 7) };
  if (mode === 'year') return { mode, key: t.slice(0, 4) };
  return { mode: 'all' };
}

export async function render(root) {
  setTopbar({ title: 'Stats', back: true, actions: `<a class="icon-btn" href="#/achievements" aria-label="Achievements" title="Achievements">${icons.trophy}</a>` });
  let period;
  try { period = JSON.parse(sessionStorage.getItem(STATE_KEY)); } catch { /* ignore */ }
  if (!period || !period.mode) period = defaultPeriod('year');

  const [books, reads, sessions] = await Promise.all([db.getAll('books'), db.getAll('reads'), db.getAll('sessions')]);
  const { pageEvents, finishes } = collectReading({ books, reads, sessions });

  if (!pageEvents.length && !finishes.length) {
    root.innerHTML = emptyState({
      icon: icons.chart,
      title: 'No stats yet',
      text: 'Update your progress while reading and log the books you finish — pages, books and streaks show up here.',
      action: '<a class="btn btn-primary" href="#/library">Go to library</a>',
    });
    return;
  }

  const activeDates = [...pageEvents.filter((e) => !e.implied).map((e) => e.date), ...finishes.map((f) => f.date)];
  const streak = longestStreak(activeDates);
  const nowStreak = currentStreak(activeDates, todayISO());

  function draw() {
    try { sessionStorage.setItem(STATE_KEY, JSON.stringify(period)); } catch { /* ignore */ }
    const pe = pageEvents.filter((e) => inPeriod(e, period));
    const fi = finishes.filter((f) => inPeriod(f, period));
    const s = summarize(pe, fi);
    const nowKey = defaultPeriod(period.mode).key;
    const atLatest = period.mode === 'all' || period.key >= nowKey;
    const chartTitle = { month: 'Pages per day', year: 'Pages per month', all: 'Pages per year' }[period.mode];
    const undated = period.mode === 'all' ? finishes.filter((f) => !f.date).length : 0;
    const logged = pe.filter((e) => !e.implied).reduce((n, e) => n + e.pages, 0);
    const goalYear = period.mode === 'all' ? todayISO().slice(0, 4) : period.key.slice(0, 4);
    const goal = goalProgress(finishes, goalYear);

    root.innerHTML = `
      <div class="stats-head">
        <div class="segmented" id="st-mode">
          <button data-mode="month">Month</button>
          <button data-mode="year">Year</button>
          <button data-mode="all">All time</button>
        </div>
        ${period.mode === 'all' ? '' : `
        <div class="period-nav">
          <button class="icon-btn" id="st-prev" aria-label="Previous"><svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg></button>
          <span class="period-label">${esc(periodLabel(period))}</span>
          <button class="icon-btn" id="st-next" aria-label="Next" ${atLatest ? 'disabled' : ''}><svg viewBox="0 0 24 24"><path d="M9 18l6-6-6-6"/></svg></button>
        </div>`}
      </div>

      <section class="card time-hero">
        <span class="label">Pages read${period.mode === 'all' ? '' : ` · ${esc(periodLabel(period))}`}</span>
        <div class="time-big" data-count>${s.pages.toLocaleString()}</div>
        ${s.minutes ? `<div class="faint small">${pluralize(Math.round(s.minutes / 60), 'hour')} of logged reading time</div>` : ''}
        <div class="time-split">
          <div><i style="background:var(--series-logged)"></i><span class="label">Progress updates</span><b>${logged.toLocaleString()}</b><span class="faint small">pages logged while reading</span></div>
          <div><i style="background:var(--series-finish)"></i><span class="label">At finish</span><b>${(s.pages - logged).toLocaleString()}</b><span class="faint small">the rest of finished books</span></div>
        </div>
        ${s.pages ? `<div class="split-bar" aria-hidden="true">
          <i style="width:${(logged / s.pages) * 100}%;background:var(--series-logged)"></i>
          <i style="width:${((s.pages - logged) / s.pages) * 100}%;background:var(--series-finish)"></i>
        </div>` : ''}
      </section>

      ${period.mode === 'month' ? '' : goalCardHTML(goal, goalYear)}

      <div class="stat-row tiles">
        <div><span class="big" data-count>${s.books}</span><span class="label">Books</span></div>
        <div><span class="big" data-count>${s.authors}</span><span class="label">Authors</span></div>
        <div><span class="big" data-count>${s.activeDays}</span><span class="label">Reading days</span></div>
        <div><span class="big">${s.avgLength ? s.avgLength : '–'}</span><span class="label">Avg pages</span></div>
      </div>

      <section class="card">
        <div class="card-head wrap">
          <h2 class="card-title">${chartTitle}</h2>
          <div class="chart-legend">${SERIES.map((x) => `<span><i style="background:${x.color}"></i>${x.label}</span>`).join('')}</div>
        </div>
        <div id="st-chart"></div>
        ${undated ? `<p class="faint small">${pluralize(undated, 'book')} marked read without a diary entry ${undated === 1 ? 'is' : 'are'} only included in all-time totals.</p>` : ''}
      </section>

      <div class="stats-cols">
        ${streakCard(streak, nowStreak)}
        ${genreCard(fi)}
        ${authorsCard(fi)}
        ${topCard(fi)}
        ${formatCard(fi)}
        ${ratingsCard(fi, s)}
      </div>`;

    root.querySelectorAll('#st-mode button').forEach((b) => b.classList.toggle('active', b.dataset.mode === period.mode));
    renderStackedBars(root.querySelector('#st-chart'), {
      series: SERIES,
      data: buckets(pe, fi, period),
      format: formatPages,
      emptyText: 'Nothing read in this period.',
    });
    countUp(root);

    root.querySelector('#st-mode').onclick = (e) => {
      const b = e.target.closest('[data-mode]');
      if (!b || b.dataset.mode === period.mode) return;
      period = defaultPeriod(b.dataset.mode);
      draw();
    };
    root.querySelector('#st-prev')?.addEventListener('click', () => { period = shift(period, -1); draw(); });
    root.querySelector('#st-next')?.addEventListener('click', () => { if (!atLatest) { period = shift(period, 1); draw(); } });
  }

  bindGoalButtons(root, draw);
  draw();
}

function streakCard(streak, now) {
  if (!streak.best) return '';
  return `
    <section class="card streak-card">
      <h2 class="card-title">Reading streak</h2>
      <div class="streak-nums">
        <div><span class="big">${now}</span><span class="label">Current</span></div>
        <div><span class="big">${streak.best}</span><span class="label">Longest</span></div>
      </div>
      <p class="faint small">${now ? `Read today or yesterday to keep it going.` : 'Update your progress on a book to start a new streak.'}</p>
    </section>`;
}

function genreCard(fi) {
  const list = topGenres(fi);
  if (!list.length) return '';
  const max = list[0].books;
  return `
    <section class="card">
      <h2 class="card-title">Top genres</h2>
      <ul class="hbars">
        ${list.map((g) => `
          <li>
            <a class="hbar-label" href="#/genre/${encodeURIComponent(g.genre)}">${esc(g.genre)}</a>
            <span class="hbar-track"><i style="width:${(g.books / max) * 100}%"></i></span>
            <span class="hbar-value">${pluralize(g.books, 'book')}</span>
          </li>`).join('')}
      </ul>
    </section>`;
}

function authorsCard(fi) {
  const list = topAuthors(fi);
  if (!list.length) return '';
  return `
    <section class="card">
      <h2 class="card-title">Most read authors</h2>
      <ul class="top-list">${list.map((a) => `
        <li>
          <a class="top-row" ${a.key ? `href="#/author/${esc(a.key)}"` : ''}>
            <div class="author-covers">${a.covers.map((b) => coverHTML(b, 'cover-xs')).join('')}</div>
            <div class="top-body"><div class="top-title">${esc(a.name)}</div><div class="faint small">${pluralize(a.books, 'book')}${a.pages ? ` · ${a.pages.toLocaleString()} pages` : ''}</div></div>
          </a>
        </li>`).join('')}
      </ul>
    </section>`;
}

function topCard(fi) {
  const list = topBooks(fi);
  if (!list.length) return '';
  return `
    <section class="card">
      <h2 class="card-title">Highest rated</h2>
      <ul class="top-list">${list.map(({ book, rating }) => `
        <li>
          <a href="#/book/${book.id}" class="top-row" data-id="${book.id}">
            ${coverHTML(book, 'cover-xs')}
            <div class="top-body"><div class="top-title">${esc(book.title)}</div><div class="faint small">${esc((book.authors || [])[0]?.name || '')}</div></div>
            ${scoreHTML(rating)}
          </a>
        </li>`).join('')}
      </ul>
    </section>`;
}

function formatCard(fi) {
  const counts = {};
  for (const f of fi) {
    const k = f.read?.format || f.book.format || 'print';
    counts[k] = (counts[k] || 0) + 1;
  }
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  if (!total || Object.keys(counts).length < 2) return '';
  const colors = { print: 'var(--accent)', ebook: 'var(--text-dim)', audio: 'var(--series-finish)' };
  return `
    <section class="card">
      <h2 class="card-title">How you read</h2>
      <div class="split-bar format-bar" aria-hidden="true">${Object.keys(FORMATS).filter((k) => counts[k]).map((k) => `<i style="width:${(counts[k] / total) * 100}%;background:${colors[k]}"></i>`).join('')}</div>
      <div class="chart-legend">${Object.entries(FORMATS).filter(([k]) => counts[k]).map(([k, f]) => `<span><i style="background:${colors[k]}"></i>${esc(f.label)} · ${counts[k]}</span>`).join('')}</div>
    </section>`;
}

function ratingsCard(fi, s) {
  const counts = ratingDistribution(fi);
  const max = Math.max(...counts);
  if (!max) return '';
  return `
    <section class="card">
      <div class="card-head wrap">
        <h2 class="card-title">Your ratings</h2>
        <span class="faint small">${s.avgRating !== null ? `Average ${formatRating(s.avgRating)}` : ''}</span>
      </div>
      <div class="histo" role="img" aria-label="Number of ratings per star">
        ${counts.map((c, i) => {
          const band = ratingBand(i + 1) || RATING_BANDS.at(-1);
          return `<div class="histo-col" title="${i === 9 ? '10' : `${i + 1}–${i + 1}.9`}: ${pluralize(c, 'rating')}">
            <span class="histo-count">${c || ''}</span>
            <span class="histo-bar" style="height:${c ? Math.max(4, (c / max) * 100) : 0}%;background:${band.color};--d:${i * 40}ms"></span>
            <span class="histo-label">${i + 1}</span>
          </div>`;
        }).join('')}
      </div>
    </section>`;
}
