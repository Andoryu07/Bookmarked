// App entry point: hash router and view lifecycle.

import { setTopbar, emptyState, icons, showBanner, toast } from './ui.js';
import { applyTheme } from './theme.js';
import { requestPersistence } from './db.js';
import { runDailyBackup, exportToFile, snoozeReminder } from './backup.js';
import { withTransition, tagCover, moveTabIndicator, markLoadedImages } from './motion.js';

/**
 * Route table. Each entry maps a hash pattern to a lazily imported view
 * module exposing `render(root, ...params)`; `render` may return a cleanup fn.
 * Routes without `load` show a placeholder.
 */
const routes = [
  { pattern: /^\/library$/, tab: 'library', load: () => import('./views/library.js') },
  { pattern: /^\/book\/([\w:-]+)$/, tab: 'library', load: () => import('./views/book.js') },
  { pattern: /^\/diary$/, tab: 'diary', load: () => import('./views/diary.js') },
  { pattern: /^\/search$/, tab: 'search', load: () => import('./views/search.js') },
  { pattern: /^\/quotes$/, tab: 'library', load: () => import('./views/quotes.js') },
  { pattern: /^\/author\/(OL\w+A)$/, tab: 'library', load: () => import('./views/author.js') },
  { pattern: /^\/(subject|genre)\/(.+)$/, tab: 'library', load: () => import('./views/subject.js') },
  { pattern: /^\/stats$/, tab: 'diary', load: () => import('./views/stats.js') },
  { pattern: /^\/achievements$/, tab: 'diary', load: () => import('./views/achievements.js') },
  { pattern: /^\/import\/(\w+)$/, tab: 'settings', load: () => import('./views/import.js') },
  { pattern: /^\/toread$/, tab: 'toread', load: () => import('./views/toread.js') },
  { pattern: /^\/settings$/, tab: 'settings', load: () => import('./views/settings.js') },
];

/** Hashes of pages one level below the tabs (used for slide direction). */
const DETAIL = /^#\/(book\/|author\/|subject\/|genre\/|import\/|stats|achievements|quotes)/;

const DEFAULT_ROUTE = '#/library';
const TAB_TITLES = { library: 'Library', diary: 'Diary', search: 'Add', toread: 'To read', settings: 'Settings' };
const root = document.getElementById('view');
let cleanup = null;
let renderToken = 0;
const stack = []; // in-app history of hashes, used for direction + back button
const scrollPositions = new Map();
let currentHash = null;

function placeholder(rootEl, tab) {
  setTopbar({ title: TAB_TITLES[tab] || 'Bookmarked' });
  rootEl.innerHTML = emptyState({ icon: icons.book, title: 'Coming soon' });
}

const depthOf = (h) => (DETAIL.test(h) ? 1 : 0);

/** Work out how we got here: 'forward', 'back', 'tab' or 'none' (first load). */
function navDirection(hash) {
  const prev = stack.at(-1);
  const returning = stack.length >= 2 && stack[stack.length - 2] === hash;
  if (returning) stack.pop();
  else stack.push(hash);
  if (!prev) return { direction: 'none', restore: false };
  const d = depthOf(hash) - depthOf(prev);
  // Between detail pages (book → author → book…) slide forward, or back when returning.
  const sideways = depthOf(hash) > 0 ? (returning ? 'back' : 'forward') : 'tab';
  return { direction: d > 0 ? 'forward' : d < 0 ? 'back' : sideways, restore: returning };
}

