// Keeps the app on the device, so it opens with no signal. The build fills in
// the file lists and a version made from their contents.

const VERSION = '__VERSION__';
const FILES = ['__FILES__'];
const READER = ['__READER__'];
const CACHE = `drawer-${VERSION}`;
// The reader is large and rarely changes, so it is kept apart, and only once
// someone has used it.
const READER_CACHE = 'drawer-reader';
const SHARED = 'drawer-shared';

const here = (file) => new URL(file, self.registration.scope).href;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
  // A newer version waits until the page says so, because taking over in the
  // middle of writing a recipe would throw the words away.
});

self.addEventListener('message', (event) => {
  if (event.data === 'use-new-version') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  const keep = READER.map(here);
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (name.startsWith('drawer-') && ![CACHE, READER_CACHE, SHARED].includes(name)) await caches.delete(name);
      const reader = await caches.open(READER_CACHE);
      for (const request of await reader.keys()) if (!keep.includes(request.url)) await reader.delete(request);
      await self.clients.claim();
    })()
  );
});

// Text or photos sent here from another app's Share button (once installed).
async function receive(request) {
  const form = await request.formData();
  const cache = await caches.open(SHARED);
  for (const old of await cache.keys()) await cache.delete(old);
  const photos = form.getAll('photos').filter((p) => typeof p !== 'string');
  const words = ['title', 'text', 'url'].map((k) => form.get(k)).filter((t) => typeof t === 'string' && t);
  await cache.put(here('shared/words'), new Response(words.join('\n')));
  await Promise.all(photos.map((p, i) => cache.put(here(`shared/photo-${i}`), new Response(p, { headers: { 'content-type': p.type } }))));
  return Response.redirect(`${here('./')}#/shared`, 303);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method === 'POST' && request.url === here('share')) return event.respondWith(receive(request));
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;

  if (READER.map(here).includes(request.url)) {
    event.respondWith(
      caches.open(READER_CACHE).then(async (cache) => {
        const saved = await cache.match(request, { ignoreVary: true });
        if (saved) return saved;
        const fresh = await fetch(request);
        if (fresh.ok) event.waitUntil(cache.put(request, fresh.clone()).catch(() => undefined));
        return fresh;
      })
    );
    return;
  }
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const saved = await cache.match(request.mode === 'navigate' ? './index.html' : request, { ignoreSearch: true, ignoreVary: true });
      return saved ?? fetch(request);
    })
  );
});
