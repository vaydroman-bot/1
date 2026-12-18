/*
 * Service worker: permite instalar la app y usarla sin conexión.
 * La publicación en GitHub Pages cambia VERSION sola en cada versión nueva,
 * así los móviles descargan la actualización.
 */
const VERSION = 'gc-2026-12-12-1';
const SHELL = [
  './',
  'index.html',
  'config.js',
  'supabase.min.js',
  'local-store.js',
  'cloud-sync.js',
  'pdf-lib.min.js',
  'pdf.min.js',
  'pdf.worker.min.js',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
  'icons/favicon-32.png',
  'fonts/archivo-latin.woff2',
  'fonts/archivo-latin-ext.woff2',
];
const FONTS = /^$/; // la tipografía va incluida en la app (fonts/), ya no se pide a Google

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', e => {
  if (e.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Página: primero la red (para tener siempre la última versión), si no hay conexión, la copia guardada.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then(res => { const copy = res.clone(); caches.open(VERSION).then(c => c.put('./', copy)); return res; })
        .catch(() => caches.match('./', { ignoreSearch: true }))
    );
    return;
  }

  // Código de la app que cambia con cada versión: primero la red, como la página, para que una
  // página nueva nunca se ejecute con estos archivos antiguos. Sin conexión, la copia guardada.
  if (url.origin === location.origin && /\/(config|local-store|cloud-sync)\.js$/.test(url.pathname)) {
    e.respondWith(
      fetch(req)
        .then(res => { if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); } return res; })
        .catch(() => caches.open(VERSION).then(c => c.match(req, { ignoreSearch: true })))
    );
    return;
  }

  // Librerías, iconos y tipografías: la copia guardada al instante y se actualiza por detrás.
  if (url.origin === location.origin || FONTS.test(req.url)) {
    e.respondWith(
      caches.open(VERSION).then(async c => {
        const hit = await c.match(req, { ignoreSearch: url.origin === location.origin });
        const net = fetch(req).then(res => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }).catch(() => hit);
        return hit || net;
      })
    );
  }
});
