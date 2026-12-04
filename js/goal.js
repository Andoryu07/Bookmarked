// Yearly reading goal: a number of books per year, kept on this device and
// included in backups.

import { openSheet, toast } from './ui.js';
import { esc, pluralize, todayISO } from './utils.js';

const KEY = 'reading-goals';

export function allGoals() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
}

export function setAllGoals(goals) {
  try { localStorage.setItem(KEY, JSON.stringify(goals || {})); } catch { /* ignore */ }
}

export const getGoal = (year) => allGoals()[year] || null;

export function setGoal(year, books) {
  const goals = allGoals();
  if (books) goals[year] = books; else delete goals[year];
  setAllGoals(goals);
  window.dispatchEvent(new CustomEvent('goal-changed'));
}

/**
 * Progress towards a year's goal from stats.collectReading() finishes.
 * `expected` is where you'd be at an even pace today (current year only).
 */
export function goalProgress(finishes, year, today = todayISO()) {
  const goal = getGoal(year);
  const done = finishes.filter((f) => f.date && f.date.startsWith(year)).length;
  if (!goal) return { goal: null, done };
  const y = Number(year);
  const start = Date.UTC(y, 0, 1);
  const end = Date.UTC(y + 1, 0, 1);
  const now = Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1, +today.slice(8, 10)) + 864e5;
  const frac = Math.min(1, Math.max(0, (now - start) / (end - start)));
  const expected = goal * frac;
  const daysLeft = Math.max(0, Math.round((end - now) / 864e5));
  return {
    goal,
    done,
    pct: Math.min(1, done / goal),
    expected,
    ahead: Math.round(done - expected),
    daysLeft,
    current: today.startsWith(year),
    past: today.slice(0, 4) > year,
  };
}

function paceText(books, days) {
  const perWeek = (books / days) * 7;
  if (perWeek > 7) return `about ${Math.round(books / days)} books a day`;
  if (perWeek >= 1.5) return `about ${Math.round(perWeek)} books a week`;
  const every = Math.round(days / books);
  return every <= 1 ? 'about a book a day' : `about one every ${every} days`;
}

export function goalCardHTML(g, year, { compact = false } = {}) {
  if (!g.goal) {
    return `
      <section class="card goal-card goal-empty">
        <h2 class="card-title">${esc(year)} reading goal</h2>
        <p class="faint small">${g.done ? `You've finished ${pluralize(g.done, 'book')} in ${esc(year)}. ` : ''}Set a goal for how many books you want to read this year.</p>
        <button class="btn btn-sm" data-goal-edit="${esc(year)}">Set a goal</button>
      </section>`;
  }
  let status;
  if (g.done >= g.goal) status = `Goal reached${g.done > g.goal ? ` — ${g.done - g.goal} extra` : ''}!`;
  else if (g.past) status = `${g.goal - g.done} short of the goal`;
  else if (g.current) {
    status = g.ahead > 0 ? `${pluralize(g.ahead, 'book')} ahead of schedule`
      : g.ahead < 0 ? `${pluralize(-g.ahead, 'book')} behind schedule` : 'Right on schedule';
  } else status = '';
  const left = g.goal - g.done;
  return `
    <section class="card goal-card ${g.done >= g.goal ? 'reached' : ''}">
      <div class="card-head">
        <h2 class="card-title">${esc(year)} reading goal</h2>
        <button class="btn btn-sm btn-ghost" data-goal-edit="${esc(year)}">Edit</button>
      </div>
      <div class="goal-num"><b data-count>${g.done}</b><span>/ ${g.goal} books</span></div>
      <div class="goal-bar"><i style="width:${(g.pct * 100).toFixed(1)}%"></i>${g.current && g.done < g.goal ? `<span class="goal-mark" style="left:${Math.min(100, (g.expected / g.goal) * 100).toFixed(1)}%" title="Where an even pace would put you today"></span>` : ''}</div>
      <div class="goal-status ${g.ahead < 0 && g.current && left > 0 ? 'behind' : ''}">${esc(status)}</div>
      ${!compact && g.current && left > 0 && g.daysLeft ? `<p class="faint small">${pluralize(left, 'book')} to go in ${pluralize(g.daysLeft, 'day')} — ${paceText(left, g.daysLeft)}.</p>` : ''}
    </section>`;
}

export function openGoalSheet(year) {
  const cur = getGoal(year);
  return openSheet((sheet, close) => {
    sheet.insertAdjacentHTML('beforeend', `
      <h2>${esc(year)} reading goal</h2>
      <p class="sheet-sub">How many books do you want to finish?</p>
      <div class="goal-stepper">
        <button class="icon-btn" data-step="-1" aria-label="Fewer">−</button>
        <input type="number" id="g-n" inputmode="numeric" min="1" max="999" value="${cur || 24}">
        <button class="icon-btn" data-step="1" aria-label="More">+</button>
      </div>
      <div class="chips goal-presets">${[12, 24, 36, 52, 100].map((n) => `<button class="chip" data-n="${n}">${n}</button>`).join('')}</div>
      <button class="btn btn-primary btn-block" id="g-save">Save goal</button>
      ${cur ? '<button class="btn btn-block btn-ghost" id="g-clear" style="margin-top:10px">Remove goal</button>' : ''}`);
    const input = sheet.querySelector('#g-n');
    sheet.querySelectorAll('[data-step]').forEach((b) => {
      b.onclick = () => { input.value = Math.max(1, (Number(input.value) || 0) + Number(b.dataset.step)); };
    });
    sheet.querySelectorAll('[data-n]').forEach((b) => { b.onclick = () => { input.value = b.dataset.n; }; });
    sheet.querySelector('#g-save').onclick = () => {
      const n = Math.round(Number(input.value));
      if (!n || n < 1) { input.focus(); return; }
      setGoal(year, Math.min(999, n));
      toast(`Goal set: ${pluralize(n, 'book')} in ${year}`);
      close('saved');
    };
    sheet.querySelector('#g-clear')?.addEventListener('click', () => { setGoal(year, null); toast('Goal removed'); close('saved'); });
  });
}

/** Wire up [data-goal-edit] buttons inside `root`. */
export function bindGoalButtons(root, onChange) {
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-goal-edit]');
    if (!b) return;
    if (await openGoalSheet(b.dataset.goalEdit)) onChange();
  });
}
