import { setTopbar, icons, emptyState, renderInChunks } from '../ui.js';
import { esc, parseISODate, todayISO, pluralize } from '../utils.js';
import * as db from '../db.js';
import { starsHTML, scoreHTML } from '../components/rating.js';
import { coverHTML } from '../components/cover.js';
import { openLogSheet, compareEntries, daysTaken } from '../components/log.js';
import { countUp } from '../motion.js';
import { activityHTML, scrollActivityToEnd } from '../components/activity.js';
import { collectReading, inPeriod, summarize } from '../stats.js';
import { FORMATS } from '../books.js';

const STATE_KEY = 'diary-state';
const TYPES = {
  all: { label: 'All', fn: () => true },
  finished: { label: 'Finished', fn: (e) => !e.dnf },
  reread: { label: 'Rereads', fn: (e) => e.reread },
  dnf: { label: 'Did not finish', fn: (e) => e.dnf },
};

export async function render(root) {
  setTopbar({ title: 'Diary', actions: `<a class="icon-btn" href="#/stats" aria-label="Stats" title="Stats">${icons.chart}</a>` });
  let state = { type: 'all', year: 'all' };
  try { state = { ...state, ...JSON.parse(localStorage.getItem(STATE_KEY)) }; } catch { /* ignore */ }
  if (!TYPES[state.type]) state.type = 'all';
  const saveState = () => { try { localStorage.setItem(STATE_KEY, JSON.stringify(state)); } catch { /* ignore */ } };

  const [entries, books, sessions] = await Promise.all([db.getAll('reads'), db.getAll('books'), db.getAll('sessions')]);
  const byId = new Map(books.map((b) => [b.id, b]));
  const valid = entries.filter((e) => byId.has(e.bookId));
  const { pageEvents, finishes } = collectReading({ books, reads: valid, sessions });

  if (!valid.length && !sessions.length) {
    root.innerHTML = emptyState({
      icon: icons.calendar,
      title: 'Your diary is empty',
      text: 'When you finish a book, log it here with the dates you read it, a rating and a note. Progress updates show up in the calendar.',
      action: `<a class="btn btn-primary" href="#/library">Go to library</a>`,
    });
    return;
  }

  const years = [...new Set([...valid.map((e) => e.date.slice(0, 4)), ...sessions.map((s) => s.date.slice(0, 4))])].sort().reverse();
  if (state.year !== 'all' && !years.includes(state.year)) state.year = 'all';
  const thisYear = todayISO().slice(0, 4);
  const yearPeriod = { mode: 'year', key: thisYear };
  const ys = summarize(pageEvents.filter((e) => inPeriod(e, yearPeriod)), finishes.filter((f) => inPeriod(f, yearPeriod)));

  root.innerHTML = `
    <div class="diary-layout">
    <div class="narrow">
    <div class="diary-stats">
      <div><span class="big" data-count>${ys.books}</span><span class="label">Books in ${thisYear}</span></div>
      <div><span class="big" data-count>${ys.pages.toLocaleString()}</span><span class="label">Pages in ${thisYear}</span></div>
      <div><span class="big" data-count>${valid.filter((e) => !e.dnf).length}</span><span class="label">Finished ever</span></div>
    </div>
    <section class="card activity" id="d-activity"></section>
    <div class="toolbar diary-toolbar">
      <div class="chips" id="d-type">
        ${Object.entries(TYPES).map(([k, t]) => `<button class="chip" data-type="${k}">${t.label}</button>`).join('')}
      </div>
      <select id="d-year" aria-label="Year">
        <option value="all">All years</option>
        ${years.map((y) => `<option value="${y}">${y}</option>`).join('')}
      </select>
    </div>
    <div id="d-list"></div>
    </div>
    <aside class="diary-aside" id="d-aside"></aside>
    </div>`;

  const list = root.querySelector('#d-list');
  const yearSel = root.querySelector('#d-year');
  yearSel.value = state.year;

  function drawActivity() {
    root.querySelector('#d-activity').innerHTML = activityHTML(pageEvents, finishes, state.year === 'all' ? null : state.year);
    scrollActivityToEnd(root);
  }

  function drawAside() {
    const inYear = (e) => state.year === 'all' || e.date.startsWith(state.year);
    const best = [];
    for (const e of valid.filter((x) => inYear(x) && !x.dnf && x.rating !== null).sort((a, b) => b.rating - a.rating)) {
      if (!best.some((x) => x.bookId === e.bookId)) best.push(e);
    }
    best.splice(5);
    const md = todayISO().slice(5);
    const onThisDay = valid.filter((e) => e.date.slice(5) === md && e.date.slice(0, 4) !== thisYear);
    const row = (e, sub) => {
      const book = byId.get(e.bookId);
      return `<li><a class="top-row" href="#/book/${book.id}" data-id="${book.id}">
        ${coverHTML(book, 'cover-xs')}
        <div class="top-body"><div class="top-title">${esc(book.title)}</div><div class="faint small">${sub}</div></div>
        ${e.rating !== null ? scoreHTML(e.rating) : ''}</a></li>`;
    };
    root.querySelector('#d-aside').innerHTML = `
      ${best.length ? `<section class="card">
        <h2 class="card-title">Highest rated ${state.year === 'all' ? 'ever' : `in ${esc(state.year)}`}</h2>
        <ul class="aside-list">${best.map((e) => row(e, esc((byId.get(e.bookId).authors || [])[0]?.name || ''))).join('')}</ul>
      </section>` : ''}
      <section class="card">
        <h2 class="card-title">On this day</h2>
        ${onThisDay.length
          ? `<ul class="aside-list">${onThisDay.map((e) => row(e, `Finished ${pluralize(Number(thisYear) - Number(e.date.slice(0, 4)), 'year')} ago`)).join('')}</ul>`
          : '<p class="faint small">You didn\'t finish anything on this date in earlier years — yet.</p>'}
      </section>`;
  }

  function draw() {
    drawActivity();
    drawAside();
    root.querySelectorAll('#d-type .chip').forEach((c) => c.classList.toggle('active', c.dataset.type === state.type));
    const shown = valid
      .filter(TYPES[state.type].fn)
      .filter((e) => state.year === 'all' || e.date.startsWith(state.year))
      .sort(compareEntries);

    if (!shown.length) {
      list.innerHTML = emptyState({ icon: icons.calendar, title: 'No entries', text: valid.length ? 'Nothing logged for this filter.' : 'Finish a book to add your first diary entry.' });
      return;
    }

    const groups = [];
    for (const e of shown) {
      const key = e.date.slice(0, 7);
      if (!groups.length || groups.at(-1).key !== key) groups.push({ key, items: [] });
      groups.at(-1).items.push(e);
    }

    list.innerHTML = '';
    renderInChunks(list, groups, (g) => {
      const label = parseISODate(`${g.key}-01`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
      const n = g.items.filter((e) => !e.dnf).length;
      return `
        <section class="diary-month">
          <h2 class="diary-month-title"><span>${esc(label)}</span>${n ? `<span class="faint">${pluralize(n, 'book')}</span>` : ''}</h2>
          <ul class="diary-list">${g.items.map((e) => rowHTML(e, byId.get(e.bookId))).join('')}</ul>
        </section>`;
    }, { size: 80, weight: (g) => g.items.length });
  }

  function rowHTML(e, book) {
    const d = parseISODate(e.date);
    const days = daysTaken(e);
    return `
      <li class="diary-row ${e.dnf ? 'is-dnf' : ''}" data-entry="${e.id}" data-id="${book.id}">
        <div class="diary-day">
          <span class="day-num">${d.getDate()}</span>
          <span class="day-name">${d.toLocaleDateString(undefined, { weekday: 'short' })}</span>
        </div>
        ${coverHTML(book, 'cover-xs')}
        <div class="diary-body">
          <div class="diary-title">${esc(book.title)}</div>
          <div class="diary-sub faint small">${esc((book.authors || [])[0]?.name || '')}</div>
          <div class="diary-meta">
            ${e.dnf ? `<span class="tag tag-dnf">DNF${e.page ? ` · p. ${e.page}` : ''}</span>` : ''}
            ${e.format && e.format !== 'print' ? `<span class="tag">${FORMATS[e.format].label}</span>` : ''}
            ${e.rating !== null ? starsHTML(e.rating) : ''}
            ${e.rating !== null ? `<span class="diary-score">${e.rating.toFixed(1)}</span>` : ''}
            ${days ? `<span class="faint small">${pluralize(days, 'day')}</span>` : ''}
          </div>
        </div>
        <div class="diary-icons">
          ${book.favorite ? `<span class="fav">${icons.heart}</span>` : ''}
          ${e.reread ? `<span class="rewatch-icon" title="Reread">${icons.repeat}</span>` : ''}
          ${e.note ? `<span title="Has note">${icons.text}</span>` : ''}
        </div>
      </li>`;
  }

  root.querySelector('#d-type').addEventListener('click', (ev) => {
    const c = ev.target.closest('.chip');
    if (!c) return;
    state.type = c.dataset.type;
    saveState();
    draw();
  });
  yearSel.addEventListener('change', () => { state.year = yearSel.value; saveState(); draw(); });

  list.addEventListener('click', async (ev) => {
    const row = ev.target.closest('[data-entry]');
    if (!row) return;
    const entry = valid.find((x) => x.id === row.dataset.entry);
    const res = await openLogSheet(byId.get(entry.bookId), entry, { openLink: true });
    if (res && location.hash === '#/diary') render(root);
  });

  draw();
  countUp(root);
}
