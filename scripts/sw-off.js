// Written to dist/sw.js instead of scripts/sw.js by `OFFLINE_COPY=0 npm run deploy:site`: takes the
// saved copies of the site off every device that has one.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(names.filter((n) => n.startsWith('isgl-site-')).map((n) => caches.delete(n))),
      )
      .then(() => self.registration.unregister()),
  ),
);
