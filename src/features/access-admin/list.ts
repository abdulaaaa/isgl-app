// The manager list: what each view shows, its filters and its search. Works on the loaded replies.
import type { AdminFobRow, AdminRow } from '../../../shared/fobReplies';
import { normaliseFobNumber } from '../../../shared/fobs';
import type { Tone } from '../../ui/form';
import { shortDate, statusPill, waiting } from './words';

export const VIEWS = [
  { key: 'requests', label: 'Requests' },
  { key: 'fobs', label: 'Fobs' },
  { key: 'visitors', label: 'Visitors' },
] as const;
export type ViewKey = (typeof VIEWS)[number]['key'];

export const parseView = (value: unknown): ViewKey =>
  VIEWS.find((v) => v.key === value)?.key ?? 'requests';

type Filter = { key: string; label: string; empty: string };

/** The first filter is the default. */
export const FILTERS: Record<ViewKey, Filter[]> = {
  requests: [
    { key: 'todo', label: 'To do', empty: 'Nothing waiting.' },
    { key: 'ready', label: 'Ready', empty: 'Nothing ready to hand over.' },
    { key: 'active', label: 'Active', empty: 'No active fobs.' },
    { key: 'all', label: 'All', empty: 'No requests yet.' },
  ],
  fobs: [
    { key: 'all', label: 'All', empty: 'No fobs yet.' },
    { key: 'active', label: 'Active', empty: 'No active fobs.' },
    { key: 'door', label: 'Door system to do', empty: 'Nothing to remove from the door system.' },
    { key: 'expired', label: 'Expired', empty: 'No expired fobs.' },
    { key: 'lost', label: 'Lost', empty: 'No lost fobs.' },
    { key: 'missing', label: 'Number missing', empty: 'No missing numbers.' },
  ],
  visitors: [
    { key: 'todo', label: 'To do', empty: 'Nothing waiting.' },
    { key: 'current', label: 'Current', empty: 'No current or upcoming visits.' },
    { key: 'past', label: 'Past', empty: 'No past visits.' },
  ],
};

export const emptyText = (view: ViewKey, filter: string) =>
  FILTERS[view].find((f) => f.key === filter)?.empty ?? '';

export type ListData = { requests?: AdminRow[]; fobs?: AdminFobRow[]; visitors?: AdminRow[] };

export type ListItem = {
  key: string;
  /** The request the detail page opens. */
  id: string;
  name: string;
  context: string;
  pill: { label: string; tone: Tone };
  test: boolean;
  filters: string[];
  email: string;
  phone: string;
  fobNumber: string;
};

const OPEN_DOOR = 'still opens the door';
const line = (...parts: (string | false | null | undefined)[]) =>
  parts.filter(Boolean).join(' \u00b7 ');
const nameOr = (name: string) => name || 'Deleted account';

/** A record that should have a fob number and does not. */
const lacksNumber = ({ request }: AdminRow) =>
  request.numberMissing && ['ready', 'active', 'lost'].includes(request.status);

function requestContext({ request: r, fob, doorUpdate }: AdminRow, now: Date): string {
  if (r.status === 'pending') return waiting(r.createdAt, now);
  const number = fob?.number ?? r.fobKey;
  return line(
    r.numberMissing ? 'Number missing' : number && `Fob ${number}`,
    fob?.expiresAt && `ends ${shortDate(fob.expiresAt, now)}`,
    doorUpdate && OPEN_DOOR,
  );
}

function visitContext({ request: r }: AdminRow, now: Date): string {
  const { visitStart: start, visitEnd: end, partySize } = r;
  const dates =
    start && end && start !== end
      ? `${shortDate(start, now)} to ${shortDate(end, now)}`
      : (start ?? end) && shortDate((start ?? end)!, now);
  return line(
    dates,
    partySize !== null && `${partySize} ${partySize === 1 ? 'person' : 'people'}`,
    r.status === 'pending' && waiting(r.createdAt, now).toLowerCase(),
  );
}

function fromRequest(row: AdminRow, context: string, filters: string[]): ListItem {
  const r = row.request;
  return {
    key: r.id,
    id: r.id,
    name: nameOr(r.name),
    context,
    pill: statusPill(row.status),
    test: r.isTest,
    filters,
    email: r.email,
    phone: r.phone,
    fobNumber: row.fob?.number ?? r.fobKey ?? '',
  };
}

export function itemsFor(view: ViewKey, data: ListData, now: Date): ListItem[] {
  const requests = data.requests ?? [];
  if (view === 'requests') {
    return requests.map((row) => {
      const by =
        row.status === 'pending'
          ? 'todo'
          : row.status === 'ready' || row.status === 'active'
            ? row.status
            : null;
      return fromRequest(row, requestContext(row, now), by ? [by, 'all'] : ['all']);
    });
  }
  if (view === 'visitors') {
    return (data.visitors ?? []).map((row) => {
      const by = row.status === 'pending' ? 'todo' : row.status === 'approved' ? 'current' : 'past';
      return fromRequest(row, visitContext(row, now), [by]);
    });
  }
  const tests = new Set(requests.filter((r) => r.request.isTest).map((r) => r.request.id));
  const fobs: ListItem[] = (data.fobs ?? []).map(({ key, fob, status, doorUpdate, requestId }) => ({
    key,
    id: requestId,
    name: nameOr(fob.holderName),
    context: line(
      `Fob ${fob.number}`,
      fob.expiresAt &&
        `${status === 'expired' ? 'ended' : 'ends'} ${shortDate(fob.expiresAt, now)}`,
      doorUpdate && OPEN_DOOR,
    ),
    pill: statusPill(status),
    test: tests.has(requestId),
    filters: [
      'all',
      ...(status === 'active' || status === 'expired' || status === 'lost' ? [status] : []),
      ...(doorUpdate ? ['door'] : []),
    ],
    email: fob.holderEmail,
    phone: fob.holderPhone,
    fobNumber: fob.number,
  }));
  // These have no fob record to list, so they come from the requests.
  const missing = requests
    .filter(lacksNumber)
    .map((row) => fromRequest(row, 'Number missing', ['missing']));
  return [...fobs, ...missing];
}

/** Name, email, phone digits, or fob number with or without its leading zeros. */
export function matches(item: ListItem, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (item.name.toLowerCase().includes(q) || item.email.toLowerCase().includes(q)) return true;
  if (!/^[\d\s()+.-]+$/.test(q)) return false;
  const digits = q.replace(/\D/g, '');
  if (digits.length >= 3 && item.phone.replace(/\D/g, '').includes(digits)) return true;
  const number = normaliseFobNumber(digits);
  return number !== null && (normaliseFobNumber(item.fobNumber) ?? '').startsWith(number);
}
