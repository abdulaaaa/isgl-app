// Tells the browser about the fonts and page scripts it will need, in dist/index.html. Otherwise it
// only finds out once the main scripts have downloaded and run. Run after `expo export -p web`:
//   node scripts/preload-web.js [dist]
const { execFileSync } = require('node:child_process');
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

const rc = JSON.parse(readFileSync('.firebaserc', 'utf8'));
// Runs in the page: asks for this month's and next month's prayer times at once, instead of after
// the app has started. src/data/earlySchedule.web.ts picks the answers up; without them, the app
// asks itself.
const askEarly = (projectId, timeZone) => {
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: 'numeric' });
    const [m, y] = parts.format(new Date()).split('/').map(Number);
    const stop = new AbortController();
    setTimeout(() => stop.abort(), 5000);
    const months = {};
    let saved = '';
    try {
      saved = localStorage.getItem('isgl\\query-cache') ?? '';
    } catch {
      // Storage is blocked, so nothing is saved.
    }
    for (const next of [0, 1]) {
      const month = new Date(Date.UTC(y, m - 1 + next, 1)).toISOString().slice(0, 7);
      // A saved month is shown at once, and downloaded again only if it has changed.
      if (new RegExp(`"schedule",\\d+,"${month}"`).test(saved)) continue;
      months[month] = fetch(
        `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/schedules/${month}`,
        { signal: stop.signal },
      )
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
    }
    window.__isglEarly = { project: projectId, at: Date.now(), months };
  } catch {
    // The app asks for the times itself.
  }
};

/** Which commit this was built from, kept out of the scripts so that they only change with the code. */
function version() {
  try {
    const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
    return (
      git('rev-parse', '--short=12', 'HEAD') + (git('status', '--porcelain') ? '-changed' : '')
    );
  } catch {
    return 'unknown';
  }
}

const tags = [
  // Where the prayer times are read from.
  '<link rel="preconnect" href="https://firestore.googleapis.com" crossorigin>',
  `<script>(${askEarly})('${rc.projects.default}','America/Indiana/Indianapolis')</script>`,
  ...[...layouts, ...today].map((f) => `<link rel="preload" as="script" href="/${f}">`),
  // Fonts are always fetched as crossorigin, even from this site.
  ...fonts.map((f) => `<link rel="preload" as="font" type="font/woff2" href="/${f}" crossorigin>`),
  // Read by scripts/check-live.js.
  `<meta name="isgl-version" content="${version()}">`,
];
if (html.includes(tags[1])) throw new Error('index.html already has its preloads');
writeFileSync(
  page,
  html.replace('</head>', () => `${tags.join('')}</head>`),
);
console.log(`Preloading ${fonts.length} fonts and ${layouts.length + today.length} page scripts.`);
