// What a lead fills in for each kind of item, and how it is checked.
import type { z } from 'zod';

import {
  AnnouncementSchema,
  DocumentSchema,
  IssueSchema,
  LinkSchema,
  PersonSchema,
  SchoolSchema,
  siteOf,
  TEAM_GROUPS,
  type Content,
  type Section,
} from '../../../shared/content';
import type { IconName } from '../../ui/Icon';
import { dayText } from '../info/words';

export type Values = Record<string, string | boolean>;
type Base = { key: string; label: string; hint?: string };
export type Field =
  | (Base & { type: 'text' | 'long' | 'email' | 'url' | 'day'; max: number })
  | (Base & { type: 'switch' })
  | (Base & { type: 'choice'; options: readonly { key: string; label: string }[] })
  | { type: 'heading'; key: string; label: string };

const DAY = 'Month/day/year, like 9/13/2026';
const day = (key: string, label: string, hint = DAY): Field => ({
  key,
  label,
  hint,
  type: 'day',
  max: 10,
});
const title: Field = { key: 'title', label: 'Title', type: 'text', max: 100 };
const FILE_LINK =
  'Put the file on Google Drive, let anyone with the link see it, then paste its link.';

export type ListSection = Exclude<Section, 'school'>;
type ListSpec = {
  icon: IconName;
  label: string;
  detail: string;
  /** "Add a link" */
  one: string;
  fields: Field[];
  schema: z.ZodType;
  /** What a new one starts with. */
  blank: (today: string) => Values;
  title: (v: Values) => string;
  summary: (v: Values) => string;
  /** The order leads put them in is the order people see. */
  ordered: boolean;
};

const site = (v: Values) => siteOf(String(v.url)) ?? '';
export const LISTS: Record<ListSection, ListSpec> = {
  announcements: {
    icon: 'announce',
    label: 'Announcements',
    detail: 'Shown at the top of Today',
    one: 'an announcement',
    fields: [
      title,
      { key: 'body', label: 'Message (optional)', type: 'long', max: 2000 },
      { key: 'important', label: 'Important', hint: 'Shown first', type: 'switch' },
      day('from', 'First day'),
      day('until', 'Last day (optional)', 'It stops showing after this day'),
      { key: 'linkUrl', label: 'Link (optional)', type: 'url', max: 500 },
      { key: 'linkLabel', label: 'Words on the link (optional)', type: 'text', max: 40 },
    ],
    schema: AnnouncementSchema,
    blank: (today) => ({
      title: '',
      body: '',
      important: false,
      from: dayInput(today),
      until: '',
      linkUrl: '',
      linkLabel: '',
    }),
    title: (v) => String(v.title),
    summary: (v) =>
      `${dayText(String(v.from))}${v.until ? ` to ${dayText(String(v.until))}` : ', until you hide it'}`,
    ordered: false,
  },
  links: {
    icon: 'give',
    label: 'Giving and links',
    detail: 'Donations, website and social media',
    one: 'a link',
    fields: [
      {
        key: 'group',
        label: 'What is it for?',
        type: 'choice',
        options: [
          { key: 'give', label: 'Giving' },
          { key: 'follow', label: 'Following ISGL' },
        ],
      },
      { key: 'label', label: 'Name', type: 'text', max: 60 },
      { key: 'detail', label: 'Short description (optional)', type: 'text', max: 120 },
      { key: 'url', label: 'Link', type: 'url', max: 500 },
    ],
    schema: LinkSchema,
    blank: () => ({ group: 'follow', label: '', detail: '', url: '' }),
    title: (v) => String(v.label),
    summary: (v) => `${v.group === 'give' ? 'Giving' : 'Following ISGL'} \u00B7 ${site(v)}`,
    ordered: true,
  },
  documents: {
    icon: 'document',
    label: 'Documents',
    detail: 'Policies, forms and resources',
    one: 'a document',
    fields: [
      title,
      { key: 'category', label: 'Heading it goes under (optional)', type: 'text', max: 60 },
      { key: 'detail', label: 'Short description (optional)', type: 'text', max: 200 },
      { key: 'url', label: 'Link', hint: FILE_LINK, type: 'url', max: 500 },
    ],
    schema: DocumentSchema,
    blank: () => ({ title: '', category: '', detail: '', url: '' }),
    title: (v) => String(v.title),
    summary: (v) => [v.category, site(v)].filter(Boolean).join(' \u00B7 '),
    ordered: true,
  },
  issues: {
    icon: 'magazine',
    label: 'Magazine',
    detail: 'Each issue as a link to its PDF',
    one: 'an issue',
    fields: [
      title,
      day('date', 'Date of the issue'),
      { key: 'url', label: 'Link', hint: FILE_LINK, type: 'url', max: 500 },
    ],
    schema: IssueSchema,
    blank: (today) => ({ title: '', date: dayInput(today), url: '' }),
    title: (v) => String(v.title),
    summary: (v) => `${dayText(String(v.date))} \u00B7 ${site(v)}`,
    ordered: false,
  },
  team: {
    icon: 'group',
    label: 'Our team',
    detail: 'The people who serve ISGL',
    one: 'a person',
    fields: [
      { key: 'name', label: 'Name', type: 'text', max: 100 },
      { key: 'group', label: 'Group', type: 'choice', options: TEAM_GROUPS },
      { key: 'role', label: 'Role (optional)', type: 'text', max: 80 },
      {
        key: 'email',
        label: 'Email (optional)',
        hint: 'Anyone will be able to see this',
        type: 'email',
        max: 254,
      },
    ],
    schema: PersonSchema,
    blank: () => ({ name: '', group: 'executive', role: '', email: '' }),
    title: (v) => String(v.name),
    summary: (v) =>
      [v.role, TEAM_GROUPS.find((g) => g.key === v.group)?.label].filter(Boolean).join(' \u00B7 '),
    ordered: true,
  },
};

