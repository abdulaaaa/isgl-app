// Contract for maintenance reports, space requests, volunteering and feedback. Single owner: used by
// Firebase functions and the app. Pure TS + zod only (no React / React Native).
import { z } from 'zod';

import {
  AnswersSchema,
  canMoveCase,
  CASE_FORMS,
  CASE_KINDS,
  CaseKindSchema,
  CaseStatusSchema,
  isCase,
  wrongAnswers,
  wrongDates,
  type CaseStatus,
} from './cases';
import { FOB_TIME_ZONE, localDate } from './fobs';
import { DateStringSchema } from './schema';
import { visible } from './text';

export const SERVICE_ERRORS = [
  'not-manager',
  'not-found',
  'wrong-status',
  'sign-in-needed',
  'unverified-email',
  'too-many',
  'date-passed',
  'space-taken',
  /** The portal's bookings could not be checked, so a manager has to confirm they looked. */
  'portal-unreadable',
  'bad-photo',
  /** Enough photos for today. The request can still be sent without one. */
  'photo-limit',
] as const;
export type ServiceErrorCode = (typeof SERVICE_ERRORS)[number];

export const ServiceKindSchema = z.enum([
  'maintenance',
  'space',
  'volunteer',
  'friday',
  'general',
  ...CASE_KINDS,
]);
export type ServiceKind = z.infer<typeof ServiceKindSchema>;

/** Which managers handle each kind. The values are manager areas. */
export const KIND_AREA = {
  maintenance: 'maintenance',
  space: 'spaces',
  volunteer: 'volunteers',
  friday: 'feedback',
  general: 'feedback',
  nikah: 'ceremonies',
  janazah: 'ceremonies',
  housing: 'housing',
  reimbursement: 'accounting',
  media: 'media',
  emailList: 'media',
} as const satisfies Record<ServiceKind, string>;

// Choices. The stored key never changes; labels may.

type Choice<T extends string> = readonly { key: T; label: string }[];
const keys = <T extends string>(choices: Choice<T>) =>
  z.enum(choices.map((c) => c.key) as [T, ...T[]]);
const choices = <const T extends string>(list: Choice<T>) => list;

export const SPACES = choices([
  { key: 'basement', label: 'Basement room / classroom' },
  { key: 'multipurpose', label: 'Multipurpose / meeting area' },
  { key: 'mainHall', label: 'Main prayer hall' },
  { key: 'sisters', label: 'Sisters prayer area' },
  { key: 'kitchen', label: 'Kitchen' },
  { key: 'lobby', label: 'Lobby / common area' },
  { key: 'lawn', label: 'Outdoor lawn' },
  { key: 'other', label: 'Other' },
]);
export const SpaceSchema = keys(SPACES);
export type Space = z.infer<typeof SpaceSchema>;

export const ISSUE_CATEGORIES = choices([
  { key: 'plumbing', label: 'Plumbing' },
  { key: 'electrical', label: 'Electrical' },
  { key: 'hvac', label: 'Heating / cooling' },
  { key: 'cleaning', label: 'Cleaning' },
  { key: 'door', label: 'Door / access' },
  { key: 'furniture', label: 'Furniture' },
  { key: 'outdoor', label: 'Outdoor / lawn' },
  { key: 'other', label: 'Other' },
]);
export const URGENCIES = choices([
  { key: 'normal', label: 'Normal' },
  { key: 'important', label: 'Important' },
  { key: 'safety', label: 'Safety concern' },
]);
export const USES = choices([
  { key: 'personal', label: 'Personal use' },
  { key: 'event', label: 'Event' },
]);
export const VOLUNTEER_AREAS = choices([
  { key: 'events', label: 'Events' },
  { key: 'cleaning', label: 'Cleaning' },
  { key: 'ramadan', label: 'Ramadan' },
  { key: 'maintenance', label: 'Maintenance' },
  { key: 'education', label: 'Education' },
  { key: 'transport', label: 'Transportation' },
  { key: 'media', label: 'Media / IT' },
  { key: 'other', label: 'Other' },
]);
export const JUMUAH_SESSIONS = choices([
  { key: 'first', label: 'First Jumu\u2019ah' },
  { key: 'second', label: 'Second Jumu\u2019ah' },
  { key: 'unsure', label: 'Other / not sure' },
]);
export const RATINGS = choices([
  { key: 'excellent', label: 'Excellent' },
  { key: 'good', label: 'Good' },
  { key: 'fair', label: 'Fair' },
  { key: 'poor', label: 'Needs improvement' },
]);
export const KHUTBAH_LENGTHS = choices([
  { key: 'short', label: 'Too short' },
  { key: 'right', label: 'About right' },
  { key: 'long', label: 'Too long' },
]);
/** What people rate about a Friday, in the order it is asked. */
export const FRIDAY_RATINGS = choices([
  { key: 'overall', label: 'Overall experience' },
  { key: 'relevance', label: 'Relevance of the topic' },
  { key: 'delivery', label: 'Delivery' },
  { key: 'clarity', label: 'Clarity of the message' },
  { key: 'hearing', label: 'Hearing the speaker' },
]);
export const FRIDAY_TOPICS = choices([
  { key: 'content', label: 'Khutbah content' },
  { key: 'delivery', label: 'Khutbah delivery' },
  { key: 'sound', label: 'Audio / sound' },
  { key: 'organisation', label: 'Jumu\u2019ah organization' },
  { key: 'parking', label: 'Parking / access' },
  { key: 'cleanliness', label: 'Cleanliness' },
  { key: 'other', label: 'Other' },
]);

