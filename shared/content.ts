// What the masjid tells people: links, announcements, Sunday School, documents, magazine and team.
// Used by Firebase functions and the app. Pure TS + zod only (no React / React Native).
import { z } from 'zod';

import { DateStringSchema } from './schema';

/** The site a link goes to, or null unless it is a plain https address with nothing hidden in it. */
export function siteOf(url: string): string | null {
  // By hand rather than with URL, which forgives what this must refuse: another scheme, a user name
  // before the real site, or letters that only look like Latin ones.
  const m = /^https:\/\/((?:[a-z0-9-]+\.)+[a-z]{2,})(?:[/?#][^\s\\"'<>`]*)?$/i.exec(url);
  return m ? m[1]!.toLowerCase().replace(/^www\./, '') : null;
}

const text = (max: number) => z.string().trim().max(max);
const needed = (max: number) => text(max).min(1);
const LinkUrl = z
  .string()
  .trim()
  .max(500)
  .refine((url) => siteOf(url) !== null, 'expected an https link');
const optional = <T extends z.ZodType>(schema: T) => z.union([z.literal(''), schema]);
const Email = z.email().max(254);

const item = {
  id: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/),
  /** Kept for later, but not shown to anyone. */
  hidden: z.boolean(),
};

export const TEAM_GROUPS = [
  { key: 'board', label: 'Board of Trustees' },
  { key: 'executive', label: 'Executive Committee' },
  { key: 'coordinators', label: 'Committee Coordinators' },
  { key: 'volunteers', label: 'Volunteers' },
] as const;
export type TeamGroup = (typeof TEAM_GROUPS)[number]['key'];

export const LinkSchema = z.strictObject({
  ...item,
  /** Giving money, or finding ISGL elsewhere. */
  group: z.enum(['give', 'follow']),
  label: needed(60),
  detail: text(120),
  url: LinkUrl,
});
const announcement = {
  ...item,
  title: needed(100),
  body: text(2000),
  important: z.boolean(),
  /** First and last day it shows, by the calendar at the masjid. */
  from: DateStringSchema,
  until: DateStringSchema.nullable(),
  linkLabel: text(40),
  linkUrl: optional(LinkUrl),
};
export const AnnouncementSchema = z
  .strictObject(announcement)
  .refine((a) => a.until === null || a.until >= a.from, { path: ['until'] });
export const DocumentSchema = z.strictObject({
  ...item,
  title: needed(100),
  category: text(60),
  detail: text(200),
  url: LinkUrl,
});
export const IssueSchema = z.strictObject({
  ...item,
  title: needed(100),
  date: DateStringSchema,
  url: LinkUrl,
});
export const PersonSchema = z.strictObject({
  ...item,
  name: needed(100),
  role: text(80),
  group: z.enum(TEAM_GROUPS.map((g) => g.key) as [TeamGroup, ...TeamGroup[]]),
  email: optional(Email),
});
const Day = optional(DateStringSchema);
const TermSchema = z.strictObject({
  starts: Day,
  ends: Day,
  /** Online registration. */
  opens: Day,
  closes: Day,
  /** Registration at the masjid. */
  onsite: Day,
});
export const SchoolSchema = z.strictObject({
  hidden: z.boolean(),
  year: text(40),
  timing: text(120),
  fall: TermSchema,
  spring: TermSchema,
  registerUrl: optional(LinkUrl),
  email: optional(Email),
});

export type ContentLink = z.infer<typeof LinkSchema>;
export type Announcement = z.infer<typeof AnnouncementSchema>;
export type ContentDocument = z.infer<typeof DocumentSchema>;
export type Issue = z.infer<typeof IssueSchema>;
export type Person = z.infer<typeof PersonSchema>;
export type School = z.infer<typeof SchoolSchema>;
export type Term = z.infer<typeof TermSchema>;

const list = <T extends z.ZodType<{ id: string }>>(schema: T, max: number) =>
  z
    .array(schema)
    .max(max)
    .refine((all) => new Set(all.map((x) => x.id)).size === all.length, 'ids must differ');

/** The limits keep the whole of it far below the 1 MB one Firestore document may hold. */
export const SECTION_SCHEMAS = {
  links: list(LinkSchema, 30),
  announcements: list(AnnouncementSchema, 30),
  school: SchoolSchema,
  documents: list(DocumentSchema, 100),
  issues: list(IssueSchema, 100),
  team: z.strictObject({ hidden: z.boolean(), people: list(PersonSchema, 100) }),
} as const;
export type Section = keyof typeof SECTION_SCHEMAS;
export const SECTIONS = Object.keys(SECTION_SCHEMAS) as Section[];
export type SectionValue<S extends Section> = z.infer<(typeof SECTION_SCHEMAS)[S]>;
export type Content = { [S in Section]: SectionValue<S> };

// What everyone may read

const open = <T extends z.ZodRawShape & { hidden: z.ZodBoolean }>({ hidden: _, ...shape }: T) =>
  z.object(shape);
/** `meta/content`. Fields this version doesn't know are dropped, so later ones can add some. */
export const PublishedContentSchema = z.object({
  schemaVersion: z.literal(1),
  updatedAt: z.number(),
  links: z.array(open(LinkSchema.shape)),
  announcements: z.array(open(announcement)),
  school: open(SchoolSchema.shape).nullable(),
  documents: z.array(open(DocumentSchema.shape)),
  issues: z.array(open(IssueSchema.shape)),
  team: z.array(open(PersonSchema.shape)),
});
type Open<T> = Omit<T, 'hidden'>;
export type PublishedContent = {
  schemaVersion: 1;
  updatedAt: number;
  links: Open<ContentLink>[];
  announcements: Open<Announcement>[];
  school: Open<School> | null;
  documents: Open<ContentDocument>[];
  issues: Open<Issue>[];
  team: Open<Person>[];
};

/** The one way anything becomes public. */
export function published(content: Content, today: string, now: number): PublishedContent {
  const strip = <T extends { hidden: boolean }>({ hidden: _, ...rest }: T): Open<T> => rest;
  const shown = <T extends { hidden: boolean }>(all: T[]) =>
    all.filter((x) => !x.hidden).map(strip);
  const { school, team } = content;
  return {
    schemaVersion: 1,
    updatedAt: now,
    links: shown(content.links),
    announcements: shown(content.announcements.filter((a) => !isOver(a, today))),
    school: school.hidden ? null : strip(school),
    documents: shown(content.documents),
    issues: shown(content.issues),
    team: team.hidden ? [] : shown(team.people),
  };
}

const isOver = (a: Pick<Announcement, 'until'>, today: string) =>
  a.until !== null && a.until < today;

/** Those to show today: important ones first, then the newest. */
export const currentAnnouncements = (all: Open<Announcement>[], today: string) =>
  all
    .filter((a) => a.from <= today && !isOver(a, today))
    .sort((a, b) => Number(b.important) - Number(a.important) || b.from.localeCompare(a.from));

const NO_TERM: Term = { starts: '', ends: '', opens: '', closes: '', onsite: '' };
const follow = (id: string, label: string, detail: string, url: string): ContentLink => ({
  id,
  hidden: false,
  group: 'follow',
  label,
  detail,
  url,
});

/** ISGL's own public links and school details, shown until a lead first changes something. */
export const DEFAULT_CONTENT: Content = {
  links: [
    {
      id: 'sadaqah',
      hidden: false,
      group: 'give',
      label: 'Sadaqah / General donation',
      detail: 'Supports the masjid and its services',
      url: 'https://www.zeffy.com/en-US/donation-form/isgl-ramadan-2026-upgrade-masjid-security',
    },
    {
      id: 'zakat',
      hidden: false,
      group: 'give',
      label: 'Zakat',
      detail: 'Kept separate from general donations',
      url: 'https://www.zeffy.com/en-US/donation-form/isgl-zakat-fund',
    },
    follow('website', 'Website', 'masjidisgl.org', 'https://www.masjidisgl.org/index'),
    follow(
      'whatsapp',
      'WhatsApp',
      'Community group',
      'https://chat.whatsapp.com/JMx34hO6ULKJ9UBfGJNoxs',
    ),
    follow(
      'facebook',
      'Facebook',
      'ISGL\u2019s private group',
      'https://www.facebook.com/groups/isglmasjid',
    ),
    follow('instagram', 'Instagram', '@isgllafayette', 'https://www.instagram.com/isgllafayette/'),
    follow('youtube', 'YouTube', '@ISGL', 'https://www.youtube.com/@ISGL'),
  ],
  announcements: [],
  school: {
    hidden: false,
    // From ISGL's own page, linked below. They decide which Sundays have school on the calendar
    // and a later Dhuhr iqamah, so a lead should set each new year's dates in the app.
    year: '2026\u20132027',
    timing: 'Sundays 10:45 AM \u2013 2:00 PM',
    fall: { ...NO_TERM, starts: '2026-09-13', ends: '2026-12-15' },
    spring: { ...NO_TERM, starts: '2027-01-11', ends: '2027-05-05', opens: '2027-01-01' },
    registerUrl: 'https://www.masjidisgl.org/ieb',
    email: 'ieb@masjidisgl.org',
  },
  documents: [],
  issues: [],
  // Off in the portal too. People's names go in only when a lead adds them.
  team: { hidden: true, people: [] },
};

// Calls to `contentAdmin`

export const contentActionSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('read') }),
  z.strictObject({
    action: z.literal('save'),
    section: z.enum(SECTIONS as [Section, ...Section[]]),
    /** The version it was edited from, so nobody overwrites a change they haven't seen. */
    version: z.number().int().nonnegative(),
    /** Checked against the section's own schema. */
    value: z.unknown(),
  }),
]);
export type ContentState = {
  content: Content;
  versions: Record<Section, number>;
};