const term = (key: 'fall' | 'spring', label: string): Field[] => [
  { type: 'heading', key, label },
  day(`${key}.starts`, `${label}: first class`),
  day(`${key}.ends`, `${label}: last class`),
  day(`${key}.opens`, `${label}: online registration opens`),
  day(`${key}.closes`, `${label}: online registration closes`),
  day(`${key}.onsite`, `${label}: registration at the masjid`),
];
export const SCHOOL = {
  icon: 'school' as IconName,
  label: 'Sunday School',
  detail: 'Dates, times and registration',
  fields: [
    { key: 'timing', label: 'Class times', type: 'text', max: 120 },
    { key: 'year', label: 'School year (optional)', type: 'text', max: 40 },
    { key: 'registerUrl', label: 'Registration link (optional)', type: 'url', max: 500 },
    { key: 'email', label: 'Email for questions (optional)', type: 'email', max: 254 },
    ...term('fall', 'Fall'),
    ...term('spring', 'Spring'),
    { key: 'hidden', label: 'Hide this page', type: 'switch' },
  ] as Field[],
  schema: SchoolSchema,
};

/** Every section, most often changed first. */
export const ORDER: Section[] = ['announcements', 'links', 'school', 'documents', 'issues', 'team'];
export const HIDDEN: Field = {
  key: 'hidden',
  label: 'Hide it for now',
  hint: 'Only leads will see it',
  type: 'switch',
};

/** "2026-09-13" as "9/13/2026", the way it is typed. */
export function dayInput(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return date ? `${m}/${d}/${y}` : '';
}
/** What was typed as "2026-09-13", or null if it is no real day. */
export function parseDay(typed: string): string | null {
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(typed.trim());
  if (!m) return null;
  const iso = `${m[3]}-${m[1]!.padStart(2, '0')}-${m[2]!.padStart(2, '0')}`;
  const at = new Date(`${iso}T12:00:00Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().startsWith(iso) ? iso : null;
}

type Nested = Record<string, unknown>;
const dig = (from: Nested, path: string) =>
  path.split('.').reduce<unknown>((at, k) => (at as Nested | undefined)?.[k], from);

/** A stored item as the form shows it. */
export function toValues(fields: Field[], stored: object): Values {
  const out: Values = {};
  for (const f of fields) {
    if (f.type === 'heading') continue;
    const v = dig(stored as Nested, f.key);
    out[f.key] =
      f.type === 'day' ? dayInput((v as string | null) ?? '') : ((v as string | boolean) ?? '');
  }
  return out;
}

const WRONG: Record<Field['type'], string> = {
  text: 'Fill this in.',
  long: 'Shorten this a little.',
  email: 'Check this email address.',
  url: 'Use a full link that starts with https://',
  day: 'Write a date like 9/13/2026.',
  switch: 'Check this.',
  choice: 'Choose one.',
  heading: '',
};

export type Checked = { value: object } | { errors: Record<string, string> };
/** The form as it will be stored, or what is wrong with it. */
export function check(
  fields: Field[],
  schema: z.ZodType,
  values: Values,
  rest: object = {},
): Checked {
  const errors: Record<string, string> = {};
  const raw: Nested = { ...rest };
  for (const f of fields) {
    if (f.type === 'heading') continue;
    let v: unknown = values[f.key];
    if (f.type === 'day') {
      const typed = String(v).trim();
      v = typed === '' ? '' : parseDay(typed);
      if (v === null) errors[f.key] = WRONG.day;
      // The one day that is stored as null when there is none.
      if (typed === '' && f.key === 'until') v = null;
    } else if (typeof v === 'string') v = v.trim();
    const [head, inner] = f.key.split('.') as [string, string | undefined];
    if (inner) raw[head] = { ...(raw[head] as object | undefined), [inner]: v };
    else raw[head] = v;
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = fields.find((f) => f.key === issue.path.join('.'));
      if (!field || errors[field.key]) continue;
      errors[field.key] =
        issue.code === 'custom' && field.key === 'until'
          ? 'The last day can\u2019t be before the first.'
          : WRONG[field.type];
    }
  }
  if (parsed.success && Object.keys(errors).length === 0) return { value: parsed.data as object };
  return { errors: Object.keys(errors).length > 0 ? errors : { '': 'Check the form.' } };
}

export type Item = { id: string; hidden: boolean } & Record<string, unknown>;
export const itemsOf = (content: Content, section: ListSection): Item[] =>
  section === 'team' ? content.team.people : content[section];

/** The section with its items replaced. */
export const withItems = (content: Content, section: ListSection, items: Item[]) =>
  (section === 'team' ? { ...content.team, people: items } : items) as Content[Section];

export const newId = () =>
  `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`.slice(0, 40);