export const labelOf = <T extends string>(list: Choice<T>, key: T | null | undefined) =>
  list.find((c) => c.key === key)?.label ?? null;

// Statuses

export const TaskStatusSchema = z.enum(['new', 'inProgress', 'fixed', 'closed']);
export type TaskStatus = z.infer<typeof TaskStatusSchema>;
export const SpaceStatusSchema = z.enum(['pending', 'approved', 'declined', 'cancelled']);
export type SpaceStatus = z.infer<typeof SpaceStatusSchema>;
export type ServiceStatus = TaskStatus | SpaceStatus | CaseStatus;

const TASK_TRANSITIONS: Record<TaskStatus, readonly TaskStatus[]> = {
  new: ['inProgress', 'fixed', 'closed'],
  inProgress: ['fixed', 'closed'],
  fixed: ['inProgress'],
  closed: ['inProgress'],
};
const SPACE_TRANSITIONS: Record<SpaceStatus, readonly SpaceStatus[]> = {
  pending: ['approved', 'declined', 'cancelled'],
  approved: ['cancelled'],
  declined: [],
  cancelled: [],
};

export function canMove(kind: ServiceKind, from: ServiceStatus, to: ServiceStatus): boolean {
  if (isCase(kind)) {
    const [a, b] = [CaseStatusSchema.safeParse(from), CaseStatusSchema.safeParse(to)];
    return a.success && b.success && canMoveCase(kind, a.data, b.data);
  }
  // Only something broken can be fixed.
  if (to === 'fixed' && kind !== 'maintenance') return false;
  const table: Partial<Record<ServiceStatus, readonly ServiceStatus[]>> =
    kind === 'space' ? SPACE_TRANSITIONS : TASK_TRANSITIONS;
  return table[from]?.includes(to) ?? false;
}

export const isOpen = (status: ServiceStatus) =>
  status === 'new' || status === 'inProgress' || status === 'pending';

// Dates and times: always the wall clock at the masjid, as "YYYY-MM-DD" and 24-hour "HH:mm", so
// they compare as plain text.

export const TimeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'expected HH:mm (24h)');

const timeFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: FOB_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
export const localTime = (now: Date) => timeFormat.format(now);

/** False for the hour the clocks skip in spring, and for anything that isn't a date and time. */
export function isRealTime(date: string, time: string): boolean {
  const asUtc = Date.parse(`${date}T${time}:00Z`);
  if (Number.isNaN(asUtc)) return false;
  // Indiana is four or five hours behind UTC.
  return [4, 5].some((hours) => {
    const at = new Date(asUtc + hours * 3_600_000);
    return localDate(at) === date && localTime(at) === time;
  });
}

export type Slot = { date: string; start: string; end: string };

export function hasStarted(slot: Pick<Slot, 'date' | 'start'>, now: Date): boolean {
  const today = localDate(now);
  return slot.date < today || (slot.date === today && slot.start <= localTime(now));
}

/** Back-to-back bookings do not overlap. */
export const overlaps = (a: Slot, b: Slot) =>
  a.date === b.date && a.start < b.end && b.start < a.end;

