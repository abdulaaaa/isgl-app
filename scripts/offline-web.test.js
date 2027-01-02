/* global afterEach, beforeEach, expect, it, jest */
import { createHash, webcrypto } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { runInNewContext } from 'node:vm';

import { build } from './offline-web';

const SITE = 'https://site.example';
const SCRIPT = '/_expo/static/js/web/index-1.js';
const FONT = '/assets/fonts/PlusJakartaSans_400Regular.1.woff2';
const ICONS = '/assets/fonts/icons-subset.1.ttf';

let dist;
const write = (file, text) => {
  mkdirSync(dirname(join(dist, file)), { recursive: true });
  writeFileSync(join(dist, file), text);
};
const read = (file) => readFileSync(join(dist, file), 'utf8');
beforeEach(() => {
  dist = mkdtempSync(join(tmpdir(), 'offline-'));
  write('index.html', '<html><head></head><body>one</body></html>');
  for (const file of [SCRIPT, FONT, ICONS]) write(file, file);
  write('metadata.json', '{}');
});
afterEach(() => rmSync(dist, { recursive: true }));

const keyOf = (r) => new URL(typeof r === 'string' ? r : r.url, SITE).pathname;

/** Runs dist/sw.js with the browser's parts it uses. `online` is what the server answers. */
function worker(stores, online) {
  const handlers = {};
  const fetched = [];
  const fetch = async (r) => {
    const path = keyOf(r);
    fetched.push(path);
    const body = online(path);
    if (body === null) throw new TypeError('offline');
    return new Response(body);
  };
  const open = async (name) => {
    const store = stores.get(name) ?? new Map();
    stores.set(name, store);
    return {
      match: async (r) => store.get(keyOf(r))?.clone(),
      put: async (r, response) => void store.set(keyOf(r), response),
      addAll: async (files) => {
        for (const f of files) store.set(f, await fetch(f));
      },
    };
  };
  const caches = {
    open,
    keys: async () => [...stores.keys()],
    delete: async (name) => stores.delete(name),
    match: async (r) =>
      [...stores.values()]
        .find((s) => s.has(keyOf(r)))
        ?.get(keyOf(r))
        ?.clone(),
  };
  const unregister = jest.fn(async () => true);
  const self = {
    location: { origin: SITE },
    skipWaiting: async () => undefined,
    registration: { unregister },
    addEventListener: (type, handler) => void (handlers[type] = handler),
  };
  runInNewContext(read('sw.js'), {
    self,
    caches,
    fetch,
    crypto: webcrypto,
    URL,
    Response,
    Uint8Array,
  });
  const run = async (type) => {
    let work = Promise.resolve();
    handlers[type]?.({ waitUntil: (p) => (work = p) });
    await work;
  };
  /** What the worker answers, or 'left to the browser'. */
  const ask = async (path, mode = 'navigate', method = 'GET') => {
    let answer = null;
    const request = { url: new URL(path, SITE).href, mode, method };
    handlers.fetch?.({ request, respondWith: (p) => (answer = p) });
    return answer ? (await answer).text() : 'left to the browser';
  };
  return { run, ask, fetched, unregister };
}
const server = (path) => read(path === '/' ? 'index.html' : path);
const offline = () => null;

it('opens without a connection once it is saved, on any page of the app', async () => {
  build(dist, false);
  const stores = new Map();
  const first = worker(stores, server);
  await first.run('install');
  await first.run('activate');

  const sw = worker(stores, offline);
  expect(await sw.ask('/')).toBe(read('index.html'));
  expect(await sw.ask('/day/2027-01-02?from=x')).toBe(read('index.html'));
  for (const file of [SCRIPT, FONT, ICONS]) expect(await sw.ask(file, 'no-cors')).toBe(file);
  expect(sw.fetched).toEqual([]);
});

it('never answers for prayer times, sign-in, the API or other files', async () => {
  build(dist, false);
  const sw = worker(new Map(), server);
  await sw.run('install');
  const left = 'left to the browser';
  expect(await sw.ask('/api/refresh.json', 'cors')).toBe(left);
  expect(await sw.ask('/api/prayer-times.ics')).toBe(left);
  expect(await sw.ask('/__/auth/handler')).toBe(left);
  expect(await sw.ask('/metadata.json')).toBe(left);
  expect(await sw.ask('https://firestore.googleapis.com/v1/x', 'cors')).toBe(left);
  expect(await sw.ask('/', 'navigate', 'POST')).toBe(left);
});

it('does not save a page of another version, and keeps the one it has', async () => {
  build(dist, false);
  const stores = new Map();
  await worker(stores, server).run('install');
  const old = read('index.html');

  write('index.html', '<html><head></head><body>two</body></html>');
  build(dist, false);
  const next = worker(stores, (path) => (path === '/' ? old : server(path)));
  await expect(next.run('install')).rejects.toThrow('not the page of this version');
  expect(stores.size).toBe(1);
});

it('asks the server when nothing is saved', async () => {
  build(dist, false);
  expect(await worker(new Map(), server).ask('/')).toBe(read('index.html'));
});

it('keeps the version before, for pages that are still open, and removes older ones', async () => {
  const stores = new Map([['someone-elses', new Map()]]);
  const versions = [];
  for (const body of ['one', 'two', 'three']) {
    write('index.html', `<html><head></head><body>${body}</body></html>`);
    build(dist, false);
    versions.push(`isgl-site-${createHash('sha256').update(read('index.html')).digest('hex')}`);
    const sw = worker(stores, server);
    await sw.run('install');
    await sw.run('activate');
  }
  expect([...stores.keys()]).toEqual(['someone-elses', versions[1], versions[2]]);
});

it('prefers its own files to those of the version before', async () => {
  build(dist, false);
  const gone = '/_expo/static/js/web/gone-1.js';
  const before = [SCRIPT, gone].map((file) => [file, new Response('before')]);
  const sw = worker(new Map([['isgl-site-before', new Map(before)]]), server);
  await sw.run('install');
  expect(await sw.ask(SCRIPT, 'no-cors')).toBe(SCRIPT);
  expect(await sw.ask(gone, 'no-cors')).toBe('before');
});

it('can be turned off, which removes the copies', async () => {
  build(dist, false);
  const stores = new Map([['someone-elses', new Map()]]);
  await worker(stores, server).run('install');
  write('index.html', '<html><head></head><body>two</body></html>');
  build(dist, true);
  expect(read('index.html')).not.toContain('serviceWorker');
  const sw = worker(stores, server);
  await sw.run('activate');
  expect([...stores.keys()]).toEqual(['someone-elses']);
  expect(sw.unregister).toHaveBeenCalled();
  expect(await sw.ask('/')).toBe('left to the browser');
});

it('stops a build that is missing something', () => {
  rmSync(join(dist, FONT));
  expect(() => build(dist, false)).toThrow('Unexpected build');
});
