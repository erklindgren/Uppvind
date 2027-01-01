// A small private database in the visitor's own browser (IndexedDB).
// Falls back to localStorage where IndexedDB is blocked.
let opening;
const open = () =>
  (opening ??= new Promise((ok, no) => {
    const r = indexedDB.open('uppvind', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
    r.onblocked = () => no(new Error('blocked'));
  }));

async function run(mode, fn) {
  const db = await open();
  return new Promise((ok, no) => {
    const tx = db.transaction('kv', mode);
    const req = fn(tx.objectStore('kv'));
    tx.oncomplete = () => ok(req.result);
    tx.onerror = tx.onabort = () => no(tx.error);
  });
}

export async function read(key) {
  try {
    const v = await run('readonly', (s) => s.get(key));
    if (v !== undefined) return v;
  } catch {}
  try {
    return JSON.parse(localStorage.getItem(key)) ?? undefined;
  } catch {}
}

export async function write(key, value) {
  const copy = JSON.parse(JSON.stringify(value));
  try {
    await run('readwrite', (s) => s.put(copy, key));
    try {
      localStorage.removeItem(key);
    } catch {}
  } catch {
    try {
      localStorage.setItem(key, JSON.stringify(copy));
    } catch {}
  }
}

/* ---------- photos and sketches ---------- */
// Kept apart from the loops so saving stays quick. { type, data: ArrayBuffer, lines? }
const MEDIA = 'media:';
export const putMedia = (id, v) => run('readwrite', (s) => s.put(v, MEDIA + id));
export async function getMedia(id) {
  try {
    return await run('readonly', (s) => s.get(MEDIA + id));
  } catch {}
}
// Clears pictures nothing points to any more.
export async function tidyMedia(keep) {
  try {
    const all = await run('readonly', (s) => s.getAllKeys());
    for (const k of all)
      if (String(k).startsWith(MEDIA) && !keep.has(String(k).slice(MEDIA.length)))
        await run('readwrite', (s) => s.delete(k));
  } catch {}
}
