// Tells the browser about the fonts and page scripts it will need, in dist/index.html. Otherwise it
// only finds out once the main scripts have downloaded and run. Run after `expo export -p web`:
//   node scripts/preload-web.js [dist]
const { readdirSync, readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const SCRIPTS = '_expo/static/js/web';
/** Text only the Today page's script contains. Other pages load theirs when they are opened. */
const TODAY_MARK = 'countdown-time';

const dist = process.argv[2] ?? 'dist';
const files = readdirSync(dist, { recursive: true }).map((f) => f.split('\\').join('/'));
const page = join(dist, 'index.html');
const html = readFileSync(page, 'utf8');

const fonts = files.filter((f) => /\/PlusJakartaSans_[^/]+\.woff2$/.test(f));
const chunks = files.filter((f) => f.startsWith(`${SCRIPTS}/`) && f.endsWith('.js'));
const layouts = chunks.filter((f) => f.startsWith(`${SCRIPTS}/_layout-`));
const today = chunks.filter(
  (f) => !html.includes(f) && readFileSync(join(dist, f), 'utf8').includes(TODAY_MARK),
);
if (fonts.length !== 5 || layouts.length === 0 || today.length !== 1) {
  throw new Error(
    `Unexpected build: ${fonts.length} fonts, ${layouts.length} layouts, ${today.length} Today pages`,
  );
}

const tags = [
  // Where the prayer times are read from.
  '<link rel="preconnect" href="https://firestore.googleapis.com" crossorigin>',
  ...[...layouts, ...today].map((f) => `<link rel="preload" as="script" href="/${f}">`),
  // Fonts are always fetched as crossorigin, even from this site.
  ...fonts.map((f) => `<link rel="preload" as="font" type="font/woff2" href="/${f}" crossorigin>`),
];
if (html.includes(tags[1])) throw new Error('index.html already has its preloads');
writeFileSync(
  page,
  html.replace('</head>', () => `${tags.join('')}</head>`),
);
console.log(`Preloading ${fonts.length} fonts and ${layouts.length + today.length} page scripts.`);
