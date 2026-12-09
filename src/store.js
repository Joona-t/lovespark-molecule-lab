// Compounds looked up on PubChem, kept in this browser's IndexedDB so they open offline next time.
// Nothing here ever leaves the device. If storage is blocked (private windows), a Map keeps them for the visit.
// Every row carries the schema it was written with. Rows of any other schema (including the f: formula lists of
// 0.1.0, BUG-016) are deleted when the store opens, and a row that fails its check on reading is deleted, not shown.
export const SCHEMA = 3;                                            // 3: models carry isotope labels and unpaired electrons (0.2.0)
const memory = new Map();
let dbp = null;

function db() {
  if (dbp) return dbp;
  dbp = new Promise(resolve => {
    try {
      const req = indexedDB.open('molecule-lab', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('compounds', { keyPath: 'key' });
      req.onsuccess = () => sweep(req.result).then(() => resolve(req.result), () => resolve(req.result));
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch { resolve(null); }
  });
  return dbp;
}

/** Delete every row written under another schema. Resolves when the deletions are committed. */
function sweep(d) {
  return new Promise(resolve => {
    try {
      const tx = d.transaction('compounds', 'readwrite'), req = tx.objectStore('compounds').openCursor();
      req.onsuccess = () => { const c = req.result; if (!c) return; if (c.value?.v !== SCHEMA) c.delete(); c.continue(); };
      tx.oncomplete = tx.onerror = tx.onabort = () => resolve();
    } catch { resolve(); }
  });
}

function run(mode, work) {
  return db().then(d => {
    if (!d) return undefined;
    return new Promise(resolve => {
      try {
        const tx = d.transaction('compounds', mode), req = work(tx.objectStore('compounds'));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(undefined);
      } catch { resolve(undefined); }
    });
  });
}

/**
 * The row stored under key, or null. check(model) must throw on a model that cannot be used: such a row, or one
 * written under another schema, is deleted and null is returned.
 */
export async function get(key, check) {
  const row = memory.get(key) || (await run('readonly', s => s.get(key))) || null;
  if (!row) return null;
  try {
    if (row.v !== SCHEMA || typeof row.name !== 'string') throw new Error('old or broken row');
    check(row.model);
    return row;
  } catch (err) {
    console.warn(`A stored lookup could not be used and was removed (${key}):`, err.message);
    await remove(key);
    return null;
  }
}

export async function put(key, name, model) {
  const row = { key, name, model, saved: Date.now(), v: SCHEMA };
  memory.set(key, row);
  await run('readwrite', s => s.put(row));
}

async function remove(key) { memory.delete(key); await run('readwrite', s => s.delete(key)); }

async function rows() { return ((await run('readonly', s => s.getAll())) || [...memory.values()]).filter(r => r?.v === SCHEMA); }

/** The compounds kept, newest first: { key, name } (f3: rows are formula search results, not compounds). A record opened
 * from a link is kept under cid:<n> with PubChem's title for it as its name, never under the name the link gave. */
export async function entries() {
  // A record opened from a link (cid:<n>) is not listed when a typed lookup already holds the same record (BUG-097): a typed
  // "dimethyl ether" and the link's "Dimethyl Ether" (cid:8254) were one compound shown twice. Typed names are all kept,
  // synonyms too ("ethanol" and "ethyl alcohol" are both something the person typed)
  const kept = (await rows()).filter(r => !/^f\d*:/.test(r.key));
  const typed = new Set(kept.filter(r => !r.key.startsWith('cid:')).map(r => r.model?.cid).filter(c => c != null));
  return kept.filter(r => !(r.key.startsWith('cid:') && typed.has(r.model?.cid))).sort((a, b) => b.saved - a.saved)
    .map(r => ({ key: r.key, name: r.name }));
}
/** Compound names, newest first. */
export async function names() { return (await entries()).map(r => r.name); }

/** How many rows are kept, of both kinds: compounds and formula search results. */
export async function count() { return (await rows()).length; }

export async function clear() { memory.clear(); await run('readwrite', s => s.clear()); }
