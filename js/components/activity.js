// Reading activity calendar: one square per day, columns are weeks (Mon–Sun),
// shaded by how many pages you read that day; finished books get a dot.

import { esc, todayISO, parseISODate } from '../utils.js';

const LEVELS = [1, 20, 50, 100]; // pages for levels 1–4
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function level(pages) {
  let l = 0;
  LEVELS.forEach((t, i) => { if (pages >= t) l = i + 1; });
  return l;
}

/**
 * pageEvents / finishes: from stats.collectReading().
 * year: 'YYYY' to show that calendar year, or null for the last 12 months.
 */
export function activityHTML(pageEvents, finishes, year = null) {
  const perDay = new Map();
  const day = (date) => {
    if (!perDay.has(date)) perDay.set(date, { pages: 0, finished: [] });
    return perDay.get(date);
  };
  for (const e of pageEvents) if (e.date) day(e.date).pages += e.pages;
  for (const f of finishes) if (f.date) day(f.date).finished.push(f.book.title);

  const today = parseISODate(todayISO());
  let start;
  let end;
  if (year) {
    start = new Date(Number(year), 0, 1);
    end = new Date(Number(year), 11, 31);
  } else {
    end = today;
    start = new Date(today.getFullYear(), today.getMonth() - 11, 1);
  }
  // Align the first column to a Monday.
  const first = new Date(start);
  first.setDate(first.getDate() - ((first.getDay() + 6) % 7));

  const weeks = [];
  const months = [];
  let activeDays = 0;
  let total = 0;
  for (let d = new Date(first); d <= end; d.setDate(d.getDate() + 7)) {
    const col = [];
    for (let i = 0; i < 7; i++) {
      const date = new Date(d);
      date.setDate(date.getDate() + i);
      const key = iso(date);
      const inRange = date >= start && date <= end;
      const info = perDay.get(key);
      if (inRange && info) { activeDays++; total += info.pages; }
      col.push({ key, date, inRange, info, future: date > today });
      if (inRange && date.getDate() === 1) months.push({ col: weeks.length, label: date.toLocaleDateString(undefined, { month: 'short' }) });
    }
    weeks.push(col);
  }

  const cell = (c) => {
    if (!c.inRange) return '<i class="ac-cell out"></i>';
    const lvl = c.info ? Math.max(1, level(c.info.pages)) : 0;
    const label = c.date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
    const what = c.info
      ? [c.info.pages ? `${c.info.pages} pages` : '', c.info.finished.length ? `finished ${c.info.finished.join(', ')}` : ''].filter(Boolean).join(' · ')
      : 'Nothing read';
    return `<i class="ac-cell l${lvl}${c.future ? ' future' : ''}${c.info?.finished.length ? ' done' : ''}" title="${esc(`${label}: ${what}`)}"></i>`;
  };

  return `
    <div class="ac-head">
      <h2 class="card-title">Reading ${year ? `in ${esc(year)}` : '· last 12 months'}</h2>
      <span class="faint small">${activeDays} active day${activeDays === 1 ? '' : 's'}${total ? ` · ${total.toLocaleString()} pages` : ''}</span>
    </div>
    <div class="ac-scroll">
      <div class="ac-grid" style="--weeks:${weeks.length}">
        <div class="ac-months">${months.map((m) => `<span style="grid-column:${m.col + 1}">${esc(m.label)}</span>`).join('')}</div>
        <div class="ac-days"><span></span><span>Mon</span><span></span><span>Wed</span><span></span><span>Fri</span><span></span></div>
        <div class="ac-weeks">${weeks.map((w) => `<div class="ac-week">${w.map(cell).join('')}</div>`).join('')}</div>
      </div>
    </div>
    <div class="ac-legend"><span>Fewer pages</span><i class="ac-cell l0"></i><i class="ac-cell l1"></i><i class="ac-cell l2"></i><i class="ac-cell l3"></i><i class="ac-cell l4"></i><span>More</span><i class="ac-cell l2 done"></i><span>Finished a book</span></div>`;
}

/** Scroll the calendar so the most recent weeks are visible (phones). */
export function scrollActivityToEnd(root) {
  const sc = root.querySelector('.ac-scroll');
  if (sc) sc.scrollLeft = sc.scrollWidth;
}