/** "Other" names no particular place, so it never clashes. */
export const clashes = (a: Slot & { space: Space }, b: Slot & { space: Space }) =>
  a.space === b.space && a.space !== 'other' && overlaps(a, b);

export const MAX_DAYS_AHEAD = 365;

// Stored records. Timestamps are epoch milliseconds.

const Millis = z.number().int().nonnegative();
const Rating = keys(RATINGS).nullable();
const Ratings = z.strictObject(
  Object.fromEntries(FRIDAY_RATINGS.map((r) => [r.key, Rating])) as Record<
    (typeof FRIDAY_RATINGS)[number]['key'],
    typeof Rating
  >,
);
const People = z.number().int().min(1).max(2000);

const base = {
  id: z.string().min(1),
  /** Null when sent without signing in, or anonymously. */
  uid: z.string().min(1).nullable(),
  name: z.string(),
  email: z.string(),
  /** The email came from their sign-in, not from typing. */
  emailVerified: z.boolean(),
  phone: z.string(),
  details: z.string(),
  /** The manager's latest message to them. */
  message: z.string().nullable(),
  accountDeleted: z.literal(true).optional(),
  createdAt: Millis,
  updatedAt: Millis,
};
export const ServiceRequestSchema = z.discriminatedUnion('kind', [
  z.object({
    ...base,
    kind: z.literal('maintenance'),
    status: TaskStatusSchema,
    location: z.string(),
    category: keys(ISSUE_CATEGORIES).nullable(),
    urgency: keys(URGENCIES),
    hasPhoto: z.boolean(),
  }),
  z.object({
    ...base,
    kind: z.literal('space'),
    status: SpaceStatusSchema,
    space: SpaceSchema,
    date: DateStringSchema,
    start: TimeSchema,
    end: TimeSchema,
    use: keys(USES),
    eventName: z.string(),
    organization: z.string(),
    people: People.nullable(),
    help: z.string(),
    /** They agree to it being listed as an upcoming event. */
    listPublicly: z.boolean(),
  }),
  z.object({
    ...base,
    kind: z.literal('volunteer'),
    status: TaskStatusSchema,
    area: keys(VOLUNTEER_AREAS).nullable(),
  }),
  z.object({
    ...base,
    kind: z.literal('friday'),
    status: TaskStatusSchema,
    session: keys(JUMUAH_SESSIONS),
    ratings: Ratings,
    khutbahLength: keys(KHUTBAH_LENGTHS).nullable(),
    topic: keys(FRIDAY_TOPICS).nullable(),
  }),
  z.object({ ...base, kind: z.literal('general'), status: TaskStatusSchema }),
  z.object({
    ...base,
    kind: CaseKindSchema,
    status: CaseStatusSchema,
    /** By question, as asked in CASE_FORMS. */
    answers: z.record(z.string(), z.string()),
    hasPhoto: z.boolean(),
  }),
]);
export type ServiceRequest = z.infer<typeof ServiceRequestSchema>;
export type RequestOf<K extends ServiceKind> = Extract<ServiceRequest, { kind: K }>;
export type CaseRequest = Extract<ServiceRequest, { answers: unknown }>;

/** Approved, but there is still something to do: a prayer to lead, a room to give, money to pay. */
export const isUnderway = (r: { kind: ServiceKind; status: ServiceStatus }) =>
  isCase(r.kind) && r.status === 'approved';

/** What everyone may see of an event, in `meta/events`. */
const PublicEventSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  organization: z.string(),
  place: z.string(),
  date: DateStringSchema,
  start: TimeSchema,
  end: TimeSchema,
});
export type PublicEvent = z.infer<typeof PublicEventSchema>;
/** Fields this version doesn't know are dropped, so later ones can add some. */
export const PublicEventsSchema = z.object({
  schemaVersion: z.literal(1),
  updatedAt: Millis,
  events: z.array(PublicEventSchema),
});

/** The public part of a booking, or null when it isn't a public event. Never who asked for it. */
export function toPublicEvent(r: ServiceRequest): PublicEvent | null {
  if (r.kind !== 'space' || r.status !== 'approved' || !r.listPublicly || r.use !== 'event') {
    return null;
  }
  const { id, organization, date, start, end } = r;
  return {
    id,
    title: r.eventName || 'Community event',
    organization,
    place: r.space === 'other' ? '' : labelOf(SPACES, r.space)!,
    date,
    start,
    end,
  };
}