async function router() {
  const hash = location.hash || '';
  const path = hash.replace(/^#/, '');
  const match = routes.map((r) => ({ r, m: path.match(r.pattern) })).find((x) => x.m);
  if (!match) {
    location.replace(DEFAULT_ROUTE);
    return;
  }
  if (hash === currentHash) return;

  if (currentHash) scrollPositions.set(currentHash, window.scrollY);
  const prevHash = currentHash;
  currentHash = hash;
  const { direction, restore } = navDirection(hash);
  const token = ++renderToken;

  const update = async () => {
    if (typeof cleanup === 'function') cleanup();
    cleanup = null;

    document.querySelectorAll('.tabbar a').forEach((a) => {
      a.classList.toggle('active', a.dataset.tab === match.r.tab);
    });
    moveTabIndicator();
    root.innerHTML = '';

    try {
      if (!match.r.load) {
        placeholder(root, match.r.tab);
      } else {
        const mod = await match.r.load();
        if (token !== renderToken) return; // a newer navigation happened meanwhile
        const params = match.m.slice(1).map(decodeURIComponent);
        cleanup = await mod.render(root, ...params);
      }
    } catch (err) {
      console.error(err);
      root.innerHTML = emptyState({ title: 'Something went wrong', text: String(err.message || err) });
    }

    const target = restore ? scrollPositions.get(hash) || 0 : 0;
    window.scrollTo(0, target);
    // Long lists render in batches: keep nudging until the old position fits.
    if (target) {
      let tries = 0;
      const again = () => {
        if (currentHash !== hash || Math.abs(window.scrollY - target) < 3 || tries++ > 25) return;
        window.scrollTo(0, target);
        setTimeout(again, 60);
      };
      setTimeout(again, 60);
    }
    markLoadedImages(root);
    root.classList.toggle('no-stagger', restore);

    // Coming back from a book: let its cover morph back into the list.
    const fromId = prevHash && prevHash.match(/^#\/book\/([\w-]+)/)?.[1];
    if (direction === 'back' && fromId) {
      const el = root.querySelector(`[data-id="${fromId}"] .cover`);
      if (el && el.getBoundingClientRect().top < window.innerHeight) tagCover(el);
    }
    onScroll();
  };

  await withTransition(update, direction === 'none' ? 'tab' : direction);
}

function onScroll() {
  const y = window.scrollY;
  document.body.classList.toggle('scrolled', y > 4);
  document.body.classList.toggle('scrolled-far', y > 170);
  document.documentElement.style.setProperty('--sy', String(Math.min(y, 600)));
}
window.addEventListener('scroll', onScroll, { passive: true });

window.addEventListener('hashchange', router);

document.getElementById('back-btn').addEventListener('click', () => {
  if (stack.length >= 2) history.back();
  else location.replace(DEFAULT_ROUTE);
});

applyTheme();
if (!location.hash) location.replace(DEFAULT_ROUTE);
router();
requestPersistence();

// ---------- Achievement unlocks ----------
let achTimer = null;
async function checkAchievements() {
  try {
    const { checkNewUnlocks } = await import('./achievements.js');
    const fresh = await checkNewUnlocks();
    if (fresh.length) {
      const { showUnlock } = await import('./components/unlock.js');
      showUnlock(fresh);
    }
  } catch (err) {
    console.warn('Achievement check failed', err);
  }
}
// Re-check shortly after data changes (debounced: imports save many records at once).
window.addEventListener('db-saved', () => {
  clearTimeout(achTimer);
  achTimer = setTimeout(checkAchievements, 1500);
});
window.addEventListener('goal-changed', () => setTimeout(checkAchievements, 300));
window.addEventListener('achievements-check', () => setTimeout(checkAchievements, 300));
setTimeout(checkAchievements, 2500);

// ---------- Automatic daily backups ----------
function backupReminder() {
  showBanner({
    icon: icons.shield,
    title: 'Daily backup',
    text: 'Save today\'s backup file so your library is safe outside the browser.',
    actions: [
      { label: 'Later', run: () => snoozeReminder(12) },
      {
        label: 'Save file',
        primary: true,
        run: async () => {
          try {
            await exportToFile();
            toast('Backup saved');
          } catch (err) {
            if (err.name === 'AbortError') return false;
            toast(`Backup failed: ${err.message}`);
          }
          return true;
        },
      },
    ],
  });
}
const dailyBackup = () => runDailyBackup({ onReminder: backupReminder });
setTimeout(dailyBackup, 1500);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') dailyBackup(); });
setInterval(dailyBackup, 60 * 60 * 1000);

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((err) => console.warn('SW registration failed', err));
  });
  // A new version took over: offer to reload so all files match.
  const hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return;
    showBanner({
      icon: icons.refresh,
      title: 'Update installed',
      text: 'A new version of the app is ready.',
      actions: [{ label: 'Later' }, { label: 'Reload', primary: true, run: () => location.reload() }],
    });
  });
}
