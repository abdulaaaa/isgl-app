import {
  currentAnnouncements,
  DEFAULT_CONTENT,
  published,
  PublishedContentSchema,
  SECTION_SCHEMAS,
  SECTIONS,
  siteOf,
  type Announcement,
  type Content,
} from './content';

const TODAY = '2026-12-24';
const announcement = (over: Partial<Announcement> = {}): Announcement => ({
  id: 'a1',
  hidden: false,
  title: 'Community dinner',
  body: '',
  important: false,
  from: '2026-12-20',
  until: null,
  linkLabel: '',
  linkUrl: '',
  ...over,
});
const person = {
  id: 'p1',
  hidden: false,
  name: 'Amina Example',
  role: '',
  group: 'board',
} as const;
const team = [{ ...person, email: '' }];
const publish = (over: Partial<Content>) => published({ ...DEFAULT_CONTENT, ...over }, TODAY, 5);

describe('siteOf', () => {
  it.each([
    ['https://www.zeffy.com/en-US/donation-form/x', 'zeffy.com'],
    ['https://Example.org', 'example.org'],
    ['https://drive.google.com/file/d/1/view?usp=sharing#p', 'drive.google.com'],
    ['https://www.youtube.com/@ISGL', 'youtube.com'],
  ])('%s goes to %s', (url, site) => expect(siteOf(url)).toBe(site));

  it.each([
    'http://example.org',
    'javascript:alert(1)',
    'https://zeffy.com@evil.example/pay',
    'https://zeffy.com:pw@evil.example',
    'https://zeffy.com\\@evil.example',
    'https://z\u0435ffy.com',
    'https://localhost',
    'https://1.2.3.4',
    'https://example.org/a b',
    'https://example.org/"onclick',
    ' https://example.org',
    '',
  ])('refuses %s', (url) => expect(siteOf(url)).toBeNull());
});

describe('sections', () => {
  it('starts from content that is allowed', () => {
    for (const s of SECTIONS) {
      expect(SECTION_SCHEMAS[s].safeParse(DEFAULT_CONTENT[s]).success).toBe(true);
    }
  });
  it('refuses two items with one id, unknown fields and an end before the start', () => {
    const { announcements } = SECTION_SCHEMAS;
    const ok = (value: unknown) => announcements.safeParse(value).success;
    expect(ok([announcement()])).toBe(true);
    expect(ok([announcement(), announcement()])).toBe(false);
    expect(ok([{ ...announcement(), by: 'someone' }])).toBe(false);
    expect(ok([announcement({ until: '2026-12-19' })])).toBe(false);
    expect(ok([announcement({ until: '2026-12-20' })])).toBe(true);
  });
});

describe('published', () => {
  it('leaves out what is hidden, over or switched off', () => {
    const out = publish({
      links: DEFAULT_CONTENT.links.map((l) => ({ ...l, hidden: l.id === 'zakat' })),
      announcements: [
        announcement({ hidden: true }),
        announcement({ id: 'a2', until: '2026-12-23' }),
        announcement({ id: 'a3', until: TODAY }),
      ],
      school: { ...DEFAULT_CONTENT.school, hidden: true },
      team: { hidden: true, people: team },
    });
    expect(out.links.map((l) => l.id)).not.toContain('zakat');
    expect(out.announcements.map((a) => a.id)).toEqual(['a3']);
    expect(out.school).toBeNull();
    expect(JSON.stringify(out)).not.toContain('Amina');
    expect(JSON.stringify(out)).not.toContain('hidden');
  });
  it('shows only the people who aren\u2019t hidden once the team is on', () => {
    const people = [...team, { ...team[0]!, id: 'p2', name: 'Bilal Example', hidden: true }];
    const out = publish({ team: { hidden: false, people } });
    expect(out.team.map((p) => p.name)).toEqual(['Amina Example']);
  });
  it('is what the app accepts, with room for fields added later', () => {
    const out = publish({
      announcements: [announcement()],
      team: { hidden: false, people: team },
    });
    expect(PublishedContentSchema.parse(out)).toEqual(out);
    expect(PublishedContentSchema.parse({ ...out, later: 1 })).toEqual(out);
  });
});

it('shows today\u2019s announcements, important ones first, then the newest', () => {
  const all = [
    announcement({ id: 'old', from: '2026-12-01' }),
    announcement({ id: 'new', from: TODAY }),
    announcement({ id: 'future', from: '2026-12-25' }),
    announcement({ id: 'over', until: '2026-12-23' }),
    announcement({ id: 'important', from: '2026-11-01', important: true }),
  ];
  expect(currentAnnouncements(all, TODAY).map((a) => a.id)).toEqual(['important', 'new', 'old']);
});
