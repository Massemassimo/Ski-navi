// Speichert alle Dateien der Karte auf dem Gerät. Bei jeder Änderung an der Seite V erhöhen.
const V = 'pk-5';
const FILES = ['./', 'index.html', 'app.css', 'app.js', 'route.js', 'track.js', 'say.js', 'manifest.webmanifest', 'icon-192.png', 'vendor/leaflet.js', 'vendor/leaflet.css',
  'vendor/barlow-latin-500-normal.woff2', 'vendor/barlow-latin-600-normal.woff2', 'vendor/barlow-latin-700-normal.woff2', 'data/map.json', 'data/status.json', 'data/hours.json', 'data/relief.webp'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('pk-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(V).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
