// Keeps a copy of the website on the device, so that it opens at once and without a connection.
// scripts/offline-web.js fills in the two values below and writes this to dist/sw.js.
//
// Each copy is one whole version: its page and all its scripts. A newer version is fetched in the
// background and shown the next time the site is opened. Prayer times, sign-in and everything under
// /api are never answered from here.
const PAGE_HASH = '__PAGE_HASH__';
const FILES = ['__FILES__'];

const PREFIX = 'isgl-site-';
const CURRENT = PREFIX + PAGE_HASH;

const hex = (buffer) =>
  [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');

/** Just after a deploy the server can still send the page before, whose scripts are others. */
async function fetchPage() {
  const page = await fetch('/', { cache: 'no-store' });
  const body = await page.arrayBuffer();
  const hash = hex(await crypto.subtle.digest('SHA-256', body));
  if (!page.ok || hash !== PAGE_HASH) throw new Error('This is not the page of this version');
  return new Response(body, { headers: page.headers });
}

async function install() {
  const page = await fetchPage();
  const cache = await caches.open(CURRENT);
  await cache.addAll(FILES);
  // Last, because the page is only answered from here once it is saved.
  await cache.put('/', page);
  await self.skipWaiting();
}

/** The version before is kept: a page that is still open may yet need its scripts. */
async function removeOld() {
  const others = (await caches.keys()).filter((n) => n.startsWith(PREFIX) && n !== CURRENT);
  await Promise.all(others.slice(0, -1).map((n) => caches.delete(n)));
}

/** From this version's copy, or else, for a page that is still open, the one before. */
async function saved(request) {
  try {
    const current = await caches.open(CURRENT);
    const options = { ignoreVary: true };
    return (await current.match(request, options)) ?? (await caches.match(request, options));
  } catch {
    return undefined; // Storage is blocked or damaged, so the server is asked.
  }
}

async function savedPage(request) {
  const page = await caches
    .open(CURRENT)
    .then((c) => c.match('/'))
    .catch(() => undefined);
  return page ?? fetch(request);
}

const savedFile = async (request) => (await saved(request)) ?? fetch(request);

self.addEventListener('install', (e) => e.waitUntil(install()));
self.addEventListener('activate', (e) => e.waitUntil(removeOld()));
self.addEventListener('fetch', (e) => {
  const { request } = e;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    // Firebase signs people in under /__/, and a name with a dot is a file.
    if (/^\/(__|api)\//.test(url.pathname) || url.pathname.includes('.')) return;
    e.respondWith(savedPage(request));
  } else if (/^\/(_expo\/static|assets)\//.test(url.pathname)) {
    e.respondWith(savedFile(request));
  }
});
