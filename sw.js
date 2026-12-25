// Keeps a copy of the page on the device so it opens without internet.
// When there is internet the newest files always win, because tax rules must not go stale.
const CACHE = 'tax-return-prep';
// Every file the page needs. tests/app.test.js fails if one is missing here.
const FILES = [
  './',
  'index.html',
  'manifest.json',
  'css/app.css',
  'js/apply.js',
  'js/install.js',
  'js/sample.js',
  'js/ui.js',
  'js/engine/capital-gains.js',
  'js/engine/checks.js',
  'js/engine/filing-sheet.js',
  'js/engine/foreign.js',
  'js/engine/return.js',
  'js/engine/tax.js',
  'js/engine/util.js',
  'js/readers/ais.js',
  'js/readers/broker.js',
  'js/readers/form16.js',
  'js/readers/index.js',
  'js/readers/layout.js',
  'js/readers/pdf.js',
  'js/readers/tables.js',
  'js/rules/fy2025-26.js',
  'vendor/pdf.min.js',
  'vendor/pdf.worker.min.js',
  'vendor/fonts/anek-latin-ext.woff2',
  'vendor/fonts/anek-latin.woff2',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  url.hash = '';
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const fresh = await fetch(url.href, { cache: 'no-cache' });
      if (fresh.ok) e.waitUntil(cache.put(url.href, fresh.clone()));
      return fresh;
    } catch {
      return (await cache.match(url.href, { ignoreSearch: true })) || (e.request.mode === 'navigate' && await cache.match('./')) || Response.error();
    }
  })());
});
