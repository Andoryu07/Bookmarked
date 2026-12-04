import { setTopbar, toast, icons, openSheet, confirmSheet, hideBanner } from '../ui.js';
import { esc, average, formatRating, formatDate, pluralize } from '../utils.js';
import * as db from '../db.js';
import { scoreHTML } from '../components/rating.js';
import { coverInner } from '../components/cover.js';
import { countUp, pop } from '../motion.js';
import { THEMES, ACCENTS, getTheme, getAccent, setTheme, setAccent } from '../theme.js';
import { CHOICES, storedLanguage, setBookLanguage, deviceLanguage, nativeName, languageName } from '../lang.js';
import {
  FILE_MODES, getFileMode, setFileMode, lastFileBackup, exportToFile, listSnapshots,
  createSnapshot, restoreSnapshot, deleteSnapshot, saveFile, backupFileName,
} from '../backup.js';

const SNAPSHOT_LABELS = {
  auto: 'Daily',
  manual: 'Manual',
  'before-import': 'Before import',
  'before-restore': 'Before restore',
  'before-delete': 'Before delete all',
};

function timeAgo(iso) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}

function daysSince(iso) {
  if (!iso) return Infinity;
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
}

const countsText = (c) => `${pluralize(c.books || 0, 'book')} · ${pluralize(c.reads || 0, 'diary entry', 'diary entries')}`;

