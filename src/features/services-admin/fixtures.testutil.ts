// Invented people and requests for the service manager tests. Not shipped code.
import type { ServiceDetailReply, ServiceRow } from '../../../shared/serviceReplies';
import type { CaseRequest, RequestOf, ServiceEvent, ServiceKind } from '../../../shared/services';

export const NOW = new Date('2026-12-24T17:00:00Z'); // noon in Indiana
export const DAY = 86_400_000;
export const ago = (days: number) => NOW.getTime() - days * DAY;

type Row<K extends ServiceKind> = Omit<RequestOf<K>, 'uid'>;

const base = {
  id: 'r1',
  name: 'Amina Example',
  email: 'amina@example.com',
  emailVerified: true,
  phone: '765-555-0101',
  details: 'The tap keeps dripping all night long and the floor gets wet',
  message: null,
  createdAt: ago(2),
  updatedAt: ago(2),
};

export const maintenance = (patch: Partial<Row<'maintenance'>> = {}): Row<'maintenance'> => ({
  ...base,
  kind: 'maintenance',
  status: 'new',
  location: 'Kitchen sink',
  category: 'plumbing',
  urgency: 'normal',
  hasPhoto: false,
  ...patch,
});

export const space = (patch: Partial<Row<'space'>> = {}): Row<'space'> => ({
  ...base,
  kind: 'space',
  status: 'pending',
  space: 'kitchen',
  date: '2026-12-30',
  start: '18:00',
  end: '20:00',
  use: 'event',
  eventName: 'Family dinner',
  organization: '',
  people: 25,
  help: '',
  listPublicly: false,
  ...patch,
});

export const volunteer = (patch: Partial<Row<'volunteer'>> = {}): Row<'volunteer'> => ({
  ...base,
  kind: 'volunteer',
  status: 'new',
  area: 'ramadan',
  ...patch,
});

export const friday = (patch: Partial<Row<'friday'>> = {}): Row<'friday'> => ({
  ...base,
  kind: 'friday',
  status: 'new',
  session: 'first',
  ratings: { overall: 'good', relevance: null, delivery: null, clarity: null, hearing: 'poor' },
  khutbahLength: 'right',
  topic: 'sound',
  ...patch,
});

export const general = (patch: Partial<Row<'general'>> = {}): Row<'general'> => ({
  ...base,
  kind: 'general',
  status: 'new',
  ...patch,
});

export const nikah = (patch: Partial<Omit<CaseRequest, 'uid'>> = {}): Omit<CaseRequest, 'uid'> => ({
  ...base,
  kind: 'nikah',
  status: 'new',
  answers: {
    relation: 'bride',
    groom: 'Zayd Example',
    bride: 'Amina Example',
    date: '2027-01-08',
    start: '14:00',
    end: '15:00',
    wali: 'guidance',
    basement: 'yes',
  },
  hasPhoto: false,
  ...patch,
});

export const event = (patch: Partial<ServiceEvent> = {}): ServiceEvent => ({
  id: 'e1',
  requestId: 'r1',
  type: 'submitted',
  status: null,
  actorUid: null,
  actorName: 'Member',
  note: null,
  at: ago(2),
  ...patch,
});

export const detail = (
  request: ServiceRow = maintenance(),
  patch: Partial<ServiceDetailReply> = {},
): ServiceDetailReply => ({ request, events: [], sameDay: [], portalChecked: true, ...patch });
