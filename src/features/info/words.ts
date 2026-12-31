import {
  currentAnnouncements,
  siteOf,
  TEAM_GROUPS,
  type Announcement,
  type PublishedContent,
  type Term,
} from '../../../shared/content';
import type { IconName } from '../../ui/Icon';

export const INFO_PAGES = [
  'directions',
  'give',
  'school',
  'documents',
  'magazine',
  'team',
  'announcements',
  'msa',
] as const;
export type InfoPage = (typeof INFO_PAGES)[number];

export const PAGES: Record<InfoPage, { icon: IconName; label: string; detail: string }> = {
  directions: { icon: 'home', label: 'Getting here', detail: 'Directions and entrances' },
  give: { icon: 'give', label: 'Give', detail: 'Sadaqah and Zakat' },
  school: { icon: 'school', label: 'Sunday School', detail: 'Islamic classes for ages 4 to 17' },
  documents: { icon: 'document', label: 'Documents', detail: 'Policies, forms and resources' },
  magazine: { icon: 'magazine', label: 'Magazine', detail: 'ISGL\u2019s community magazine' },
  team: { icon: 'group', label: 'Our team', detail: 'The people who serve ISGL' },
  announcements: { icon: 'announce', label: 'Announcements', detail: 'News from the masjid' },
  msa: { icon: 'group', label: 'Purdue MSA', detail: 'Muslim Student Association' },
};

/** Whether a page has anything to show. */
export function hasPage(c: PublishedContent, page: InfoPage, today: string): boolean {
  switch (page) {
    case 'give':
      return c.links.some((l) => l.group === 'give');
    case 'school':
      return c.school !== null;
    case 'documents':
      return c.documents.length > 0;
    case 'magazine':
      return c.issues.length > 0;
    case 'team':
      return c.team.length > 0;
    case 'announcements':
      return currentAnnouncements(c.announcements, today).length > 0;
    case 'directions':
    case 'msa':
      return true;
  }
}

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
/** "2026-09-13" as "Sep 13, 2026". */
export function dayText(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return `${MONTHS[m! - 1]} ${d}, ${y}`;
}

const span = (from: string, to: string) =>
  from && to
    ? `${dayText(from)} to ${dayText(to)}`
    : from
      ? `From ${dayText(from)}`
      : to
        ? `Until ${dayText(to)}`
        : '';

/** The parts of a term that have a date. */
export const termRows = (t: Term) =>
  [
    { label: 'Classes', value: span(t.starts, t.ends) },
    { label: 'Online registration', value: span(t.opens, t.closes) },
    { label: 'Registration at the masjid', value: t.onsite && dayText(t.onsite) },
  ].filter((r) => r.value);

/** The icon for a link, from where it goes. */
export function linkIcon(url: string): IconName {
  const site = siteOf(url) ?? '';
  const is = (name: string) => site === name || site.endsWith(`.${name}`);
  if (is('whatsapp.com')) return 'chat';
  if (is('facebook.com')) return 'group';
  if (is('instagram.com')) return 'camera';
  if (is('youtube.com')) return 'video';
  return 'globe';
}

/** Items under their headings, in the order the headings first appear. */
export function groupBy<T>(items: T[], heading: (item: T) => string) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = heading(item);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return [...groups].map(([title, all]) => ({ title, items: all }));
}

export const teamGroups = (team: PublishedContent['team']) =>
  TEAM_GROUPS.map((g) => ({ title: g.label, items: team.filter((p) => p.group === g.key) })).filter(
    (g) => g.items.length > 0,
  );

export const newestFirst = <T extends { date: string }>(all: T[]) =>
  [...all].sort((a, b) => b.date.localeCompare(a.date));

export type OpenAnnouncement = Omit<Announcement, 'hidden'>;
