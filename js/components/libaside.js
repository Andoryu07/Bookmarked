// Library side column (wide screens): reading goal, this month, recently
// finished, up next and links to stats and quotes. On phones a compact
// strip of the same links sits under the grid instead.

import { esc, todayISO, pluralize } from '../utils.js';
import { icons } from '../ui.js';
import { coverHTML } from './cover.js';
import { collectReading, inPeriod, summarize } from '../stats.js';
import { goalProgress, goalCardHTML, bindGoalButtons } from '../goal.js';

function coversHTML(list) {
  return `<div class="aside-covers">${list.map((b) => `
    <a href="#/book/${b.id}" data-id="${b.id}" title="${esc(b.title)}">${coverHTML(b, '')}</a>`).join('')}</div>`;
}

export function linksHTML(quoteCount) {
  return `
    <nav class="lib-links">
      <a class="lib-link" href="#/stats">${icons.chart}<span>Stats</span></a>
      <a class="lib-link" href="#/quotes">${icons.quote}<span>Quotes${quoteCount ? ` <b>${quoteCount}</b>` : ''}</span></a>
      <a class="lib-link" href="#/achievements">${icons.trophy}<span>Badges</span></a>
    </nav>`;
}

export function mountLibraryAside(aside, { books, reads, sessions }, onChange) {
  if (!aside || !books.length) return;
  const year = todayISO().slice(0, 4);
  const month = todayISO().slice(0, 7);
  const { pageEvents, finishes } = collectReading({ books, reads, sessions });
  const m = summarize(
    pageEvents.filter((e) => inPeriod(e, { mode: 'month', key: month })),
    finishes.filter((f) => inPeriod(f, { mode: 'month', key: month })),
  );
  const recent = [];
  for (const f of finishes.filter((x) => x.date).sort((a, b) => b.date.localeCompare(a.date))) {
    if (!recent.includes(f.book)) recent.push(f.book);
    if (recent.length === 3) break;
  }
  const upNext = books.filter((b) => b.status === 'want')
    .sort((a, b) => (b.owned - a.owned) || (a.addedAt || '').localeCompare(b.addedAt || ''))
    .slice(0, 3);
  const quotes = books.reduce((n, b) => n + (b.quotes?.length || 0), 0);
  const monthName = new Date().toLocaleDateString(undefined, { month: 'long' });

  aside.innerHTML = `
    ${goalCardHTML(goalProgress(finishes, year), year, { compact: true })}
    <section class="card aside-month">
      <h2 class="card-title">${esc(monthName)}</h2>
      <div class="aside-big">${m.pages.toLocaleString()}</div>
      <div class="faint small">pages · ${pluralize(m.books, 'book')} finished${m.activeDays ? ` · ${pluralize(m.activeDays, 'reading day')}` : ''}</div>
    </section>
    ${recent.length ? `<section class="card">
      <div class="card-head"><h2 class="card-title">Recently finished</h2><a class="section-link" href="#/diary">Diary</a></div>
      ${coversHTML(recent)}
    </section>` : ''}
    ${upNext.length ? `<section class="card">
      <div class="card-head"><h2 class="card-title">Up next</h2><a class="section-link" href="#/toread">All</a></div>
      ${coversHTML(upNext)}
    </section>` : ''}
    ${linksHTML(quotes)}`;
  if (!aside.dataset.bound) {
    aside.dataset.bound = '1';
    bindGoalButtons(aside, onChange);
  }
}
