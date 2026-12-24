import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Firebase Hosting header rules for the web app (site isgl-prayer).
const hosting = JSON.parse(readFileSync(join(__dirname, '../../firebase.json'), 'utf8'))
  .hosting as {
  headers: { source: string; headers: { key: string; value: string }[] }[];
};
const cacheFor = (source: string) =>
  hosting.headers.find((h) => h.source === source)?.headers.find((x) => x.key === 'Cache-Control')
    ?.value;

describe('hosting cache headers', () => {
  it('serves the app shell at / and at every route (no file extension) as no-cache', () => {
    // Routes like /calendar are rewritten to index.html but matched by request path, so
    // "**/*.html" alone left them on the 1-hour default and browsers showed old versions.
    expect(cacheFor('/')).toBe('no-cache');
    expect(cacheFor('**/!(*.*)')).toBe('no-cache');
    expect(cacheFor('**/*.html')).toBe('no-cache');
  });

  it('keeps the content-hashed bundles immutable', () => {
    expect(cacheFor('/_expo/static/**')).toBe('public, max-age=31536000, immutable');
  });
});
