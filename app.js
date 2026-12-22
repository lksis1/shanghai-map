import * as db from './store.js';
import { inArea, bounds, toFeatures, fromNominatim } from './geo.js';
import { english } from './names.js';
import { makePicture } from './picture.js';
import { createMetro } from './metro-ui.js';
import { style, protocol, saveOffline } from './basemap.js';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const COLORS = [['Blush', '#e6b9ab'], ['Apricot', '#ecc9a0'], ['Sand', '#ddd0a4'], ['Sage', '#b9cbb0'], ['Mist', '#aec6d1'], ['Lilac', '#c6b8d4'], ['Rose', '#dfb3c1']];
// Areas coloured in the first, stronger palette move to their lighter neighbour.
const LIGHTER = { '#e4705a': '#e6b9ab', '#dda033': '#ecc9a0', '#3f9d80': '#b9cbb0', '#4a90c2': '#aec6d1', '#9468ad': '#c6b8d4', '#d6628b': '#dfb3c1' };
const lighten = a => ({ ...a, color: LIGHTER[a.color] || a.color });
// A deeper tone of the same colour, so light areas keep a readable outline.
const edge = c => '#' + [1, 3, 5].map(i => Math.round(parseInt(c.slice(i, i + 2), 16) * .74).toString(16).padStart(2, '0')).join('');
const BOX = '120.85,31.88,122.0,30.67';

let toastT;
const toast = m => { $('toast').textContent = m; $('toast').classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('on'), 3800); };
const saved = p => p.catch(() => toast('Could not save. Your device may be out of space.'));

let outlines = [], areas = [], pins = [], level = 6, color = COLORS[0][1], outlineOnly = false, current = null, panel = null;
const markers = new Map();
const byId = id => outlines.find(f => f.properties.id === id);

// ---------- map ----------
let map, ready = false;
try {
  maplibregl.addProtocol('sh', protocol);
  map = new maplibregl.Map({ container: 'map', style, center: [121.472, 31.222], zoom: 11, minZoom: 7, maxZoom: 18,
    dragRotate: false, pitchWithRotate: false, attributionControl: false, localIdeographFontFamily: '"PingFang SC","Noto Sans CJK SC",sans-serif' });
} catch { map = null; } // pins, areas and backup still work without the map
if (map) {
  map.touchZoomRotate.disableRotation();
  map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
  map.on('load', () => {
    const empty = { type: 'FeatureCollection', features: [] };
    map.addSource('grid', { type: 'geojson', data: empty }); map.addSource('chosen', { type: 'geojson', data: empty });
    map.addLayer({ id: 'chosen-fill', type: 'fill', source: 'chosen', filter: ['!', ['get', 'outline']], paint: { 'fill-color': ['get', 'color'], 'fill-opacity': .5 } }, 'street');
    map.addLayer({ id: 'grid-line', type: 'line', source: 'grid', paint: { 'line-color': '#aaa195', 'line-width': 1, 'line-dasharray': [2, 2] } }, 'street');
    map.addLayer({ id: 'chosen-line', type: 'line', source: 'chosen', layout: { 'line-join': 'round' }, paint: { 'line-color': ['get', 'edge'], 'line-width': 2.5 } }, 'street');
    ready = true; drawAreas(); metro.addLayers();
  });
  map.on('click', e => {
    if (clean()) return hideMenu(false);
    $('results').hidden = true; $('q').blur();
    if (panel === 'areas') tapArea([e.lngLat.lng, e.lngLat.lat]);
    if (panel === 'metro') metro.tap(e);
  });
  // Press and hold adds a pin. Phones get a timer; a mouse uses right-click.
  let hold; const cancel = () => clearTimeout(hold);
  map.on('touchstart', e => { cancel(); if (e.points.length === 1 && !e.originalEvent.target.closest?.('.pin')) hold = setTimeout(() => addPin(e.lngLat.lng, e.lngLat.lat), 600); });
  for (const n of ['touchend', 'touchcancel', 'dragstart', 'zoomstart']) map.on(n, cancel);
  map.on('contextmenu', e => { if (e.originalEvent.pointerType !== 'touch' && !matchMedia('(pointer:coarse)').matches) addPin(e.lngLat.lng, e.lngLat.lat); });
} else toast(window.maplibregl ? 'This browser cannot draw the map. Try Safari or Chrome.' : 'The map could not load. Connect to the internet and open the app again.');
// Space the open panel leaves for the map: beside it on wide screens, above it on upright ones.
const room = () => {
  const r = document.querySelector('.panel:not([hidden])')?.getBoundingClientRect(), side = matchMedia('(min-width:600px) and (orientation:landscape)').matches;
  return side ? { top: 40, right: 40, bottom: 40, left: (r ? r.right : 0) + 40 } : { top: 90, right: 36, left: 36, bottom: r ? innerHeight - r.top + 24 : 90 };
};
const shift = () => { const p = room(); return [(p.left - p.right) / 2, (p.top - p.bottom) / 2]; };
const fly = (lng, lat, zoom = 15) => map?.flyTo({ center: [lng, lat], zoom, offset: shift() });

