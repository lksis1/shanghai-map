// Everything the user saves lives in IndexedDB on this device.
let db;
const open = () => db ||= new Promise((ok, no) => {
  const r = indexedDB.open('our-shanghai', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('pins', { keyPath: 'id' }); };
  r.onsuccess = () => ok(r.result); r.onerror = () => { db = null; no(r.error); };
});
const run = async (store, mode, fn) => {
  const t = (await open()).transaction(store, mode), r = fn(typeof store === 'string' ? t.objectStore(store) : t);
  return new Promise((ok, no) => { t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); });
};
export const get = k => run('kv', 'readonly', s => s.get(k));
export const set = (k, v) => run('kv', 'readwrite', s => { if (k === 'areas') s.put(Date.now(), 'changed'); return s.put(v, k); });
// 'changed' marks the last edit to pins or areas, so the app knows when a backup is due.
const edit = fn => run(['pins', 'kv'], 'readwrite', fn);
export const allPins = () => run('pins', 'readonly', s => s.getAll());
export const putPin = p => edit(t => { t.objectStore('kv').put(Date.now(), 'changed'); return t.objectStore('pins').put(p); });
export const dropPin = id => edit(t => { t.objectStore('kv').put(Date.now(), 'changed'); return t.objectStore('pins').delete(id); });
// One transaction, so a failed restore leaves nothing half-written.
export const restore = async (pins, areas) => {
  const t = (await open()).transaction(['pins', 'kv'], 'readwrite');
  pins.forEach(p => t.objectStore('pins').put(p)); t.objectStore('kv').put(areas, 'areas');
  return new Promise((ok, no) => { t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error); });
};
