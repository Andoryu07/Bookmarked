// Goodreads import: pick the CSV export, check what's in it, then import
// (optionally matching each book on Open Library for covers and genres).

import { setTopbar, icons, toast } from '../ui.js';
import { esc, pluralize } from '../utils.js';
import * as db from '../db.js';
import { parseGoodreads, summarizeRows, importRows } from '../goodreads.js';
import { createSnapshot } from '../backup.js';

export async function render(root, source) {
  setTopbar({ title: 'Import from Goodreads', back: true });
  if (source !== 'goodreads') {
    root.innerHTML = '<p class="hint">Unknown import source.</p>';
    return undefined;
  }
  const controller = new AbortController();

  root.innerHTML = `
    <div class="narrow">
      <section class="card">
        <h2 class="card-title">1. Export from Goodreads</h2>
        <ol class="steps small muted">
          <li>On the Goodreads website, open <b>My Books</b>.</li>
          <li>In the left column, choose <b>Import and export</b>.</li>
          <li>Tap <b>Export Library</b> and wait for the link to <b>goodreads_library_export.csv</b>.</li>
          <li>Download the file, then choose it below.</li>
        </ol>
        <a class="link small" href="https://www.goodreads.com/review/import" target="_blank" rel="noopener">Open the Goodreads export page</a>
      </section>
      <section class="card" id="gr-pick">
        <h2 class="card-title">2. Choose the file</h2>
        <button class="btn btn-primary btn-block" id="gr-choose">${icons.upload} Choose CSV file</button>
        <input type="file" id="gr-file" accept=".csv,text/csv" hidden>
      </section>
      <div id="gr-step"></div>
    </div>`;

  const step = root.querySelector('#gr-step');
  const input = root.querySelector('#gr-file');
  root.querySelector('#gr-choose').onclick = () => input.click();

  input.onchange = async () => {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    let rows;
    try {
      rows = parseGoodreads(await file.text());
    } catch (err) {
      step.innerHTML = `<p class="hint error">${esc(err.message)}</p>`;
      return;
    }
    if (!rows.length) {
      step.innerHTML = '<p class="hint error">The file has no books in it.</p>';
      return;
    }
    showSummary(rows);
  };

  function showSummary(rows) {
    const s = summarizeRows(rows);
    step.innerHTML = `
      <section class="card">
        <h2 class="card-title">3. Import ${pluralize(s.total, 'book')}</h2>
        <div class="import-counts">
          <div><b>${s.read}</b><span>Read</span></div>
          <div><b>${s.reading}</b><span>Reading</span></div>
          <div><b>${s.want}</b><span>To read</span></div>
          ${s.dnf ? `<div><b>${s.dnf}</b><span>Did not finish</span></div>` : ''}
        </div>
        <p class="faint small">${pluralize(s.rated, 'rating')} · ${pluralize(s.reviews, 'review')} · ${pluralize(s.dated, 'read date')}. Ratings are doubled to the 1–10 scale. Your other shelves become tags.</p>
        <label class="check"><input type="checkbox" id="gr-lookup" checked> Match books on Open Library for covers, genres and author pages</label>
        <p class="faint small">Matching takes about ${Math.max(1, Math.round(s.total / 8 / 60))} min for ${s.total} books and needs an internet connection. Books that can't be matched are kept with their Goodreads details.</p>
        <button class="btn btn-primary btn-block" id="gr-go">Import</button>
      </section>`;
    step.querySelector('#gr-go').onclick = () => run(rows, step.querySelector('#gr-lookup').checked);
  }

  async function run(rows, lookup) {
    root.querySelector('#gr-pick').hidden = true;
    step.innerHTML = `
      <section class="card">
        <h2 class="card-title">Importing…</h2>
        <div class="goal-bar"><i id="gr-bar" style="width:0%"></i></div>
        <p class="faint small" id="gr-status">Starting…</p>
        <button class="btn btn-block" id="gr-stop">Stop</button>
      </section>`;
    const bar = step.querySelector('#gr-bar');
    const status = step.querySelector('#gr-status');
    step.querySelector('#gr-stop').onclick = () => { controller.abort(); status.textContent = 'Stopping…'; };

    await createSnapshot('before-import');
    const [existing, existingReads] = await Promise.all([db.getAll('books'), db.getAll('reads')]);
    let out;
    try {
      out = await importRows(rows, {
        existing,
        existingReads,
        lookup: lookup && navigator.onLine,
        signal: controller.signal,
        onProgress: (n, total) => {
          bar.style.width = `${(n / total) * 100}%`;
          status.textContent = `${lookup ? 'Matching' : 'Reading'} ${n} of ${total}…`;
        },
      });
    } catch (err) {
      status.textContent = err.message;
      return;
    }
    await db.putMany('books', out.books);
    if (out.reads.length) await db.putMany('reads', out.reads);
    const r = out.result;
    const stopped = controller.signal.aborted;
    step.innerHTML = `
      <section class="card import-finished">
        <div class="import-done">${icons.check}</div>
        <h2 class="card-title">${stopped ? 'Import stopped' : 'Import finished'}</h2>
        <div class="import-counts">
          <div><b>${r.added}</b><span>Added</span></div>
          <div><b>${r.updated}</b><span>Updated</span></div>
          <div><b>${r.entries}</b><span>Diary entries</span></div>
        </div>
        ${r.unmatched ? `<p class="faint small">${pluralize(r.unmatched, 'book')} couldn't be matched on Open Library and ${r.unmatched === 1 ? 'was' : 'were'} added with the Goodreads details.</p>` : ''}
        ${stopped ? `<p class="faint small">${pluralize(rows.length - out.books.length, 'book')} weren't imported. Run the import again to add them — books already imported are just updated.</p>` : ''}
        <p class="faint small">A snapshot from before the import is in Settings if you want to undo it.</p>
        <a class="btn btn-primary btn-block" href="#/library">Go to library</a>
      </section>`;
    toast(`Imported ${pluralize(r.added + r.updated, 'book')}`);
  }

  return () => controller.abort();
}