// ---------- panels ----------
const clean = () => document.body.classList.contains('clean');
function hideMenu(on) {
  if (on) show(null);
  document.body.classList.toggle('clean', on);
  if (on) toast('Tap the map to bring the menu back.'); else $('toast').classList.remove('on');
}
$('hide').onclick = e => { e.stopPropagation(); hideMenu(true); };
function show(name) {
  if (name) document.body.classList.remove('clean');
  if (panel === 'pin' && name !== 'pin') closePin();
  panel = name;
  for (const p of document.querySelectorAll('.panel')) p.hidden = p.id !== name;
  document.body.classList.toggle('sheet', !!name);
  document.querySelectorAll('#nav button').forEach(b => b.setAttribute('aria-pressed', b.dataset.panel === name));
  $('results').hidden = true;
  if (name === 'areas') { drawAreas(); if (!tried) db.get('allOutlines').then(d => d || loadOutlines()).catch(() => {}); }
  if (name === 'pins') drawPinList();
  if (name === 'metro') metro.render();
  if (name === 'more') { offlineState(); backupState(); }
  drawGrid();
}
$('nav').onclick = e => { const p = e.target.dataset.panel; if (p) show(p === panel ? null : p); };
document.querySelectorAll('.close').forEach(b => b.onclick = () => show(null));