export const ServiceEventSchema = z.object({
  id: z.string().min(1),
  requestId: z.string().min(1),
  type: z.enum([
    'submitted',
    'moved',
    'note',
    'photoRemoved',
    /** Approved without the portal's bookings: the manager said they checked them. */
    'checkedByHand',
    'emailFailed',
    'deletedMember',
    /** A manager removed the personal details of a finished request. */
    'erased',
  ]),
  /** For 'moved'. */
  status: z.enum([...TaskStatusSchema.options, ...SpaceStatusSchema.options]).nullable(),
  /** Managers only. A member's own actions never name them, so events outlive an account. */
  actorUid: z.string().min(1).nullable(),
  actorName: z.string(),
  note: z.string().nullable(),
  at: Millis,
});
export type ServiceEvent = z.infer<typeof ServiceEventSchema>;

// Actions sent by the app. Strict: the caller's identity never comes from the payload.

const text = (max: number) => z.string().overwrite(visible).trim().min(1).max(max);
const maybe = (max: number) => z.string().overwrite(visible).trim().max(max).default('');
const RequestId = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/, 'bad request id');
const Phone = z
  .string()
  .overwrite(visible)
  .trim()
  .max(20)
  .refine((s) => s === '' || s.replace(/\D/g, '').length >= 7, 'expected at least 7 digits')
  .default('');
const Email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const MaybeEmail = z.union([z.literal(''), Email]).default('');

export const MAX_DETAILS = 2000;
export const MAX_PHOTO_BYTES = 700_000;

/** Base64 without a data: prefix. */
const Photo = z
  .string()
  .max(Math.ceil(MAX_PHOTO_BYTES / 3) * 4)
  .regex(/^[A-Za-z0-9+/]+={0,2}$/, 'expected base64');

const form = <K extends ServiceKind, S extends z.ZodRawShape>(kind: K, shape: S) =>
  z.strictObject({ kind: z.literal(kind), details: text(MAX_DETAILS), ...shape });

/** Email is ignored when signed in: the one from the sign-in is used. */
const contact = { name: text(100), email: MaybeEmail };
/** Feedback carries a name and email only when they choose to share them. */
const optionalContact = { share: z.boolean(), name: maybe(100), email: MaybeEmail };

/** A shorter booking is a slip, such as an end typed as the start. */
const MIN_BOOKING_MINUTES = 15;
const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

const slotProblems = (
  v: { date: string; start: string; end: string },
  ctx: z.core.$RefinementCtx,
) => {
  const bad = (field: string, message: string) =>
    ctx.addIssue({ code: 'custom', path: [field], message });
  if (minutes(v.end) - minutes(v.start) < MIN_BOOKING_MINUTES) bad('end', 'too short');
  for (const field of ['start', 'end'] as const) {
    if (!isRealTime(v.date, v[field])) bad(field, 'the clocks skip this time');
  }
};

const SpaceForm = form('space', {
  name: text(100),
  phone: Phone,
  space: SpaceSchema,
  date: DateStringSchema,
  start: TimeSchema,
  end: TimeSchema,
  use: keys(USES),
  eventName: maybe(160),
  organization: maybe(160),
  people: People.optional(),
  help: maybe(1000),
  listPublicly: z.boolean(),
}).superRefine(slotProblems);

/** An event ISGL holds itself. Adding it books the space at once. */
export const OwnEventSchema = z
  .strictObject({
    eventName: text(160),
    details: maybe(MAX_DETAILS),
    space: SpaceSchema,
    date: DateStringSchema,
    start: TimeSchema,
    end: TimeSchema,
    listPublicly: z.boolean(),
  })
  .superRefine(slotProblems);

const CaseFormSchema = z
  .strictObject({
    kind: CaseKindSchema,
    ...contact,
    phone: Phone,
    details: maybe(MAX_DETAILS),
    answers: AnswersSchema,
    photo: Photo.optional(),
  })
  .superRefine((v, ctx) => {
    const { details, phone, photo } = CASE_FORMS[v.kind];
    const bad = (...path: string[]) =>
      ctx.addIssue({ code: 'custom', path, message: 'check this answer' });
    if (details.required && !v.details) bad('details');
    if (phone === 'required' && !v.phone) bad('phone');
    if (v.photo && !photo) bad('photo');
    for (const key of wrongAnswers(v.kind, v.answers)) bad('answers', key);
  });

