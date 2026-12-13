// Service worker (perfiles/web-spa/pwa.md): sin conexión. Red primero y caché de respaldo. SHELL = todos los ficheros que publica la app (un test lo comprueba).
const VERSION = '0.1.0'; // sincronizado por tools/sync-version.mjs
const CACHE = `mi-domotica-${VERSION}`;
const SHELL = [
  './',
  'index.html',
  'css/styles.css',
  'js/app.js',
  'js/version.js',
  'js/ha-client.js',
  'js/settings.js',
  'js/state-cache.js',
  'js/connection.js',
  'js/ui-settings.js',
  'js/devices.js',
  'js/favorites.js',
  'js/ui-common.js',
  'js/ui-home.js',
  'js/ui-detail.js',
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('mi-domotica-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('index.html'))),
  );
});
