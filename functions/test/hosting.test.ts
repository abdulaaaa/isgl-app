import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Firebase Hosting header rules for the web app (site isgl-prayer).
const hosting = JSON.parse(readFileSync(join(__dirname, '../../firebase.json'), 'utf8'))
  .hosting as {
  ignore: string[];
  rewrites: { source: string; function?: { functionId: string; region: string } }[];
  headers: { source: string; headers: { key: string; value: string }[] }[];
};
const cacheFor = (source: string) =>
  hosting.headers.find((h) => h.source === source)?.headers.find((x) => x.key === 'Cache-Control')
    ?.value;

it('deploys every function the app calls along with the site', () => {
  const root = join(__dirname, '../..');
  const { scripts } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const index = readFileSync(join(root, 'functions/src/index.ts'), 'utf8');
  const callables = [...index.matchAll(/^export \{ (.+) \} from/gm)].flatMap((m) =>
    m[1]!.split(', '),
  );
  expect(callables).toHaveLength(6);
  for (const name of callables) expect(scripts['deploy:web']).toContain(`functions:${name},`);
});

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

describe('hosting safety headers', () => {
  const everywhere = Object.fromEntries(
    hosting.headers.find((h) => h.source === '**')!.headers.map((h) => [h.key, h.value]),
  );

  it('lets only ISGL sites show the app inside a page', () => {
    expect(everywhere['Content-Security-Policy']).toMatch(/^frame-ancestors 'self' https:/);
    expect(everywhere['Content-Security-Policy']).not.toMatch(/ \*|http:/);
    // Google sign-in opens a window that has to be able to answer.
    expect(everywhere).not.toHaveProperty('Cross-Origin-Opener-Policy');
    expect(everywhere['X-Content-Type-Options']).toBe('nosniff');
  });

  it('never uploads source maps', () => {
    expect(hosting.ignore).toContain('**/*.map');
  });
});

describe('hosting rewrites', () => {
  it('sends the MSA events path to its function, ahead of the app shell', () => {
    expect(hosting.rewrites[0]).toEqual({
      source: '/api/msa-events.json',
      function: { functionId: 'msaEvents', region: 'us-central1' },
    });
  });

  it('sends the khateeb refresh path to its function, ahead of the app shell', () => {
    const at = (source: string) => hosting.rewrites.findIndex((r) => r.source === source);
    expect(hosting.rewrites[at('/api/refresh.json')]).toEqual({
      source: '/api/refresh.json',
      function: { functionId: 'refreshKhateebs', region: 'us-central1' },
    });
    expect(at('/api/refresh.json')).toBeLessThan(at('**/!(*.*)'));
  });

  it('sends the prayer calendar feed to its function, ahead of the app shell', () => {
    const at = (source: string) => hosting.rewrites.findIndex((r) => r.source === source);
    expect(hosting.rewrites[at('/api/prayer-times.ics')]).toEqual({
      source: '/api/prayer-times.ics',
      function: { functionId: 'prayerCalendar', region: 'us-central1' },
    });
    expect(at('/api/prayer-times.ics')).toBeGreaterThanOrEqual(0);
    expect(at('/api/prayer-times.ics')).toBeLessThan(at('**/!(*.*)'));
  });

  it('deploys every rewritten function together with the site, so no path points at nothing', () => {
    const pkg = JSON.parse(readFileSync(join(__dirname, '../../package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    };
    expect(pkg.scripts['deploy:web']).toContain(
      '--only functions:msaEvents,functions:refreshKhateebs,functions:prayerCalendar,functions:fobMember,functions:fobAdmin,functions:serviceMember,functions:serviceAdmin,functions:contentAdmin,functions:registerAdmin,hosting',
    );
  });
});