export const ServiceFormSchema = z.discriminatedUnion('kind', [
  form('maintenance', {
    ...contact,
    location: text(160),
    category: keys(ISSUE_CATEGORIES).optional(),
    urgency: keys(URGENCIES),
    photo: Photo.optional(),
  }),
  SpaceForm,
  form('volunteer', { ...contact, phone: Phone, area: keys(VOLUNTEER_AREAS).optional() }),
  form('friday', {
    ...optionalContact,
    session: keys(JUMUAH_SESSIONS),
    ratings: Ratings.partial(),
    khutbahLength: keys(KHUTBAH_LENGTHS).optional(),
    topic: keys(FRIDAY_TOPICS).optional(),
  }),
  form('general', { ...optionalContact, phone: Phone }),
  CaseFormSchema,
]);
export type ServiceForm = z.infer<typeof ServiceFormSchema>;
export type FormOf<K extends ServiceKind> = Extract<ServiceForm, { kind: K }>;
export type CaseSubmission = Extract<ServiceForm, { answers: unknown }>;

/** Dates in a form that are on the wrong side of today. */
export const caseDateProblems = (form: CaseSubmission, now: Date) =>
  wrongDates(CASE_FORMS[form.kind].questions, form.answers, localDate(now));

/** Checks that depend on today, which a schema can't make. */
export function dateProblem(
  slot: Pick<Slot, 'date' | 'start'>,
  now: Date,
): 'date-passed' | 'too-far' | null {
  if (hasStarted(slot, now)) return 'date-passed';
  const days = (Date.parse(slot.date) - Date.parse(localDate(now))) / 86_400_000;
  return days > MAX_DAYS_AHEAD ? 'too-far' : null;
}

const act = <A extends string, S extends z.ZodRawShape>(action: A, shape: S) =>
  z.strictObject({ action: z.literal(action), ...shape });
const onRequest = <A extends string>(action: A) => act(action, { requestId: RequestId });

export const serviceMemberActionSchema = z.discriminatedUnion('action', [
  act('submit', {
    form: ServiceFormSchema,
    /** The same for every attempt at one form, so that trying again never sends it twice. */
    key: z
      .string()
      .regex(/^[A-Za-z0-9_-]{16,64}$/)
      .optional(),
  }),
  act('mine', {}),
  onRequest('cancelSpace'),
]);
export type ServiceMemberAction = z.infer<typeof serviceMemberActionSchema>;

const Message = z.string().overwrite(visible).trim().max(500).optional();
const Reason = z.string().overwrite(visible).trim().min(3).max(500);

export const serviceAdminActionSchema = z.discriminatedUnion('action', [
  act('overview', {}),
  act('list', { kind: ServiceKindSchema }),
  act('bookings', { month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/) }),
  onRequest('detail'),
  onRequest('photo'),
  onRequest('removePhoto'),
  act('setStatus', {
    requestId: RequestId,
    status: z.enum(['inProgress', 'fixed', 'closed', 'approved', 'declined']),
    message: Message,
    /** Nobody proved a typed email is theirs, so the manager decides each time. */
    emailThem: z.boolean(),
  }).superRefine((v, ctx) => {
    if (v.status === 'declined' && (v.message ?? '').length < 3) {
      ctx.addIssue({ code: 'custom', path: ['message'], message: 'say why' });
    }
  }),
  onRequest('erase'),
  act('approveSpace', {
    requestId: RequestId,
    message: Message,
    /** Only needed after 'portal-unreadable'. */
    checkedByHand: z.boolean().optional(),
  }),
  act('addEvent', {
    event: OwnEventSchema,
    /** Only needed after 'portal-unreadable'. */
    checkedByHand: z.boolean().optional(),
  }),
  act('declineSpace', { requestId: RequestId, message: Reason }),
  act('cancelSpaceFor', { requestId: RequestId, message: Reason }),
  act('addNote', { requestId: RequestId, note: text(1000) }),
]);
export type ServiceAdminAction = z.infer<typeof serviceAdminActionSchema>;
