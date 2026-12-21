// Everything the user saves lives in IndexedDB on this device.
let db;
const open = () => db ||= new Promise((ok, no) => {
  const r = indexedDB.open('our-shanghai', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('pins', { keyPath: 'id' }); };
  r.onsuccess = () => ok(r.result); r.onerror = () => { db = null; no(r.error); };
});
const run = async (store, mode, fn) => {
  const t = (await open()).transaction(store, mode), r = fn(t.objectStore(store));
  return new Promise((ok, no) => { t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); });
};
export const get = k => run('kv', 'readonly', s => s.get(k));
export const set = (k, v) => run('kv', 'readwrite', s => s.put(v, k));
export const allPins = () => run('pins', 'readonly', s => s.getAll());
export const putPin = p => run('pins', 'readwrite', s => s.put(p));
export const dropPin = id => run('pins', 'readwrite', s => s.delete(id));
// One transaction, so a failed restore leaves nothing half-written.
export const restore = async (pins, areas) => {
  const t = (await open()).transaction(['pins', 'kv'], 'readwrite');
  pins.forEach(p => t.objectStore('pins').put(p)); t.objectStore('kv').put(areas, 'areas');
  return new Promise((ok, no) => { t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error); });
};
