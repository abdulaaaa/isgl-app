// Looks at the live site after a deploy, reading only what any visitor can:
//   node scripts/check-live.js [address]
const { createHash } = require('node:crypto');
const { existsSync, readFileSync } = require('node:fs');

const site = (process.argv[2] ?? 'https://isgl-prayer.web.app').replace(/\/$/, '');
const project = JSON.parse(readFileSync('.firebaserc', 'utf8')).projects.default;
const version = (html) => /<meta name="isgl-version" content="([^"]+)"/.exec(html)?.[1];
const failed = [];

async function check(name, run) {
  try {
    console.log(`ok    ${name}${(await run()) ?? ''}`);
  } catch (e) {
    failed.push(name);
    console.error(`FAIL  ${name}: ${e.message}`);
  }
}
const get = async (url) => {
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000), cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res;
};
const month = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Indiana/Indianapolis',
  year: 'numeric',
  month: '2-digit',
})
  .format(new Date())
  .slice(0, 7);
const firestore = `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents`;

(async () => {
  let html = '';
  await check('the page opens', async () => void (html = await (await get(`${site}/`)).text()));
  await check('it is the version just built', async () => {
    if (!existsSync('dist/index.html')) return ' (skipped: nothing is built here)';
    const [built, live] = [version(readFileSync('dist/index.html', 'utf8')), version(html)];
    if (!live || built !== live) throw new Error(`live is ${live ?? 'older'}, built is ${built}`);
    return `: ${live}`;
  });
  await check('the copy kept on phones is of this version', async () => {
    const worker = await (await get(`${site}/sw.js`)).text();
    if (!worker.includes('PAGE_HASH')) return ' (skipped: it is turned off)';
    const hash = createHash('sha256').update(html).digest('hex');
    if (!worker.includes(hash)) throw new Error('it is of another version');
  });
  await check('its scripts load', async () => {
    const scripts = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]);
    if (scripts.length === 0) throw new Error('none found');
    for (const src of scripts) await get(new URL(src, site));
  });
  await check(`prayer times for ${month} are there`, () =>
    get(`${firestore}/schedules/${month}`).then(() => undefined),
  );
  await check('the times were updated in the last two days', async () => {
    const doc = await (await get(`${firestore}/meta/sync`)).json();
    const at = Date.parse(doc.fields?.lastSyncedAt?.stringValue);
    if (!(Date.now() - at < 48 * 3_600_000)) throw new Error('the nightly sync is not working');
  });
  await check('the calendar feed answers', () =>
    get(`${site}/api/prayer-times.ics`).then(() => undefined),
  );
  if (failed.length > 0) process.exitCode = 1;
})();
