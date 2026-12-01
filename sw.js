// Kahlo-Quiz – Offline-Speicher. Bei Updates V hochzählen.
const V = 'kq-5';
const CORE = ['./', './index.html', './app.js?v=4', './woerter.js?v=1', './manifest.webmanifest', './icon.svg', './icon-180.png', './icon-192.png', './icon-512.png', './vorrat.json', './quiz-liste.json'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('kq-') && k !== V && k !== 'kq-fonts').map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET') return;                                   // KahloGames (POST) nie aus dem Speicher
  if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open('kq-fonts').then((c) => c.match(r).then((hit) => { const net = fetch(r).then((res) => { if (res.ok || res.type === 'opaque') c.put(r, res.clone()); return res; }).catch(() => hit); return hit || net; })));
    return;
  }
  if (u.origin !== location.origin) return;
  // Alles von hier: erst Netz (damit Updates und neue Fragen sofort da sind), ohne Netz aus dem Speicher.
  e.respondWith(fetch(r).then((res) => {
    if (res.ok) { const cp = res.clone(); caches.open(V).then((c) => c.put(r.mode === 'navigate' ? './index.html' : r, cp)); }
    return res;
  }).catch(() => caches.match(r.mode === 'navigate' ? './index.html' : r, { ignoreSearch: r.mode === 'navigate' }).then((x) => x || caches.match('./'))));
});
