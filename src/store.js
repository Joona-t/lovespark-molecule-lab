// Compounds looked up on PubChem, kept in this browser's IndexedDB so they open offline next time.
// Nothing here ever leaves the device. If storage is blocked (private windows), a Map keeps them for the visit.
const memory = new Map();
let dbp = null;

function db() {
  if (dbp) return dbp;
  dbp = new Promise(resolve => {
    try {
      const req = indexedDB.open('molecule-lab', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('compounds', { keyPath: 'key' });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch { resolve(null); }
  });
  return dbp;
}

function run(mode, work) {
  return db().then(d => {
    if (!d) return undefined;
    return new Promise(resolve => {
      const tx = d.transaction('compounds', mode), req = work(tx.objectStore('compounds'));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(undefined);
    });
  });
}

export async function get(key) { return memory.get(key) || (await run('readonly', s => s.get(key))) || null; }

export async function put(key, name, model) {
  const row = { key, name, model, saved: Date.now() };
  memory.set(key, row);
  await run('readwrite', s => s.put(row));
}

/** Compound names as typed, newest first. */
export async function names() {
  const rows = (await run('readonly', s => s.getAll())) || [...memory.values()];
  return rows.filter(r => !/^f\d*:/.test(r.key)).sort((a, b) => b.saved - a.saved).map(r => r.name);   // f:, f2: rows are formula search results
}

export async function clear() { memory.clear(); await run('readwrite', s => s.clear()); }
