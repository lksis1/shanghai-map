// Metro panel, map layers and route planner.
import { stations, lines, lineById, hops, route } from './metro.js';
const GREY = '#b9b5ab', INK = '#26312f';

export function createMetro({ map, $, el, norm, save, toast, openPanel }) {
  // Saved choices. Lists hold exceptions, so new lines or stations are on by default.
  let s = { on: false, names: true, greyLines: [], quietLines: [], hidden: [], unnamed: [] };
  let ready = false, detail = null, tab = 'lines', ends = ['', ''], field = 0, trip = null;
  const has = (k, v) => s[k].includes(v);
  const put = (k, v, inList) => { s[k] = s[k].filter(x => x !== v); if (inList) s[k].push(v); };
  const change = () => { save(s); draw(); render(); };
  const lit = l => !has('greyLines', l);
  const fc = features => ({ type: 'FeatureCollection', features });
  const lineF = (coordinates, properties) => ({ type: 'Feature', properties, geometry: { type: 'LineString', coordinates } });
  const dot = (st, properties) => ({ type: 'Feature', properties, geometry: { type: 'Point', coordinates: st.at } });
  const badge = id => { const l = lineById.get(id), b = el('b', { className: 'badge', textContent: id }); b.style.background = l.color; if (['2', '3', '9', '10', '13', '15', '16', '18'].includes(id)) b.style.color = INK; return b; };

  // ---------- map ----------
  function addLayers() {
    for (const n of ['metro', 'stops', 'trip', 'tripStops']) map.addSource(n, { type: 'geojson', data: fc([]) });
    const width = (a, b) => ['interpolate', ['linear'], ['zoom'], 9, a, 15, b], cap = { 'line-cap': 'round', 'line-join': 'round' };
    map.addLayer({ id: 'metro-grey', type: 'line', source: 'metro', filter: ['!', ['get', 'lit']], layout: cap, paint: { 'line-color': GREY, 'line-width': width(1.2, 3) } }, 'street');
    map.addLayer({ id: 'metro-lit', type: 'line', source: 'metro', filter: ['get', 'lit'], layout: cap, paint: { 'line-color': ['get', 'color'], 'line-width': width(2.2, 5.5), 'line-offset': ['*', ['get', 'side'], 2.4], 'line-opacity': ['get', 'fade'] } }, 'street');
    map.addLayer({ id: 'trip-case', type: 'line', source: 'trip', layout: cap, paint: { 'line-color': '#fff', 'line-width': width(8, 15) } }, 'street');
    map.addLayer({ id: 'trip-line', type: 'line', source: 'trip', layout: cap, paint: { 'line-color': ['get', 'color'], 'line-width': width(5, 9) } }, 'street');
    const circle = (id, source, minzoom) => map.addLayer({ id, type: 'circle', source, minzoom, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, ['case', ['get', 'big'], 3, 2], 15, ['case', ['get', 'big'], 8, 6]], 'circle-color': '#fff', 'circle-stroke-color': ['get', 'color'], 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 10, 1.2, 15, 3] } });
    const names = (id, source, minzoom) => map.addLayer({ id, type: 'symbol', source, minzoom, filter: ['!=', ['get', 'label'], ''],
      layout: { 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Regular'], 'text-size': 13, 'text-max-width': 9, 'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': .9, 'text-justify': 'auto', 'symbol-sort-key': ['get', 'rank'] },
      paint: { 'text-color': INK, 'text-halo-color': '#fff', 'text-halo-width': 1.8 } });
    circle('stop-dot', 'stops', 10); names('stop-name', 'stops', 11); circle('trip-dot', 'tripStops', 0); names('trip-name', 'tripStops', 0);
    ready = true; draw();
  }
  function draw() {
    if (!ready) return;
    map.getSource('metro').setData(fc(s.on ? hops.map(h => lineF(h.path, { lit: lit(h.line), color: lineById.get(h.line).color, side: h.side || 0, fade: trip ? .3 : 1 })) : []));
    const shown = s.on && !trip ? [...stations.values()].filter(st => !has('hidden', st.name) && st.lines.some(lit)) : [];
    map.getSource('stops').setData(fc(shown.map(st => {
      const on = st.lines.filter(lit), named = s.names && !has('unnamed', st.name) && on.some(l => !has('quietLines', l));
      return dot(st, { big: st.lines.length > 1, color: on.length > 1 ? INK : lineById.get(on[0]).color, label: named ? st.name : '', rank: -st.lines.length });
    })));
    map.getSource('trip').setData(fc(trip ? trip.legs.flatMap(g => g.paths.map(p => lineF(p, { color: lineById.get(g.line).color }))) : []));
    const pts = new Map(); // ends and changes first, so their names win when space is short
    trip?.legs.forEach(g => g.stops.forEach((n, i) => { const key = !i || i === g.stops.length - 1; if (key || !pts.has(n)) pts.set(n, dot(stations.get(n), { big: key, color: key ? INK : lineById.get(g.line).color, label: n, rank: key ? 0 : 1 })); }));
    map.getSource('tripStops').setData(fc([...pts.values()]));
    // The base map has its own station labels and track; hide them while ours are up.
    map.setLayoutProperty('station', 'visibility', s.on || trip ? 'none' : 'visible');
    map.setFilter('rail', ['in', ['get', 'class'], ['literal', s.on ? ['rail'] : ['rail', 'transit']]]);
  }

  // ---------- panel ----------
  const toggle = (label, checked, onchange) => { const i = el('input', { type: 'checkbox', className: 'switch', checked, onchange: e => onchange(e.target.checked) }); i.setAttribute('role', 'switch'); i.setAttribute('aria-label', label); return i; };
  const opt = (label, checked, fn) => el('label', { className: 'opt' }, label, toggle(label, checked, fn));
  const btn = (textContent, onclick) => el('button', { type: 'button', textContent, onclick });
  const press = (text, on, label, onclick) => { const b = btn(text, onclick); b.className = 'press'; b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', label); return b; };
  function lineRow(l) {
    const b = el('button', { className: 'item', type: 'button', onclick: () => { detail = l.id; render(); $('metro').scrollTop = 0; } }, badge(l.id),
      el('span', {}, l.name, el('small', { textContent: l.id === '4' ? 'Loop line' : `${l.runs[0][0]} to ${l.runs[0].at(-1)}` })), el('i', { textContent: '›', className: 'more' }));
    return el('div', { className: 'line' + (lit(l.id) ? '' : ' off') }, b, toggle(`Colour ${l.name}`, lit(l.id), on => { put('greyLines', l.id, !on); change(); }));
  }
  function stationRow(n) {
    const st = stations.get(n), vis = !has('hidden', n), nam = !has('unnamed', n);
    return el('div', { className: 'line' + (vis ? '' : ' off') }, el('span', { className: 'who' }, n, el('small', {}, st.zh, ...st.lines.filter(x => x !== detail).map(badge))),
      press('Show', vis, `Show ${n}`, () => { put('hidden', n, vis); change(); }), press('Name', nam, `Name of ${n}`, () => { put('unnamed', n, nam); change(); }));
  }
  function render() {
    $('mOn').checked = s.on;
    document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === tab));
    $('mLines').hidden = tab !== 'lines'; $('mRoute').hidden = tab !== 'route';
    if (tab === 'route') return drawTrip();
    const at = $('metro').scrollTop;
    if (detail) {
      const l = lineById.get(detail), all = (k, on) => { l.stops.forEach(n => put(k, n, on)); change(); };
      $('mLines').replaceChildren(btn('‹ All lines', () => { detail = null; render(); }), el('h3', { className: 'lineHead' }, badge(l.id), l.name),
        opt('Show in colour', lit(l.id), on => { put('greyLines', l.id, !on); change(); }), opt('Station names on this line', !has('quietLines', l.id), on => { put('quietLines', l.id, !on); change(); }),
        el('div', { className: 'row' }, btn('Show all stations', () => all('hidden', false)), btn('Hide all stations', () => all('hidden', true))),
        el('p', { className: 'hint', textContent: 'An interchange is one station, so changing it here changes it on its other lines too.' }), ...l.stops.map(stationRow));
    } else $('mLines').replaceChildren(opt('Station names', s.names, on => { s.names = on; change(); }),
      el('div', { className: 'row' }, btn('Colour all lines', () => { s.greyLines = []; change(); }), btn('All lines grey', () => { s.greyLines = lines.map(l => l.id); change(); })),
      el('p', { className: 'hint', textContent: 'Switch a line off to turn it grey. Tap its name to choose stations.' }), ...lines.map(lineRow));
    $('metro').scrollTop = at;
  }
  $('mOn').onchange = e => { s.on = e.target.checked; change(); };
  document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; render(); });

  // ---------- route ----------
  const inputs = [$('mFrom'), $('mTo')];
  function find(q, max = 6) {
    const n = norm(q); if (!n) return [];
    return [...stations.values()].map(st => { const a = norm(st.name), i = a.startsWith(n) ? 0 : st.zh.includes(q.trim()) ? 1 : a.includes(n) ? 2 : 9; return [i, st]; })
      .filter(x => x[0] < 9 && x[1].lines.some(l => l !== 'M')).sort((a, b) => a[0] - b[0] || a[1].name.length - b[1].name.length).slice(0, max).map(x => x[1]);
  }
  const stationItem = (st, onclick) => el('button', { className: 'item', type: 'button', onclick }, el('span', {}, st.name, el('small', {}, st.zh, ...st.lines.map(badge))));
  function hits() { const f = inputs[field].value === ends[field] ? [] : find(inputs[field].value); $('mHits').replaceChildren(...f.map(st => stationItem(st, () => pick(st.name)))); }
  function pick(n) {
    ends[field] = n; inputs[field].value = n; $('mHits').replaceChildren(); inputs[field].blur();
    const other = 1 - field; if (!ends[other]) { field = other; }
    go();
  }
  function go() {
    if (ends[0] && ends[0] === ends[1]) toast('Choose two different stations.');
    trip = ends[0] && ends[1] ? route(...ends) : null; draw(); drawTrip();
    if (trip) $('mSteps').scrollIntoView({ block: 'start' });
    if (trip && map) {
      const p = trip.legs.flatMap(g => g.paths.flat()), x = p.map(c => c[0]), y = p.map(c => c[1]);
      map.fitBounds([[Math.min(...x), Math.min(...y)], [Math.max(...x), Math.max(...y)]], { padding: { top: 100, left: 50, right: 50, bottom: innerHeight * .48 }, maxZoom: 15 });
    }
  }
  function drawTrip() {
    $('mClear').hidden = !ends[0] && !ends[1];
    if (!trip) { $('mSteps').replaceChildren(el('p', { className: 'hint', textContent: 'Type a station, or tap one on the map. Works offline.' })); return; }
    const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
    $('mSteps').replaceChildren(el('p', { className: 'sum' }, el('b', { textContent: `About ${trip.minutes} min` }), ` · ${plural(trip.stops, 'stop')} · ${trip.changes ? plural(trip.changes, 'change') : 'no changes'}`),
      el('ol', { className: 'steps' }, ...trip.legs.map((g, i) => el('li', {}, badge(g.line), el('span', {}, `${i ? 'Change at' : 'Start at'} ${g.stops[0]}`,
        el('small', { textContent: `${g.towards ? 'Towards ' + g.towards + ', ' : ''}${plural(g.stops.length - 1, 'stop')} to ${g.stops.at(-1)}` })))), el('li', { className: 'end' }, el('b', { className: 'badge', textContent: '●' }), el('span', {}, `Arrive at ${ends[1]}`))),
      el('p', { className: 'hint', textContent: 'The time is a rough estimate without waiting at the first platform. The Maglev is left out because it needs its own ticket.' }));
  }
  inputs.forEach((i, k) => {
    i.onfocus = () => { field = k; i.select(); hits(); };
    i.oninput = () => { field = k; if (ends[k]) { ends[k] = ''; trip = null; draw(); drawTrip(); } hits(); };
    i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); const f = find(i.value, 1)[0]; if (f) pick(f.name); else toast('No station by that name.'); } };
  });
  const setEnds = (a, b) => { ends = [a, b]; inputs[0].value = a; inputs[1].value = b; $('mHits').replaceChildren(); field = a && !b ? 1 : 0; go(); };
  $('mSwap').onclick = () => setEnds(ends[1], ends[0]);
  $('mClear').onclick = () => setEnds('', '');

  return {
    addLayers, render, find, stationItem,
    load(v) { if (v) for (const k in s) if (Array.isArray(s[k]) ? Array.isArray(v[k]) : typeof v[k] === 'boolean') s[k] = v[k]; draw(); render(); },
    // Tapping near a station fills the route fields.
    tap(e) {
      if (tab !== 'route') return;
      let best = 30, hit; for (const st of stations.values()) { if (st.lines.every(l => l === 'M')) continue; const p = map.project(st.at), d = Math.hypot(p.x - e.point.x, p.y - e.point.y); if (d < best) { best = d; hit = st; } }
      if (!hit) return; if (ends[0] && ends[1]) { ends = ['', '']; inputs[1].value = ''; field = 0; } else field = ends[0] ? 1 : 0; pick(hit.name);
    },
    reveal(st) { if (!s.on) { s.on = true; save(s); } put('hidden', st.name, false); trip = null; tab = 'lines'; detail = null; draw(); openPanel(); map?.flyTo({ center: st.at, zoom: 15, padding: { bottom: innerHeight * .4 } }); }
  };
}
