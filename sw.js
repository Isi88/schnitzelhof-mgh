/* Service Worker: Seite und Karte funktionieren auch ohne Netz. */
const VERSION = 'v1';
const SHELL = `shell-${VERSION}`;
const DATA = `data-${VERSION}`;
const FILES = [
  './', 'index.html', 'impressum.html', 'datenschutz.html', 'bildnachweise.html',
  'assets/css/style.css', 'assets/js/app.js', 'assets/js/theme.js', 'assets/js/legal.js',
  'assets/fonts/anton.woff2', 'assets/fonts/inter.woff2',
  'assets/img/logo.webp', 'assets/img/hero-schnitzel.webp',
  'data/site.json', 'data/speisekarte.json', 'data/getraenke.json',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => ![SHELL, DATA].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/admin/')) return;

  // Inhalte (JSON): erst Netz, sonst Zwischenspeicher. So sind Preisänderungen sofort sichtbar.
  if (url.pathname.includes('/data/')) {
    e.respondWith(
      fetch(req).then((res) => { const copy = res.clone(); caches.open(DATA).then((c) => c.put(req, copy)); return res; })
        .catch(() => caches.match(req)),
    );
    return;
  }
  // Rest: Zwischenspeicher zuerst, im Hintergrund aktualisieren.
  e.respondWith(
    caches.match(req).then((hit) => {
      const net = fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(SHELL).then((c) => c.put(req, copy)); }
        return res;
      }).catch(() => hit);
      return hit || net;
    }),
  );
});
