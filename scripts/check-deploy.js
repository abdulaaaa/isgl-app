// Stops a deploy that would put a broken or out-of-date site live. Run by `npm run deploy:web` and
// `npm run deploy:site` before anything is built:
//   node scripts/check-deploy.js
// To go ahead anyway, once you are sure: DEPLOY_ANYWAY=1 npm run deploy:web
const { execFileSync } = require('node:child_process');
const { existsSync, readFileSync } = require('node:fs');

/** The Google client id isn't here: only the Android app uses it. */
const REQUIRED = [
  'EXPO_PUBLIC_FIREBASE_API_KEY',
  'EXPO_PUBLIC_FIREBASE_PROJECT_ID',
  'EXPO_PUBLIC_FIREBASE_APP_ID',
];
/** These are for testing. In a live site they would show made-up times or reach nothing. */
const FORBIDDEN = [
  'EXPO_PUBLIC_DEMO_SCHEDULE',
  'EXPO_PUBLIC_DEMO_WEATHER',
  'EXPO_PUBLIC_FIREBASE_EMULATORS',
];

/** The settings a build would use, in the order Expo reads them: the first one found wins. */
function readSettings(env, read) {
  const found = { ...env };
  for (const file of ['.env.production.local', '.env.local', '.env.production', '.env']) {
    for (const line of (read(file) ?? '').split(/\r?\n/)) {
      const m = /^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
      if (m && found[m[1]] === undefined) found[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
    }
  }
  return found;
}

/** What is wrong, in words for whoever is deploying. */
function problems({ settings, projectId, changes, branch, behind, ahead }) {
  const list = [];
  const missing = REQUIRED.filter((name) => !settings[name]);
  if (missing.length > 0) {
    list.push(`Missing from .env.local: ${missing.join(', ')}. See .env.example.`);
  }
  const project = settings.EXPO_PUBLIC_FIREBASE_PROJECT_ID;
  if (project && project !== projectId) {
    list.push(`.env.local points at the project "${project}", not "${projectId}".`);
  }
  for (const name of FORBIDDEN) {
    if (settings[name] && settings[name] !== '0') {
      list.push(`${name} is on. It is only for testing, so take it out of .env.local.`);
    }
  }
  if (changes) list.push('There are changes that are not committed.');
  if (branch !== 'main') list.push(`You are on "${branch}", not on main.`);
  if (behind) list.push('GitHub has newer changes. Run: git pull');
  if (ahead) list.push('Some of your commits are not on GitHub yet. Push them first.');
  return list;
}

module.exports = { FORBIDDEN, problems, readSettings, REQUIRED };

if (require.main === module) {
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
  const count = (range) => Number(git('rev-list', '--count', range)) > 0;
  let behind = false;
  let ahead = false;
  try {
    git('fetch', '--quiet', 'origin', 'main');
    behind = count('HEAD..origin/main');
    ahead = count('origin/main..HEAD');
  } catch {
    console.warn('Could not ask GitHub whether this is the newest version.');
  }
  const found = problems({
    settings: readSettings(process.env, (f) => (existsSync(f) ? readFileSync(f, 'utf8') : null)),
    projectId: JSON.parse(readFileSync('.firebaserc', 'utf8')).projects.default,
    changes: git('status', '--porcelain') !== '',
    branch: git('rev-parse', '--abbrev-ref', 'HEAD'),
    behind,
    ahead,
  });
  if (found.length === 0) {
    console.log('Ready to deploy.');
  } else {
    const anyway = process.env.DEPLOY_ANYWAY === '1';
    console.error(`${anyway ? 'Deploying anyway' : 'Not deployed'}:\n- ${found.join('\n- ')}`);
    if (!anyway) {
      console.error('To go ahead anyway, once you are sure, put DEPLOY_ANYWAY=1 in front.');
      process.exit(1);
    }
  }
}
