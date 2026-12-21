// Pure geometry helpers: no browser or map dependencies.

// Douglas-Peucker. tol is in degrees; endpoints are kept so shared borders still meet.
export function simplify(p, tol = 0.00008) {
  if (p.length < 3) return p;
  const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1;
  const stack = [[0, p.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(), [ax, ay] = p[a], dx = p[b][0] - ax, dy = p[b][1] - ay, l = dx * dx + dy * dy;
    let best = tol * tol, at = -1;
    for (let i = a + 1; i < b; i++) {
      const t = l ? Math.max(0, Math.min(1, ((p[i][0] - ax) * dx + (p[i][1] - ay) * dy) / l)) : 0;
      const d = (p[i][0] - ax - t * dx) ** 2 + (p[i][1] - ay - t * dy) ** 2;
      if (d > best) { best = d; at = i; }
    }
    if (at > 0) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  return p.filter((_, i) => keep[i]);
}

const same = (a, b) => a[0] === b[0] && a[1] === b[1];

// Join loose way segments into closed rings. Unclosed leftovers are dropped.
export function rings(ways) {
  const left = ways.filter(w => w.length > 1).map(w => w.slice()), out = [];
  while (left.length) {
    let r = left.pop();
    while (!same(r[0], r[r.length - 1])) {
      const end = r[r.length - 1];
      const i = left.findIndex(w => same(w[0], end) || same(w[w.length - 1], end));
      if (i < 0) { r = null; break; }
      const w = left.splice(i, 1)[0];
      if (!same(w[0], end)) w.reverse();
      r = r.concat(w.slice(1));
    }
    if (r && r.length > 3) out.push(r);
  }
  return out;
}

export function inRing([x, y], r) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++)
    if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
  return c;
}
export const inArea = (pt, f) => f.geometry.coordinates.some(p => inRing(pt, p[0]) && !p.slice(1).some(h => inRing(pt, h)));

export function bounds(f) {
  let w = 180, s = 90, e = -180, n = -90;
  for (const p of f.geometry.coordinates) for (const [x, y] of p[0]) { w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y); }
  return [[w, s], [e, n]];
}

// A point guaranteed to lie inside: middle of the widest slice across the first polygon.
export function inside(f) {
  const [[, s], [, n]] = bounds(f); let best = 0, pt = f.geometry.coordinates[0][0][0];
  for (const k of [.5, .4, .6, .25, .75]) {
    const y = s + (n - s) * k + 1e-9;
    for (const [r] of f.geometry.coordinates) {
      const xs = [];
      for (let i = 0, j = r.length - 1; i < r.length; j = i++)
        if ((r[i][1] > y) !== (r[j][1] > y)) xs.push((r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]);
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1] - xs[i] > best) { best = xs[i + 1] - xs[i]; pt = [(xs[i] + xs[i + 1]) / 2, y]; }
    }
  }
  return pt;
}

export const DISTRICTS = '黄浦 徐汇 长宁 静安 普陀 虹口 杨浦 闵行 宝山 嘉定 浦东新 金山 松江 青浦 奉贤 崇明'.split(' ');

// Overpass "out geom" JSON to GeoJSON features, keeping only Shanghai.
export function toFeatures(json) {
  const all = [];
  for (const el of json.elements || []) {
    if (el.type !== 'relation' || !el.members) continue;
    const t = el.tags || {}, level = +t.admin_level;
    if (level !== 6 && level !== 8) continue;
    const pick = f => rings(el.members.filter(m => m.type === 'way' && m.geometry && f(m.role))
      .map(m => simplify(m.geometry.filter(Boolean).map(g => [g.lon, g.lat]))));
    const outer = pick(r => r !== 'inner'), holes = pick(r => r === 'inner');
    if (!outer.length) continue;
    const zh = t['name:zh'] || t.name || '';
    all.push({ type: 'Feature', id: el.id,
      properties: { id: el.id, level, name: t['name:en'] || t.name || 'Unnamed', zh, parent: '' },
      geometry: { type: 'MultiPolygon', coordinates: outer.map(o => [o, ...holes.filter(h => inRing(h[0], o))]) } });
  }
  const d = all.filter(f => f.properties.level === 6 && DISTRICTS.some(n => f.properties.zh.startsWith(n)));
  const s = all.filter(f => {
    if (f.properties.level !== 8) return false;
    const pt = inside(f), p = d.find(x => inArea(pt, x));
    if (p) f.properties.parent = p.properties.name;
    return !!p;
  });
  return [...d, ...s];
}

export function tilesIn([w, s, e, n], z) {
  const k = 2 ** z, X = l => Math.floor((l + 180) / 360 * k), Y = l => { const r = l * Math.PI / 180; return Math.floor((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2 * k); };
  const out = []; for (let x = X(w); x <= X(e); x++) for (let y = Y(n); y <= Y(s); y++) out.push([z, x, y]);
  return out;
}

// One area from Nominatim's reverse lookup, or null if the answer is not a district or neighbourhood outline.
export function fromNominatim(r) {
  if (!r || r.osm_type !== 'relation' || r.category !== 'boundary' || r.type !== 'administrative') return null;
  const g = r.geojson, c = g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : null;
  if (!c) return null;
  const n = r.namedetails || {}, zh = n['name:zh'] || n.name || '', id = +r.osm_id;
  const level = DISTRICTS.some(d => zh.startsWith(d + '区') || zh.startsWith(d + '县')) ? 6 : /(街道|镇|乡)/.test(zh) ? 8 : 0;
  return level ? { type: 'Feature', id, properties: { id, level, name: n['name:en'] || r.name || zh, zh, parent: '' }, geometry: { type: 'MultiPolygon', coordinates: c } } : null;
}
