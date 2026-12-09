/* Lapisan penyimpanan.
   - localStorage  : preferensi ringan (lokasi, parameter hisab, tema, font, bookmark, favorit).
   - IndexedDB     : cache besar (114 surah, tafsir, daftar doa, blob audio adzan).
   Jika IndexedDB tidak tersedia (mode privat tertentu), data disimpan di memori sesi. */

const PREFIX = 'rf:';
const DB_NAME = 'rumah-falak';
const DB_VER = 1;
const memFallback = { cache: new Map(), blobs: new Map() };
let dbPromise = null;
let idbOk = true;

export const prefs = {
  get(key, fallback = null) {
    try {
      const raw = localStorage.getItem(PREFIX + key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); return true; }
    catch { return false; }
  },
  remove(key) { try { localStorage.removeItem(PREFIX + key); } catch { /* abaikan */ } }
};

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in self)) { idbOk = false; return reject(new Error('no-idb')); }
    const req = indexedDB.open(DB_NAME, DB_VER);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('cache')) db.createObjectStore('cache');
      if (!db.objectStoreNames.contains('blobs')) db.createObjectStore('blobs');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { idbOk = false; reject(req.error); };
  });
  return dbPromise;
}

function tx(store, mode, fn) {
  return openDb().then(db => new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => resolve(req ? req.result : undefined);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  }));
}

export async function idbGet(store, key) {
  try { return (await tx(store, 'readonly', s => s.get(key))) ?? null; }
  catch { return memFallback[store]?.get(key) ?? null; }
}
export async function idbSet(store, key, value) {
  try { await tx(store, 'readwrite', s => s.put(value, key)); }
  catch { memFallback[store]?.set(key, value); }
}
export async function idbDel(store, key) {
  try { await tx(store, 'readwrite', s => s.delete(key)); }
  catch { memFallback[store]?.delete(key); }
}
export const isIdbAvailable = () => idbOk;

/* Cache dengan kedaluwarsa (ms). Data mentah disimpan apa adanya. */
export async function cacheGet(key, maxAgeMs = Infinity) {
  const hit = await idbGet('cache', key);
  if (!hit) return null;
  if (Date.now() - hit.at > maxAgeMs) return null;
  return hit.data;
}
export function cacheSet(key, data) {
  return idbSet('cache', key, { at: Date.now(), data });
}
