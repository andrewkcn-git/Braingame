/* Brain Games — lightweight offline service worker */
const CACHE_NAME = 'brain-games-v22';
const SHELL = [
  './',
  './index.html',
  './dungeon.html',
  './little-notebook.html',
  './brain-notebook.html',
  './tingxie.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './icons/icon-maskable-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      // Cache each file on its own so one missing file never blocks installation.
      .then((cache) => Promise.all(SHELL.map((url) =>
        fetch(new Request(url, { cache: 'reload' }))
          .then((res) => (res && res.ok ? cache.put(url, res) : null))
          .catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('brain-games-') && k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function isHtml(request, url) {
  if (request.mode === 'navigate') return true;
  if (/\.html?$/i.test(url.pathname) || url.pathname.endsWith('/')) return true;
  return (request.headers.get('accept') || '').includes('text/html');
}

function isRuntimeAsset(url) {
  const scope = new URL('./', self.location.href).pathname;
  if (!url.pathname.startsWith(scope)) return false;
  const rel = url.pathname.slice(scope.length);
  return /^(audio|images|icons)\//.test(rel);
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    // Bypass the browser HTTP cache (GitHub Pages sends max-age=600) so a new push shows immediately.
    const fresh = await fetch(request.url, { cache: 'no-store', credentials: 'same-origin' });
    if (fresh && fresh.ok && fresh.type === 'basic') {
      cache.put(request, fresh.clone()).catch(() => {});
    }
    return fresh;
  } catch (err) {
    const cached = (await cache.match(request)) || (await cache.match(request, { ignoreSearch: true }));
    if (cached) return cached;
    if (request.mode === 'navigate') {
      const home = (await cache.match('./index.html')) || (await cache.match('./'));
      if (home) return home;
    }
    return new Response('Offline and this page is not cached yet.', { status: 503, headers: { 'Content-Type': 'text/plain' } });
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);
  if (cached) return cached;
  try {
    const fresh = await fetch(request);
    if (fresh && fresh.ok && fresh.type === 'basic' && fresh.status === 200) {
      cache.put(request, fresh.clone()).catch(() => {});
    }
    return fresh;
  } catch (err) {
    return new Response('', { status: 504, statusText: 'Offline' });
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  let url;
  try { url = new URL(request.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;
  // Media byte-range requests go straight to the network/HTTP cache so audio seeking keeps working.
  if (request.headers.has('range')) return;

  if (isHtml(request, url)) {
    event.respondWith(networkFirst(request));
  } else if (isRuntimeAsset(url)) {
    event.respondWith(cacheFirst(request));
  }
});
