// Keeps the app itself on the phone. Map tiles are handled in basemap.js.
const CACHE = 'shanghai-app-v10', LIB = 'https://cdn.jsdelivr.net/npm/maplibre-gl@4.7.1/dist/maplibre-gl';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'geo.js', 'names.js', 'metro.js', 'metro-ui.js', 'metro-data.js', 'store.js', 'picture.js', 'basemap.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', LIB + '.js', LIB + '.css'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('shanghai-app-') && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || (u.origin !== location.origin && !u.href.startsWith(LIB))) return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    if (u.href.startsWith(LIB) && hit) return hit;
    // Newest version when online, saved copy when not.
    try { const r = await fetch(e.request, { signal: AbortSignal.timeout(hit ? 3000 : 30000) }); if (r.ok) c.put(e.request, r.clone()); return r.ok || !hit ? r : hit; }
    catch (err) { if (hit) return hit; throw err; }
  }));
});
