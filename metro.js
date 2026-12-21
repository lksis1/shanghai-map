// Metro logic: parsing, line shapes and routing. No browser code here.
import { STATIONS, LINES } from './metro-data.js';
export const stations = new Map(STATIONS.split(/[;\n]/).map(x => { const [name, zh, lng, lat] = x.split('|'); return [name, { name, zh, at: [+lng, +lat], lines: [] }]; }));
export const lines = LINES.map(([id, name, color, runs]) => {
  runs = runs.map(r => r.split('>'));
  const stops = [...new Set(runs.flat())]; stops.forEach(s => stations.get(s).lines.push(id));
  return { id, name, color, runs, stops };
});
export const lineById = new Map(lines.map(l => [l.id, l]));
export const km = (a, b) => Math.hypot((a[0] - b[0]) * 95.3, (a[1] - b[1]) * 111);
const key = (a, b) => a < b ? a + '|' + b : b + '|' + a;

// Smooth curve from b to c, using the neighbours a and d (Catmull-Rom).
function curve(a, b, c, d) {
  const out = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8, f = k => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
    out.push([+f(0).toFixed(5), +f(1).toFixed(5)]);
  }
  return out;
}
export const hops = [];
const hopAt = new Map(), graph = new Map();
for (const l of lines) for (const run of l.runs) {
  const loop = run[0] === run.at(-1), P = run.map(s => stations.get(s).at), n = run.length;
  for (let i = 0; i < n - 1; i++) {
    const before = i ? P[i - 1] : loop ? P[n - 2] : P[0], after = i + 2 < n ? P[i + 2] : loop ? P[1] : P[n - 1];
    const h = { line: l.id, a: run[i], b: run[i + 1], path: curve(before, P[i], P[i + 1], after), run, loop };
    hops.push(h); hopAt.set(l.id + ':' + key(h.a, h.b), h);
    if (l.id === 'M') continue; // the Maglev needs its own ticket, so routes leave it out
    for (const [x, y] of [[h.a, h.b], [h.b, h.a]]) { const k = x + '|' + l.id; if (!graph.has(k)) graph.set(k, []); graph.get(k).push([y, 1 + km(stations.get(x).at, stations.get(y).at)]); }
  }
}
// Lines 3 and 4 share track from Hongqiao Road to Baoshan Road; draw them side by side there.
const on3 = new Set(hops.filter(h => h.line === '3').map(h => key(h.a, h.b)));
for (const h of hops) if (h.line === '4' && on3.has(key(h.a, h.b))) { h.side = 1; hopAt.get('3:' + key(h.a, h.b)).side = -1; }

// Where trains fork: riding between these two neighbours means changing trains.
const FORK = { 'Dongchuan Road': ['Jinping Road', 'Jiangchuan Road'], 'Longxi Road': ['Longbai Xincun', 'Shanghai Zoo'], 'Jiading Xincheng': ['Shanghai Circuit', 'Baiyin Road'] };
const CHANGE = 5; // minutes

export function route(from, to) {
  if (from === to || !stations.has(from) || !stations.has(to)) return null;
  const cost = new Map(), prev = new Map(), open = new Set(), done = new Set();
  for (const l of stations.get(from).lines) if (graph.has(from + '|' + l)) { cost.set(from + '|' + l, 0); open.add(from + '|' + l); }
  let end;
  while (open.size) {
    let k, best = Infinity; for (const o of open) if (cost.get(o) < best) { best = cost.get(o); k = o; }
    open.delete(k); done.add(k);
    const [s, l] = k.split('|'); if (s === to) { end = k; break; }
    const next = graph.get(k).map(([y, m]) => [y + '|' + l, m]);
    for (const x of stations.get(s).lines) if (x !== l && graph.has(s + '|' + x)) next.push([s + '|' + x, CHANGE]);
    for (const [y, m] of next) if (!done.has(y) && best + m < (cost.get(y) ?? Infinity)) { cost.set(y, best + m); prev.set(y, k); open.add(y); }
  }
  if (!end) return null;
  const seq = []; for (let k = end; k; k = prev.get(k)) seq.unshift(k.split('|'));
  const legs = [];
  let minutes = cost.get(end);
  for (const [s, l] of seq) {
    const g = legs.at(-1);
    if (!g || g.line !== l) { legs.push({ line: l, stops: [s] }); continue; }
    const f = FORK[g.stops.at(-1)];
    if (f && g.stops.length > 1 && f.includes(s) && f.includes(g.stops.at(-2))) { legs.push({ line: l, stops: [g.stops.at(-1), s] }); minutes += CHANGE; }
    else g.stops.push(s);
  }
  const real = legs.filter(g => g.stops.length > 1);
  for (const g of real) {
    const [y, z] = g.stops.slice(-2), h = hopAt.get(g.line + ':' + key(y, z));
    g.towards = h.loop ? '' : h.a === y ? h.run.at(-1) : h.run[0];
    // Branch trains carry on along the main line.
    g.towards = { 'Longxi Road': 'Jilong Road', 'Jiading Xincheng': 'Disney Resort', 'Dongchuan Road': 'Xinzhuang' }[g.towards] || g.towards;
    g.paths = g.stops.slice(1).map((s, i) => hopAt.get(g.line + ':' + key(g.stops[i], s)).path);
  }
  return { legs: real, minutes: Math.round(minutes), stops: real.reduce((n, g) => n + g.stops.length - 1, 0), changes: real.length - 1 };
}
