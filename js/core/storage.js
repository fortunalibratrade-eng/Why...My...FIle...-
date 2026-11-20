/** IndexedDB — hanya dipakai bila pengguna mengaktifkan "Simpan workspace di perangkat". */
const DB = 'myfile';
const STORE = 'files';

function open() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in globalThis)) return reject(new Error('IndexedDB tidak tersedia'));
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

async function run(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    let req;
    try { req = fn(t.objectStore(STORE)); } catch (e) { db.close(); return reject(e); }
    t.oncomplete = () => { db.close(); resolve(req?.result); };
    t.onerror = () => { db.close(); reject(t.error); };
    t.onabort = () => { db.close(); reject(t.error || new Error('Transaksi dibatalkan')); };
  });
}

export const idbPut = (rec) => run('readwrite', (s) => s.put(rec));
export const idbDelete = (id) => run('readwrite', (s) => s.delete(id));
export const idbClear = () => run('readwrite', (s) => s.clear());
export const idbAll = () => run('readonly', (s) => s.getAll());

export async function storageEstimate() {
  try { const e = await navigator.storage?.estimate?.(); return e ? { usage: e.usage || 0, quota: e.quota || 0 } : null; }
  catch { return null; }
}
export async function requestPersistent() {
  try { return await navigator.storage?.persist?.(); } catch { return false; }
}
