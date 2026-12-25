// Which requests are shown, and what can be asked for next.
import type { MemberRequest } from '../../../shared/fobReplies';
import { weekdayOf } from '../../domain/time';
import { GREGORIAN_MONTHS, WEEKDAY_NAMES } from '../calendar/grid';

/** "Monday, Jan 4", with the year when it matters. */
export function dateWords(date: string, year = false): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const words = `${WEEKDAY_NAMES[weekdayOf(date)]}, ${GREGORIAN_MONTHS[m - 1]!.slice(0, 3)} ${d}`;
  return year ? `${words}, ${y}` : words;
}

export function rangeWords(start: string, end: string): string {
  return start === end ? dateWords(start) : `${dateWords(start)} to ${dateWords(end)}`;
}

const OPEN = ['pending', 'ready', 'active', 'approved'];
/** Answers that stay in front until something newer replaces them. */
const LATEST = ['expired', 'rejected', 'lost'];

const newestFirst = (a: MemberRequest, b: MemberRequest) => b.createdAt - a.createdAt;

/** The open requests of one kind, plus the newest one if it still says something to act on. */
function current(requests: MemberRequest[], kind: MemberRequest['kind']): MemberRequest[] {
  return requests
    .filter((r) => r.kind === kind)
    .sort(newestFirst)
    .filter((r, i) => OPEN.includes(r.status) || (i === 0 && LATEST.includes(r.status)));
}

export function splitRequests(requests: MemberRequest[]) {
  const fobs = current(requests, 'permanent');
  const visits = current(requests, 'visit');
  const shown = new Set([...fobs, ...visits]);
  const earlier = requests.filter((r) => !shown.has(r)).sort(newestFirst);
  return { fobs, visits, earlier };
}

export function actionsFor(requests: MemberRequest[]): {
  fob: 'new' | 'replacement' | null;
  visit: boolean;
} {
  const fobs = current(requests, 'permanent');
  const has = (...statuses: MemberRequest['status'][]) =>
    fobs.some((r) => statuses.includes(r.status));
  // A rejected card has its own 'Ask again'.
  const fob = has('pending', 'ready', 'rejected')
    ? null
    : has('active', 'lost')
      ? 'replacement'
      : 'new';
  const visit = !requests.some(
    (r) => r.kind === 'visit' && (r.status === 'pending' || r.status === 'approved'),
  );
  return { fob, visit };
}