// ---------- areas ----------
const QUERY = `[out:json][timeout:120];(area["ISO3166-2"="CN-SH"];area["name"="上海市"]["admin_level"="4"];)->.a;(rel(area.a)[boundary=administrative][admin_level=6];rel(area.a)[boundary=administrative][admin_level=8];);out geom;`;
const SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
// Nice to have: all outlines at once. Tapping works without it, one area at a time.
let loading, tried = false;
function loadOutlines() {
  return loading ||= (async () => {
    tried = true;
    for (const s of SERVERS) try {
      const r = await fetch(s, { method: 'POST', body: new URLSearchParams({ data: QUERY }), signal: AbortSignal.timeout(60000) });
      if (!r.ok) continue;
      const f = toFeatures(await r.json());
      if (!f.some(x => x.properties.level === 6)) continue;
      await db.set('allOutlines', true); await keep(f); return;
    } catch { /* try the next server */ }
  })().finally(() => loading = null);
}
async function keep(found) {
  const ids = new Set(found.map(f => f.properties.id));
  outlines = [...outlines.filter(f => !ids.has(f.properties.id)), ...found];
  drawAreas(); drawGrid(); await saved(db.set('outlines', outlines));
}
// Nominatim's policy: at most one request a second, shared by search and area taps.
let last = 0;
async function nominatim(path, params) {
  const wait = last + 1100 - Date.now(); last = Math.max(Date.now(), last + 1100);
  if (wait > 0) await new Promise(r => setTimeout(r, wait));
  const r = await fetch(`https://nominatim.openstreetmap.org/${path}?` + new URLSearchParams({ format: 'jsonv2', 'accept-language': 'en', ...params }), { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw Error(r.status);
  return r.json();
}
async function findArea([lon, lat], want) {
  for (const zoom of want === 6 ? [8, 10] : [10, 13]) {
    const f = fromNominatim(await nominatim('reverse', { lat, lon, zoom, layer: 'address', namedetails: 1, polygon_geojson: 1, polygon_threshold: .0001 }));
    if (f && f.properties.level === want && inArea([lon, lat], f)) return f;
  }
}
const fc = features => ({ type: 'FeatureCollection', features });
function drawGrid() { if (ready) map.getSource('grid').setData(fc(panel === 'areas' ? outlines.filter(f => f.properties.level === level) : [])); }
function drawAreas() {
  document.querySelectorAll('[data-level]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.level === level));
  document.querySelectorAll('[data-fill]').forEach(b => b.setAttribute('aria-pressed', (b.dataset.fill === 'outline') === outlineOnly));
  document.querySelectorAll('#colors button').forEach(b => b.setAttribute('aria-pressed', b.dataset.c === color));
  $('chosen').replaceChildren(...areas.map(a => {
    const n = english(byId(a.id)?.properties || a);
    const fill = el('button', { className: 'dot' + (a.outline ? ' ring' : ''), onclick: () => { a.outline = !a.outline; saved(db.set('areas', areas)); drawAreas(); } });
    fill.setAttribute('aria-label', `${n}: ${a.outline ? 'fill with colour' : 'show outline only'}`);
    const x = el('button', { className: 'x', textContent: '×', onclick: () => toggle(a.id) }); x.setAttribute('aria-label', `Clear ${n}`);
    const c = el('div', { className: 'chip' }, fill, el('span', { textContent: n }), x); c.style.setProperty('--c', a.color); c.style.setProperty('--e', edge(a.color)); return c;
  }));
  if (ready) map.getSource('chosen').setData(fc(areas.map(a => [a, byId(a.id)]).filter(x => x[1])
    .sort((x, y) => x[1].properties.level - y[1].properties.level)
    .map(([a, f]) => ({ ...f, properties: { ...f.properties, color: a.color, edge: edge(a.color), outline: !!a.outline } }))));
}
let finding = 0;
async function tapArea(pt) {
  const want = level, paint = color, f = outlines.find(f => f.properties.level === want && inArea(pt, f));
  if (f) return toggle(f.properties.id);
  if (finding) return toast('Still finding the last area. One moment.');
  finding = 1; $('areaHint').textContent = 'Finding this area…';
  try {
    const g = await findArea(pt, want);
    if (g) { await keep([g]); if (!areas.some(a => a.id === g.properties.id)) toggle(g.properties.id, paint); }
    else toast(want === 8 ? 'No neighbourhood outline here. Try Districts.' : 'No district outline here.');
  } catch { toast(navigator.onLine ? 'The area service is not answering. Try again shortly.' : 'You are offline. New areas need a connection.'); }
  finding = 0; $('areaHint').textContent = 'Tap the map to colour an area. Tap it again to clear it.';
}
function toggle(id, paint = color) {
  const i = areas.findIndex(a => a.id === id);
  if (i >= 0) areas.splice(i, 1); else { const f = byId(id); if (!f) return; areas.push({ id, name: english(f.properties), color: paint, outline: outlineOnly }); }
  saved(db.set('areas', areas)); drawAreas();
}
$('colors').append(...COLORS.map(([n, c]) => { const b = el('button', { onclick: () => { color = c; drawAreas(); } }); b.dataset.c = c; b.style.setProperty('--c', c); b.setAttribute('aria-label', n); return b; }));
document.querySelectorAll('[data-level]').forEach(b => b.onclick = () => { level = +b.dataset.level; drawAreas(); drawGrid(); });

document.querySelectorAll('[data-fill]').forEach(b => b.onclick = () => {
  outlineOnly = b.dataset.fill === 'outline'; areas.forEach(a => a.outline = outlineOnly);
  saved(db.set('outlineOnly', outlineOnly)); saved(db.set('areas', areas)); drawAreas();
});

// ---------- pins ----------
function drawMarker(p) {
  if (!map) return;
  let m = markers.get(p.id);
  if (!m) {
    const e = el('button', { className: 'pin' }, el('span', { className: 'tag' }));
    e.onclick = ev => { ev.stopPropagation(); openPin(p.id); };
    m = new maplibregl.Marker({ element: e, anchor: 'bottom-left' }).setLngLat([p.lng, p.lat]).addTo(map);
    m.on('dragend', () => { const q = pins.find(x => x.id === p.id), l = m.getLngLat(); q.lng = l.lng; q.lat = l.lat; saved(db.putPin(q)); });
    markers.set(p.id, m);
  }
  const e = m.getElement(); m.setLngLat([p.lng, p.lat]).setDraggable(current === p);
  e.setAttribute('aria-label', p.name || 'Pin'); e.classList.toggle('on', current === p);
  e.querySelector('.tag').textContent = p.name;
  e.hidden = !!p.hidden && current !== p; // an open pin always shows
  e.style.backgroundImage = p.photos[0] ? `url(${p.photos[0].thumb})` : '';
}
function addPin(lng, lat, name = '') {
  const p = { id: crypto.randomUUID(), name, note: '', from: '', to: '', lng, lat, photos: [], created: Date.now() };
  pins.push(p); saved(db.putPin(p)); openPin(p.id); if (!name) $('pName').focus();
}
function openPin(id) {
  if (current) closePin();
  current = pins.find(p => p.id === id); if (!current) return;
  show('pin');
  $('pName').value = current.name; $('pNote').value = current.note; $('pFrom').value = current.from; $('pTo').value = current.to;
  armed(false); drawPhotos(); drawMarker(current); fly(current.lng, current.lat, Math.max(map?.getZoom() || 15, 14));
}
function closePin() { const p = current; current = null; if (p && pins.includes(p)) drawMarker(p); }
for (const [id, k] of [['pName', 'name'], ['pNote', 'note'], ['pFrom', 'from'], ['pTo', 'to']])
  $(id).oninput = e => { if (current) { current[k] = e.target.value; saved(db.putPin(current)); if (k === 'name') drawMarker(current); } };
const armed = on => { $('pDelete').dataset.on = on ? 1 : ''; $('pDelete').textContent = on ? 'Tap again to delete' : 'Delete pin'; };
$('pDelete').onclick = () => {
  if (!$('pDelete').dataset.on) return armed(true);
  const p = current; pins = pins.filter(x => x !== p); saved(db.dropPin(p.id)); markers.get(p.id)?.remove(); markers.delete(p.id); show(null);
};
async function shrink(file, max, q) {
  const url = URL.createObjectURL(file), img = new Image();
  try {
    img.src = url; await img.decode();
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = el('canvas', { width: Math.round(img.naturalWidth * k), height: Math.round(img.naturalHeight * k) });
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', q);
  } finally { URL.revokeObjectURL(url); }
}
$('pPhoto').onchange = async e => {
  const p = current, files = [...e.target.files]; e.target.value = ''; let bad = 0;
  for (const f of files) try { p.photos.push({ full: await shrink(f, 1600, .82), thumb: await shrink(f, 120, .8) }); } catch { bad++; }
  if (!pins.includes(p)) return;
  await saved(db.putPin(p)); if (current === p) drawPhotos(); drawMarker(p); if (bad) toast('Some photos could not be read.');
};
function drawPhotos() {
  $('photos').replaceChildren(...current.photos.map((ph, i) => el('div', { className: 'photo' }, el('img', { src: ph.full, alt: `Photo ${i + 1}` }),
    el('button', { textContent: 'Remove', onclick: () => { current.photos.splice(i, 1); saved(db.putPin(current)); drawPhotos(); drawMarker(current); } }))));
}
const dates = p => [p.from, p.to].filter(Boolean).join(' to ');
const row = (title, sub, onclick, img) => el('button', { className: 'item', type: 'button', onclick }, ...(img ? [el('img', { src: img, alt: '' })] : []), el('span', {}, title, el('small', { textContent: sub })));
const pinRow = p => row(p.name || 'Unnamed pin', dates(p) || p.note.slice(0, 60), () => openPin(p.id), p.photos[0]?.thumb);
const setHidden = (p, h) => { p.hidden = h; saved(db.putPin(p)); drawMarker(p); };
function drawPinList() {
  $('pinTools').hidden = !pins.length;
  $('pinList').replaceChildren(...[...pins].sort((a, b) => a.name.localeCompare(b.name)).map(p => {
    const box = el('input', { type: 'checkbox', checked: !p.hidden, onchange: e => { setHidden(p, !e.target.checked); line.classList.toggle('off', !!p.hidden); } });
    box.className = 'switch'; box.setAttribute('role', 'switch'); box.setAttribute('aria-label', `Show ${p.name || 'unnamed pin'} on the map`);
    const line = el('div', { className: 'line' + (p.hidden ? ' off' : '') }, pinRow(p), box); return line;
  }));
}
$('showAll').onclick = () => { pins.forEach(p => setHidden(p, false)); drawPinList(); };
$('hideAll').onclick = () => { pins.forEach(p => setHidden(p, true)); drawPinList(); };
const drawNames = on => { $('names').checked = on; document.body.classList.toggle('names', on); };
$('names').onchange = e => { drawNames(e.target.checked); saved(db.set('pinNames', e.target.checked)); };

// ---------- search: own pins and areas as you type, OpenStreetMap only on Search ----------
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f'’\s]/g, '').toLowerCase();
function local(q) {
  const n = norm(q); if (!n) return [];
  return [...pins.filter(p => norm(p.name + p.note).includes(n)).slice(0, 4).map(pinRow),
    ...outlines.filter(f => norm(english(f.properties) + ' ' + f.properties.name + f.properties.zh).includes(n)).slice(0, 4).map(f =>
      row(english(f.properties), `${f.properties.zh}${f.properties.parent ? ', ' + english({ name: f.properties.parent }) : ''} · area`, () => {
        level = f.properties.level; show('areas'); $('q').blur(); map?.fitBounds(bounds(f), { padding: room() });
      })),
    ...metro.find(q, 3).map(st => metro.stationItem(st, () => { $('q').blur(); metro.reveal(st); }))];
}
const msg = t => el('p', { className: 'msg', textContent: t });
const results = kids => { $('toast').classList.remove('on'); $('results').replaceChildren(...kids); $('results').hidden = !kids.length; };
$('q').oninput = () => results(local($('q').value));
$('q').onfocus = () => { if (panel === 'pin') show(null); results(local($('q').value)); };
let turn = 0;
$('search').onsubmit = async e => {
  e.preventDefault(); const q = $('q').value.trim(); if (!q) return;
  const mine = ++turn; $('q').blur(); results([...local(q), msg('Searching…')]);
  let found;
  try {
    const cache = await db.get('searches') || {}, key = q.toLowerCase(); found = cache[key];
    if (!found) {
      const r = await nominatim('search', { q, limit: 8, viewbox: BOX, bounded: 1 });
      found = r.map(x => ({ name: x.name || x.display_name.split(',')[0], sub: x.display_name.split(',').slice(1, 4).join(',').trim(), lng: +x.lon, lat: +x.lat }));
      if (found.length) { cache[key] = found; db.set('searches', cache).catch(() => {}); }
    }
  } catch { if (mine === turn) results([...local(q), msg(navigator.onLine ? 'Search is not answering. Try again shortly.' : 'You are offline. Finding new places needs a connection.')]); return; }
  if (mine !== turn) return;
  const rows = found.map(x => row(x.name, `${x.sub} · add pin`, () => { $('q').value = ''; addPin(x.lng, x.lat, x.name); }));
  results([...local(q), ...(rows.length ? rows : [msg('Nothing found. Try the Chinese name, or press and hold on the map.')])]);
};

// ---------- offline, backup ----------
async function offlineState() {
  const d = await db.get('offline');
  $('offState').textContent = d ? 'Central Shanghai is saved in detail, the outskirts more simply. Finding new places or colouring a new area still needs a connection.' : 'Downloads the map once. Use Wi-Fi and keep the app open.';
  $('setup').textContent = d ? 'Check saved map' : 'Save Shanghai to this device';
}
$('setup').onclick = async () => {
  $('setup').disabled = true; $('prog').hidden = false; $('prog').value = 0; let bad = false;
  try {
    navigator.storage?.persist?.().catch(() => {});
    if (!await db.get('allOutlines')) loadOutlines().catch(() => {});
    bad = await saveOffline(v => $('prog').value = v) > 0;
    if (!bad) await db.set('offline', Date.now());
  } catch { bad = true; }
  $('setup').disabled = false; $('prog').hidden = true; offlineState();
  toast(bad ? 'Some parts did not download. Tap again to fetch the rest.' : 'Saved. You can now open the map offline.');
};
async function backup() {
  const at = Date.now(); // edits made while the share sheet is open still count as new
  const name = 'our-shanghai-backup.json'; // always the same, so a new backup can replace the old one
  const file = new File([JSON.stringify({ app: 'our-shanghai', version: 1, pins, areas })], name, { type: 'application/json' });
  if (!await sendFile(file)) return; // cancelled: keep reminding
  await saved(db.set('backedUp', at)); $('remind').hidden = true; backupState();
}
$('export').onclick = $('remindSave').onclick = backup;
$('remindLater').onclick = () => { $('remind').hidden = true; saved(db.set('remindAfter', Date.now() + DAY)); };
const DAY = 864e5;
async function backupState() {
  const [done, changed] = [await db.get('backedUp'), await db.get('changed')];
  const when = done && new Date(done).toLocaleString([], { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  $('backState').textContent = !done ? 'No backup saved yet.' : `Last backup: ${when}.${changed > done ? ' There are newer changes.' : ' Everything is included.'}`;
}
// Asked on opening the app, at most once a day, and only if something is not in a backup yet.
async function remind() {
  const [done = 0, changed = 1, after = 0] = [await db.get('backedUp'), await db.get('changed'), await db.get('remindAfter')], now = Date.now();
  $('remind').hidden = !((pins.length || areas.length) && changed > done && now > done + DAY && now > after);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) remind().catch(() => {}); });
// ---------- picture ----------
let picture = null, picUrl = '', busy = false;
$('makePic').onclick = async () => {
  if (busy) return; if (!map || !ready) return toast('The map is not ready yet.');
  busy = true; picture = null; show('picture');
  $('picShow').hidden = $('picSave').hidden = true; $('picState').textContent = 'Drawing the large picture. This can take up to a minute. Keep the app open.';
  try {
    const p = await makePicture({ map, pins: pins.filter(p => !p.hidden), names: document.body.classList.contains('names') });
    picture = new File([p.blob], `our-shanghai-map-${new Date().toLocaleString('sv').replace(/[: ]/g, '-')}.jpg`, { type: 'image/jpeg' });
    URL.revokeObjectURL(picUrl); picUrl = URL.createObjectURL(picture);
    const cm = n => Math.round(n / 300 * 2.54);
    $('picShow').src = picUrl; $('picShow').hidden = $('picSave').hidden = false;
    $('picState').textContent = `${p.width} × ${p.height} pixels. Prints sharply up to about ${cm(p.width)} × ${cm(p.height)} cm.`;
  } catch { $('picState').textContent = 'The picture could not be drawn. Close other apps, then try again from More.'; }
  busy = false;
};
$('picSave').onclick = () => picture && sendFile(picture);
async function sendFile(file) {
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [file] })) try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  const a = el('a', { href: URL.createObjectURL(file), download: file.name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return true;
}
const str = v => typeof v === 'string' ? v : '', pic = v => /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(str(v));
$('import').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const d = JSON.parse(await f.text()); if (d.app !== 'our-shanghai' || !Array.isArray(d.pins) || !Array.isArray(d.areas)) throw 0;
    const inP = d.pins.filter(p => str(p.id) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180).map(p => ({ id: p.id, name: str(p.name), note: str(p.note), from: str(p.from), to: str(p.to), lng: +p.lng, lat: +p.lat, created: +p.created || 0, hidden: p.hidden === true,
      photos: (Array.isArray(p.photos) ? p.photos : []).filter(x => pic(x?.full) && pic(x?.thumb)).map(x => ({ full: x.full, thumb: x.thumb })) }));
    const inA = d.areas.filter(a => Number.isInteger(a.id) && /^#[0-9a-f]{6}$/i.test(a.color)).map(a => lighten({ id: a.id, name: str(a.name), color: a.color, outline: a.outline === true }));
    const mergedA = [...areas.filter(a => !inA.some(b => b.id === a.id)), ...inA];
    const fresh = !pins.length && !areas.length;
    await db.restore(inP, mergedA);
    if (fresh) await db.set('backedUp', Date.now()); // this device now matches the file
    pins = [...pins.filter(p => !inP.some(q => q.id === p.id)), ...inP]; areas = mergedA;
    pins.forEach(drawMarker); drawAreas(); toast(`Restored ${inP.length} pins and ${inA.length} areas.`);
  } catch { toast('That file is not a backup from this app, or it could not be saved.'); }
};

const metro = createMetro({ map, $, el, norm, toast, save: v => saved(db.set('metro', v)), openPanel: () => show('metro'), room, shift });

// ---------- start ----------
try {
  [outlines, areas, pins] = [await db.get('outlines') || [], (await db.get('areas') || []).map(lighten), await db.allPins()];
  outlineOnly = !!await db.get('outlineOnly');
  pins.forEach(drawMarker); drawAreas(); drawNames(!!await db.get('pinNames')); metro.load(await db.get('metro'));
  if (!await db.get('offline')) show('more');
  await remind(); navigator.storage?.persist?.().catch(() => {});
} catch { toast('This browser is blocking storage, so nothing can be saved. Turn off private browsing.'); }
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