export async function render(root) {
  setTopbar({ title: 'Settings' });

  const [books, reads, sessions] = await Promise.all([db.getAll('books'), db.getAll('reads'), db.getAll('sessions')]);
  const read = books.filter((b) => b.status === 'read');
  const rated = books.filter((b) => b.rating !== null && b.rating !== undefined);
  const favorites = books.filter((b) => b.favorite).sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
  const lastBackup = lastFileBackup();
  const snapshots = await listSnapshots();
  const fileMode = getFileMode();
  const persisted = navigator.storage?.persisted ? await navigator.storage.persisted().catch(() => false) : false;

  root.innerHTML = `
    <div class="settings-cols">
    <section class="card">
      <h2 class="card-title">Your reading</h2>
      <div class="stats-grid">
        <div><span class="big" data-count>${read.length}</span><span class="label">Books read</span></div>
        <div><span class="big" data-count>${books.filter((b) => b.status === 'reading').length}</span><span class="label">Reading now</span></div>
        <div><span class="big" data-count>${books.filter((b) => b.status === 'want').length}</span><span class="label">Want to read</span></div>
        <div><span class="big" data-count>${reads.length}</span><span class="label">Diary entries</span></div>
        <div><span class="big" data-count>${sessions.length}</span><span class="label">Progress updates</span></div>
        <div><span class="big">${scoreHTML(average(rated.map((b) => b.rating)))}</span><span class="label">Avg rating</span></div>
      </div>
      <div class="btn-row stats-links">
        <a class="btn stats-link" href="#/stats">${icons.chart} Stats</a>
        <a class="btn stats-link" href="#/achievements">${icons.trophy} Achievements</a>
      </div>
      ${favorites.length ? `
        <h3 class="label fav-head">Favorites</h3>
        <div class="fav-strip">
          ${favorites.map((f) => `
            <a href="#/book/${f.id}" class="fav-item" title="${esc(f.title)}">
              <div class="cover">${coverInner(f, { size: 'sm' })}</div>
              <span>${f.rating !== null ? formatRating(f.rating) : ''}</span>
            </a>`).join('')}
        </div>` : ''}
    </section>

    <section class="card">
      <h2 class="card-title">Appearance</h2>
      <div class="field">
        <span class="label">Theme</span>
        <div class="segmented" id="theme" style="margin:0">
          ${Object.entries(THEMES).map(([k, v]) => `<button data-theme="${k}" class="${k === getTheme() ? 'active' : ''}">${v}</button>`).join('')}
        </div>
      </div>
      <div class="field" style="margin-bottom:0">
        <span class="label">Accent colour</span>
        <div class="swatches" id="accents">
          ${ACCENTS.map((c) => `<button class="swatch ${c.value === getAccent() ? 'active' : ''}" style="--c:${c.value}" data-accent="${c.value}" aria-label="${c.name}" title="${c.name}"></button>`).join('')}
        </div>
      </div>
    </section>

    <section class="card">
      <h2 class="card-title">${icons.book} Books</h2>
      <div class="field" style="margin-bottom:8px">
        <label for="book-lang">Language you read in</label>
        <select id="book-lang">
          <option value="auto">Automatic — ${esc(nativeName(deviceLanguage()))}</option>
          ${CHOICES.map((c) => `<option value="${c}" ${storedLanguage() === c ? 'selected' : ''}>${esc(nativeName(c))}${nativeName(c) !== languageName(c) ? ` — ${esc(languageName(c))}` : ''}</option>`).join('')}
        </select>
      </div>
      <p class="faint small" style="margin:0">Search, author and genre pages show the title and cover of an edition in this language when Open Library has one, e.g. “Harry Potter a kámen mudrců” for Czech. Each book's edition can also be changed on its page.</p>
    </section>

    <section class="card">
      <h2 class="card-title">${icons.shield} Backup</h2>
      <p class="muted small">
        Your library lives only on this device — book details come from Open Library, but nothing
        about what you read is sent anywhere. Backup files protect you if the browser's data is
        ever wiped or you switch phones.
      </p>
      <p class="small ${daysSince(lastBackup) > 7 && books.length ? 'warn' : 'faint'}">
        ${lastBackup ? `Last backup file: ${formatDate(lastBackup.slice(0, 10))} (${timeAgo(lastBackup)})` : 'No backup file saved yet.'}
      </p>
      <div class="btn-row">
        <button class="btn btn-primary" id="export">${icons.download} Save backup</button>
        <button class="btn" id="import">${icons.upload} Import</button>
      </div>
      <div class="field" style="margin-top:16px">
        <label for="file-mode">Daily backup file</label>
        <select id="file-mode">
          ${Object.entries(FILE_MODES).map(([k, v]) => `<option value="${k}" ${k === fileMode ? 'selected' : ''}>${v}</option>`).join('')}
        </select>
        <span class="faint small">
          Once every 24 hours the app saves a file to your Downloads (where the browser allows it),
          or shows a reminder you can tap to save it to Files / iCloud Drive / Google Drive.
          On iPhone, pick “Remind me” — Safari doesn't allow silent downloads.
        </span>
      </div>
      <input type="file" id="import-file" accept="application/json,.json" hidden>
      <p class="faint small storage-note">
        ${persisted ? `${icons.check} Persistent storage granted — the browser won't clear it automatically.` : 'Tip: install the app to your home screen so the browser keeps your data.'}
      </p>
    </section>

    <section class="card">
      <h2 class="card-title">${icons.upload} Import from Goodreads</h2>
      <p class="muted small">Bring over your shelves, ratings, reviews and read dates from a Goodreads library export (CSV).</p>
      <a class="btn btn-block" href="#/import/goodreads">Import Goodreads library</a>
    </section>

    <section class="card">
      <div class="card-head">
        <h2 class="card-title">${icons.clock} Automatic snapshots</h2>
        <button class="btn btn-sm" id="snap-now">${icons.plus} Now</button>
      </div>
      <p class="muted small">
        A copy of your library is kept inside the app every 24 hours (last 14 days), and before
        any import, restore or delete. Use these to undo mistakes.
      </p>
      ${snapshots.length ? `<ul class="snapshots">${snapshots.map((snap) => `
        <li data-snap="${snap.id}">
          <div class="snap-body">
            <div class="snap-title">${formatDate(snap.createdAt.slice(0, 10))} <span class="faint">${new Date(snap.createdAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}</span></div>
            <div class="faint small">${SNAPSHOT_LABELS[snap.reason] || esc(snap.reason)} · ${countsText(snap.counts)}</div>
          </div>
          <button class="icon-btn" data-snap-act="menu" aria-label="Snapshot options">${icons.more}</button>
        </li>`).join('')}</ul>` : '<p class="faint small">No snapshots yet — the first one is made automatically once you have something in your library.</p>'}
    </section>

    <section class="card">
      <h2 class="card-title">About</h2>
      <p class="muted small">
        Book details, covers and author pages come from
        <a class="link" href="https://openlibrary.org" target="_blank" rel="noopener">Open Library</a>,
        a free, open book catalogue run by the Internet Archive. If a book is missing, add it there or enter it manually.
      </p>
    </section>

    <section class="card">
      <h2 class="card-title">Danger zone</h2>
      <button class="btn btn-danger btn-block" id="wipe">${icons.trash} Delete all data</button>
    </section>

    </div>
    <p class="faint small center app-footer">Bookmarked · all data stays on this device</p>`;

  countUp(root);

  // ---------- Appearance ----------
  root.querySelector('#theme').addEventListener('click', (e) => {
    const b = e.target.closest('[data-theme]');
    if (!b) return;
    setTheme(b.dataset.theme);
    root.querySelectorAll('#theme button').forEach((x) => x.classList.toggle('active', x === b));
  });
  root.querySelector('#accents').addEventListener('click', (e) => {
    const b = e.target.closest('[data-accent]');
    if (!b) return;
    setAccent(b.dataset.accent);
    root.querySelectorAll('.swatch').forEach((x) => x.classList.toggle('active', x === b));
    pop(b);
  });

  root.querySelector('#book-lang').onchange = (e) => {
    setBookLanguage(e.target.value);
    sessionStorage.clear(); // cached lists were in the old language
    toast(`Books will be shown in ${languageName(e.target.value === 'auto' ? deviceLanguage() : e.target.value)} where possible`);
  };

  // ---------- Backup ----------
  root.querySelector('#export').onclick = async () => {
    try {
      await exportToFile();
      hideBanner();
      toast('Backup saved');
      render(root);
    } catch (err) {
      if (err.name !== 'AbortError') toast(`Export failed: ${err.message}`);
    }
  };

  root.querySelector('#file-mode').onchange = (e) => {
    setFileMode(e.target.value);
    toast(e.target.value === 'off' ? 'Daily backup file turned off' : 'Daily backup file updated');
  };

  // ---------- Snapshots ----------
  root.querySelector('#snap-now').onclick = async () => {
    const snap = await createSnapshot('manual');
    toast(snap ? 'Snapshot saved' : 'Nothing to back up yet');
    render(root);
  };

  root.querySelectorAll('[data-snap]').forEach((li) => {
    li.querySelector('[data-snap-act]').onclick = async () => {
      const snap = snapshots.find((x) => x.id === li.dataset.snap);
      const action = await openSheet((sheet, close) => {
        sheet.insertAdjacentHTML('beforeend', `
          <h2>Snapshot from ${formatDate(snap.createdAt.slice(0, 10))}</h2>
          <p class="sheet-sub">${countsText(snap.counts)}</p>
          <div class="menu">
            <button class="menu-item" data-a="restore">${icons.refresh}<span>Restore this snapshot</span></button>
            <button class="menu-item" data-a="file">${icons.download}<span>Save as backup file</span></button>
            <button class="menu-item danger" data-a="delete">${icons.trash}<span>Delete snapshot</span></button>
          </div>`);
        sheet.querySelectorAll('[data-a]').forEach((b) => { b.onclick = () => close(b.dataset.a); });
      });
      if (action === 'restore') {
        const ok = await confirmSheet({
          title: 'Restore this snapshot?',
          message: 'Your current library will be replaced. A snapshot of it is saved first, so you can switch back.',
          confirmLabel: 'Restore',
          danger: false,
        });
        if (!ok) return;
        await restoreSnapshot(snap.id);
        toast('Snapshot restored');
        render(root);
      } else if (action === 'file') {
        try {
          await saveFile(snap.data, backupFileName(snap.createdAt.slice(0, 10)));
        } catch (err) {
          if (err.name !== 'AbortError') toast(err.message);
        }
      } else if (action === 'delete') {
        await deleteSnapshot(snap.id);
        toast('Snapshot deleted');
        render(root);
      }
    };
  });

  const fileInput = root.querySelector('#import-file');
  root.querySelector('#import').onclick = () => fileInput.click();
  fileInput.onchange = async () => {
    const file = fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    let data;
    try {
      data = JSON.parse(await file.text());
      if (data.app !== db.APP_ID) throw new Error();
    } catch {
      toast('That file is not a Bookmarked backup');
      return;
    }
    const mode = await openSheet((sheet, close) => {
      sheet.insertAdjacentHTML('beforeend', `
        <h2>Import backup</h2>
        <p class="sheet-sub">
          ${countsText({ books: (data.books || []).length, reads: (data.reads || []).length })}
          ${data.exportedAt ? `· exported ${formatDate(data.exportedAt.slice(0, 10))}` : ''}
        </p>
        <div class="menu">
          <button class="menu-item" data-mode="merge">${icons.plus}<span><b>Merge</b><br><span class="faint small">Keep current data, add/update from the backup (newest edit wins)</span></span></button>
          <button class="menu-item danger" data-mode="replace">${icons.refresh}<span><b>Replace</b><br><span class="small">Delete everything here and restore the backup</span></span></button>
        </div>`);
      sheet.querySelectorAll('[data-mode]').forEach((b) => { b.onclick = () => close(b.dataset.mode); });
    });
    if (!mode) return;
    try {
      await createSnapshot('before-import');
      const counts = await db.importAll(data, { replace: mode === 'replace' });
      toast(`Imported ${pluralize(counts.books, 'book')} and ${pluralize(counts.reads, 'diary entry', 'diary entries')}`);
      render(root);
    } catch (err) {
      toast(err.message);
    }
  };

  // ---------- Wipe ----------
  root.querySelector('#wipe').onclick = async () => {
    const ok = await confirmSheet({
      title: 'Delete all data?',
      message: 'Every book, rating, review, quote, progress update and diary entry on this device will be removed. A snapshot is kept under “Automatic snapshots” in case you change your mind.',
      confirmLabel: 'Delete everything',
    });
    if (!ok) return;
    await createSnapshot('before-delete');
    await db.clearAll();
    try { localStorage.removeItem('reading-goals'); } catch { /* ignore */ }
    toast('All data deleted');
    render(root);
  };
}
