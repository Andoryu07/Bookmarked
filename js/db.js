// Local persistence on top of IndexedDB. Everything lives on the device.
//
// Stores:
//  books    – every book in the library (status, rating, review, progress…)
//  reads    – the reading diary: one entry per finished (or abandoned) read
//  sessions – reading progress updates ("read pages 40–75 today")
//  backups  – automatic snapshots of the stores above (see backup.js)

const DB_NAME = 'bookmarked';
const DB_VERSION = 1;
export const STORES = ['books', 'reads', 'sessions'];
export const APP_ID = 'bookmarked';

let dbPromise = null;

function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('books')) db.createObjectStore('books', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('reads')) {
        const reads = db.createObjectStore('reads', { keyPath: 'id' });
        reads.createIndex('date', 'date');
        reads.createIndex('bookId', 'bookId');
      }
      if (!db.objectStoreNames.contains('sessions')) {
        const sessions = db.createObjectStore('sessions', { keyPath: 'id' });
        sessions.createIndex('date', 'date');
        sessions.createIndex('bookId', 'bookId');
      }
      if (!db.objectStoreNames.contains('backups')) db.createObjectStore('backups', { keyPath: 'id' });
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close(); // let a newer version of the app upgrade
      resolve(db);
    };
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function promisify(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx(store, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    let result;
    Promise.resolve(fn(t.objectStore(store), t)).then((r) => { result = r; });
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

export const getAll = (store) => tx(store, 'readonly', (s) => promisify(s.getAll()));
export const get = (store, id) => tx(store, 'readonly', (s) => promisify(s.get(id)));

export function del(store, id) {
  return tx(store, 'readwrite', (s) => promisify(s.delete(id))).then(() => {
    window.dispatchEvent(new CustomEvent('db-saved', { detail: { store, id, deleted: true } }));
  });
}

export function put(store, record) {
  record.updatedAt = new Date().toISOString();
  if (!record.addedAt) record.addedAt = record.updatedAt;
  const wasPreview = Boolean(record.preview);
  delete record.preview; // an unsaved preview becomes a real library item
  return tx(store, 'readwrite', (s) => promisify(s.put(record))).then(() => {
    window.dispatchEvent(new CustomEvent('db-saved', { detail: { store, record, wasPreview } }));
    return record;
  });
}

/** Store a record as-is, without touching its timestamps. */
export function putRaw(store, record) {
  return tx(store, 'readwrite', (s) => promisify(s.put(record))).then(() => record);
}

/** Store many records in one transaction (imports). Timestamps are kept as given. */
export function putMany(store, records) {
  return tx(store, 'readwrite', (s) => { records.forEach((r) => s.put(r)); }).then(() => {
    window.dispatchEvent(new CustomEvent('db-saved', { detail: { store, many: records.length } }));
  });
}

export function getByIndex(store, index, value) {
  return tx(store, 'readonly', (s) => promisify(s.index(index).getAll(value)));
}

/** Delete a book together with its diary entries and reading sessions. */
export async function deleteBook(id) {
  for (const store of ['reads', 'sessions']) {
    const list = await getByIndex(store, 'bookId', id);
    await tx(store, 'readwrite', (s) => list.forEach((e) => s.delete(e.id)));
  }
  await del('books', id);
}

/** Find a stored book by its external source id (e.g. "ol:OL82563W"). */
export async function findBySource(sourceId) {
  if (!sourceId) return null;
  const all = await getAll('books');
  return all.find((x) => x.sourceId === sourceId) || null;
}

// ---------- Backup ----------

export async function exportAll() {
  const data = { app: APP_ID, version: 1, exportedAt: new Date().toISOString() };
  for (const store of STORES) data[store] = await getAll(store);
  try { data.goals = JSON.parse(localStorage.getItem('reading-goals')) || {}; } catch { data.goals = {}; }
  return data;
}

/**
 * Import a backup. `replace` wipes current data first; otherwise records are
 * merged and the most recently updated copy of each record wins.
 */
export async function importAll(data, { replace = false } = {}) {
  if (!data || data.app !== APP_ID) throw new Error('This is not a Bookmarked backup file.');
  const counts = {};
  for (const store of STORES) {
    const incoming = Array.isArray(data[store]) ? data[store] : [];
    const existing = replace ? new Map() : new Map((await getAll(store)).map((r) => [r.id, r]));
    await tx(store, 'readwrite', (s) => {
      if (replace) s.clear();
      let n = 0;
      for (const rec of incoming) {
        if (!rec || !rec.id) continue;
        const cur = existing.get(rec.id);
        if (cur && (cur.updatedAt || '') > (rec.updatedAt || '')) continue;
        s.put(rec);
        n++;
      }
      counts[store] = n;
    });
  }
  if (data.goals && typeof data.goals === 'object') {
    let goals = {};
    try { goals = replace ? {} : JSON.parse(localStorage.getItem('reading-goals')) || {}; } catch { /* ignore */ }
    try { localStorage.setItem('reading-goals', JSON.stringify({ ...goals, ...data.goals })); } catch { /* ignore */ }
  }
  window.dispatchEvent(new CustomEvent('db-saved', { detail: { store: '*' } }));
  return counts;
}

export async function clearAll() {
  for (const store of STORES) await tx(store, 'readwrite', (s) => s.clear());
}

/** Ask the browser not to evict our data under storage pressure. */
export async function requestPersistence() {
  if (navigator.storage && navigator.storage.persist) {
    try {
      if (await navigator.storage.persisted()) return true;
      return await navigator.storage.persist();
    } catch {
      return false;
    }
  }
  return false;
}
