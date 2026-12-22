// Network first, so a corrected dose reaches phones as soon as they are online. Cache is only for no signal.
const CACHE = 'iccu-v8';
const FILES = ['./', 'index.html', 'styles.css', 'app.js', 'calc.js', 'drugs.js', 'protocols.js', 'manifest.webmanifest', 'icon-180-red.png', 'icon-192-red.png', 'icon-512-red.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(async (c) => {
    await c.addAll(FILES);
    const index = await (await fetch('docs/index.json', { cache: 'no-cache' })).json();
    await c.addAll(['docs/index.json', ...index.docs.flatMap((d) => d.pages.map((p) => `docs/${p}`))]);
  }).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.location.origin)) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true })),
  );
});
