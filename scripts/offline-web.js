// Writes dist/sw.js, which keeps a copy of the site on the device (see scripts/sw.js), and has the
// page start it. Run last, after scripts/preload-web.js, because it records exactly what the page is:
//   node scripts/offline-web.js [dist]
// With OFFLINE_COPY=0 it writes one that removes the copies again.
/* global __dirname */
const { createHash } = require('node:crypto');
const { readdirSync, readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

// After the page has loaded, so that saving never competes with showing the prayer times.
const START = `<script>if('serviceWorker' in navigator)addEventListener('load',()=>setTimeout(()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}),3000))</script>`;

/** Every script, the fonts for text and icons, and the logos. */
const isNeeded = (file) =>
  /^_expo\/static\/.+\.(js|css)$/.test(file) ||
  /^assets\/.+(\.woff2|\/icons-subset\.[^/]*ttf|\/brand\/[^/]+\.png)$/.test(file);

function build(dist, off) {
  const page = join(dist, 'index.html');
  const html = readFileSync(page, 'utf8');
  if (html.includes(START)) throw new Error('index.html already starts the offline copy');
  if (off) {
    writeFileSync(join(dist, 'sw.js'), readFileSync(join(__dirname, 'sw-off.js')));
    return null;
  }
  const withStart = html.replace('</head>', () => `${START}</head>`);
  if (withStart === html) throw new Error('index.html has no </head>');
  writeFileSync(page, withStart);
  const files = readdirSync(dist, { recursive: true })
    .map((f) => f.split('\\').join('/'))
    .filter(isNeeded)
    .sort();
  const has = (pattern) => files.some((f) => pattern.test(f));
  if (!has(/\.js$/) || !has(/\.woff2$/) || !has(/icons-subset/)) {
    throw new Error(`Unexpected build: ${files.length} files to keep`);
  }
  const hash = createHash('sha256').update(withStart).digest('hex');
  const worker = readFileSync(join(__dirname, 'sw.js'), 'utf8')
    .replace("'__PAGE_HASH__'", () => JSON.stringify(hash))
    .replace("['__FILES__']", () => JSON.stringify(files.map((f) => `/${f}`)));
  if (/'__(PAGE_HASH|FILES)__'/.test(worker)) throw new Error('scripts/sw.js was not filled in');
  writeFileSync(join(dist, 'sw.js'), worker);
  return files.length;
}

module.exports = { build };

if (require.main === module) {
  const kept = build(process.argv[2] ?? 'dist', process.env.OFFLINE_COPY === '0');
  console.log(
    kept === null ? 'Offline copies will be removed.' : `Offline copy: the page and ${kept} files.`,
  );
}
