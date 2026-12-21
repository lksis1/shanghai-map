// Pale OpenStreetMap style, with tiles and fonts kept on the phone.
import { get, set } from './store.js';
import { tilesIn } from './geo.js';
const HOST = 'https://tiles.openfreemap.org', CACHE = 'shanghai-tiles-v1';
let template;
const tileUrl = async () => template ||= (async () => {
  try {
    const r = await fetch(HOST + '/planet'); if (!r.ok) throw Error('tile index ' + r.status);
    const t = (await r.json()).tiles[0]; set('template', t).catch(() => {}); return t;
  } catch (e) { template = null; const t = await get('template'); if (t) return t; throw e; }
})();

// Tiles are stored by position, not by the server's weekly version, so saved ones stay usable.
export async function tile(z, x, y, signal) {
  const c = await caches.open(CACHE), key = `${HOST}/saved/${z}/${x}/${y}`, hit = await c.match(key);
  if (hit) return hit.arrayBuffer();
  const url = (await tileUrl()).replace('{z}', z).replace('{x}', x).replace('{y}', y);
  const r = await fetch(url, { signal });
  if (!r.ok && r.status !== 404) throw Error('tile ' + r.status);
  const b = r.status === 200 ? await r.arrayBuffer() : new ArrayBuffer(0);
  await c.put(key, new Response(b.slice(0))).catch(() => {});
  return b;
}
async function font(stack, range) {
  const url = `${HOST}/fonts/${encodeURIComponent(stack)}/${range}.pbf`, c = await caches.open(CACHE), hit = await c.match(url);
  if (hit) return hit.arrayBuffer();
  const r = await fetch(url); if (!r.ok) throw Error('font ' + r.status);
  await c.put(url, r.clone()).catch(() => {});
  return r.arrayBuffer();
}
export async function protocol({ url }, abort) {
  const [kind, a, b, c] = url.replace('sh://', '').split('/');
  if (kind === 'tile') return { data: await tile(a, b, c, abort?.signal) };
  // A missing font range must not blank the whole tile.
  return { data: await font(decodeURIComponent(a), b).catch(() => new ArrayBuffer(0)) };
}

const CITY = [120.85, 30.67, 122.0, 31.88], CENTRE = [121.30, 31.10, 121.65, 31.35];
export const offlineTiles = () => {
  const o = [];
  for (let z = 0; z <= 14; z++) o.push(...tilesIn(z <= 12 ? CITY : CENTRE, z));
  return o;
};
export async function saveOffline(progress) {
  const list = offlineTiles(), total = list.length; let done = 0, failed = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let t; t = list.pop();) {
      try { await tile(...t); } catch { try { await tile(...t); } catch { failed++; } }
      progress(++done / total);
    }
  }));
  for (const f of ['Noto Sans Regular', 'Noto Sans Bold']) for (const r of ['0-255', '256-511', '8192-8447']) await font(f, r).catch(() => failed++);
  return failed;
}

const name = ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']];
const line = (id, classes, color, w, minzoom = 0) => ({ id, type: 'line', source: 'osm', 'source-layer': 'transportation', minzoom,
  filter: ['in', ['get', 'class'], ['literal', classes]], layout: { 'line-cap': 'round', 'line-join': 'round' },
  paint: { 'line-color': color, 'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 9, w * .25, 14, w, 18, w * 5] } });
const text = (id, layer, filter, size, color, extra = {}, minzoom = 0) => ({ id, type: 'symbol', source: 'osm', 'source-layer': layer, minzoom, filter,
  layout: { 'text-field': name, 'text-font': ['Noto Sans Regular'], 'text-size': size, 'text-max-width': 8, ...extra },
  paint: { 'text-color': color, 'text-halo-color': '#f6f3edd9', 'text-halo-width': 1.4 } });
const cls = (...c) => ['in', ['get', 'class'], ['literal', c]];
export const style = {
  version: 8, glyphs: 'sh://font/{fontstack}/{range}',
  sources: { osm: { type: 'vector', tiles: ['sh://tile/{z}/{x}/{y}'], minzoom: 0, maxzoom: 14,
    attribution: '<a href="https://openfreemap.org">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/">OpenMapTiles</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' } },
  layers: [
    { id: 'bg', type: 'background', paint: { 'background-color': '#efebe4' } },
    { id: 'green', type: 'fill', source: 'osm', 'source-layer': 'landcover', filter: cls('grass', 'wood'), paint: { 'fill-color': '#e7e3d8' } },
    { id: 'park', type: 'fill', source: 'osm', 'source-layer': 'park', paint: { 'fill-color': '#e1ddd0' } },
    { id: 'water', type: 'fill', source: 'osm', 'source-layer': 'water', paint: { 'fill-color': '#d0d2d1' } },
    { id: 'stream', type: 'line', source: 'osm', 'source-layer': 'waterway', paint: { 'line-color': '#d0d2d1', 'line-width': 1.2 } },
    { id: 'building', type: 'fill', source: 'osm', 'source-layer': 'building', minzoom: 14, paint: { 'fill-color': '#e6e0d6' } },
    line('small', ['minor', 'service'], '#faf8f4', 2.4, 12), line('mid', ['tertiary', 'secondary'], '#faf8f4', 4, 10),
    line('big', ['primary', 'trunk', 'motorway'], '#ddd4c6', 5.5),
    { id: 'rail', type: 'line', source: 'osm', 'source-layer': 'transportation', minzoom: 11, filter: cls('rail', 'transit'), paint: { 'line-color': '#c6bfb3', 'line-width': 1, 'line-dasharray': [3, 2] } },
    text('street', 'transportation_name', ['has', 'name'], 12, '#8c8478', { 'symbol-placement': 'line' }, 14),
    text('river', 'water_name', ['has', 'name'], 12, '#838788'),
    text('station', 'poi', cls('railway'), 12, '#756d62', {}, 13),
    text('suburb', 'place', cls('suburb', 'quarter', 'neighbourhood', 'town'), 13, '#6f675c', {}, 11),
    text('city', 'place', cls('city'), 17, '#453f37', { 'text-font': ['Noto Sans Bold'] })
  ]
};
