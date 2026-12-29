const { problems, readSettings, REQUIRED } = require('./check-deploy') as {
  problems: (state: object) => string[];
  readSettings: (env: object, read: (file: string) => string | null) => Record<string, string>;
  REQUIRED: string[];
};

const good = {
  settings: {
    ...Object.fromEntries(REQUIRED.map((name) => [name, 'x'])),
    EXPO_PUBLIC_FIREBASE_PROJECT_ID: 'live',
  },
  projectId: 'live',
  changes: false,
  branch: 'main',
  behind: false,
  ahead: false,
};

it('lets a complete, up-to-date main through', () => {
  expect(problems(good)).toEqual([]);
});

it.each([
  ['a missing setting', { settings: {} }, /Missing from \.env\.local: .*API_KEY/],
  [
    'another project',
    { settings: { ...good.settings, EXPO_PUBLIC_FIREBASE_PROJECT_ID: 'other' } },
    /"other", not "live"/,
  ],
  [
    'made-up times',
    { settings: { ...good.settings, EXPO_PUBLIC_DEMO_SCHEDULE: '1' } },
    /DEMO_SCHEDULE is on/,
  ],
  ['uncommitted changes', { changes: true }, /not committed/],
  ['another branch', { branch: 'try' }, /not on main/],
  ['an old copy', { behind: true }, /git pull/],
  ['unpushed commits', { ahead: true }, /not on GitHub/],
])('stops %s', (_name, change, message) => {
  const found = problems({ ...good, ...change });
  expect(found).toHaveLength(1);
  expect(found[0]).toMatch(message);
});

it('reads settings as Expo does: the environment first, then .env.local', () => {
  const files: Record<string, string> = {
    '.env.local': 'A=1\nexport B="two words"\n# C=3\nD=\n',
    '.env': 'A=9\nE=5',
  };
  expect(readSettings({ B: 'env' }, (f) => files[f] ?? null)).toEqual({
    A: '1',
    B: 'env',
    D: '',
    E: '5',
  });
});

it('does not ask for the Google client id, which only the Android app uses', () => {
  expect(REQUIRED).not.toContain('EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID');
  expect(problems(good)).toEqual([]);
});
