// Key fob contract. Single owner: used by Firebase functions and the app.
// Pure TS + zod only (no React / React Native).
import { z } from 'zod';

import { DateStringSchema } from './schema';
import { visible } from './text';

export const FOB_TIME_ZONE = 'America/Indiana/Indianapolis';

/** Same-day visit allowance: at most this many within the window. */
export const MAX_SAME_DAY_VISITS = 3;
export const SAME_DAY_WINDOW_DAYS = 30;

const MAX_VISIT_DAYS = 30;

/** Fob and visit requests one account may make in 24 hours, cancelled ones included. */
export const MAX_REQUESTS_PER_DAY = 5;

export const FOB_ERRORS = [
  'not-manager',
  'not-found',
  'already-open',
  'fob-held',
  'bad-number',
  'wrong-status',
  'blocked',
  'needs-approval',
  'no-pin-now',
  'not-today',
  'limit',
  'manager-account',
  'not-lead',
  'own-access',
  'unverified-email',
] as const;
export type FobErrorCode = (typeof FOB_ERRORS)[number];

// Normalisers

/** Canonical fob number (no leading zeros), or null when the text is not a number. */
export function normaliseFobNumber(raw: string): string | null {
  const text = raw.trim();
  if (!/^\d([\d -]*\d)?$/.test(text)) return null;
  const digits = text.replace(/[ -]/g, '').replace(/^0+/, '');
  return digits.length >= 1 && digits.length <= 12 ? digits : null;
}

export function normaliseEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function normalisePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  return digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits;
}

// Statuses

export const RequestKindSchema = z.enum(['permanent', 'visit']);
export type RequestKind = z.infer<typeof RequestKindSchema>;

export const PermanentStatusSchema = z.enum([
  'pending',
  'ready',
  'active',
  'rejected',
  'cancelled',
  'returned',
  'lost',
  'revoked',
]);
export type PermanentStatus = z.infer<typeof PermanentStatusSchema>;

export const VisitStatusSchema = z.enum([
  'pending',
  'approved',
  'rejected',
  'cancelled',
  'revoked',
]);
export type VisitStatus = z.infer<typeof VisitStatusSchema>;

export type RequestStatus = PermanentStatus | VisitStatus;

export const FobStatusSchema = z.enum(['ready', 'active', 'returned', 'lost', 'revoked']);
export type FobStatus = z.infer<typeof FobStatusSchema>;

export const RequestSourceSchema = z.enum(['app', 'portal', 'admin']);

export const GenderSchema = z.enum(['male', 'female']);
export type Gender = z.infer<typeof GenderSchema>;
export const GENDERS: readonly { key: Gender; label: string }[] = [
  { key: 'male', label: 'Male' },
  { key: 'female', label: 'Female' },
];

export const RequestReasonSchema = z.enum(['new', 'lost']);
export type RequestReason = z.infer<typeof RequestReasonSchema>;

const PERMANENT_TRANSITIONS: Record<PermanentStatus, readonly PermanentStatus[]> = {
  pending: ['ready', 'active', 'rejected', 'cancelled'],
  ready: ['active', 'cancelled', 'revoked', 'lost', 'pending'], // pending: undo assignment
  active: ['returned', 'lost', 'revoked'],
  rejected: [],
  cancelled: [],
  returned: [],
  lost: ['active'], // found again
  revoked: [],
};

const VISIT_TRANSITIONS: Record<VisitStatus, readonly VisitStatus[]> = {
  pending: ['approved', 'rejected', 'cancelled'],
  approved: ['revoked', 'cancelled'],
  rejected: [],
  cancelled: [],
  revoked: [],
};

export function canTransition(kind: RequestKind, from: RequestStatus, to: RequestStatus): boolean {
  const table: Partial<Record<RequestStatus, readonly RequestStatus[]>> =
    kind === 'permanent' ? PERMANENT_TRANSITIONS : VISIT_TRANSITIONS;
  return table[from]?.includes(to) ?? false;
}

// Dates and expiry

const dayFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: FOB_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** "YYYY-MM-DD" on the masjid's calendar. */
export function localDate(now: Date): string {
  const p: Record<string, string> = {};
  for (const part of dayFormat.formatToParts(now)) p[part.type] = part.value;
  return `${p.year}-${p.month}-${p.day}`;
}

/** The end date is inclusive. */
export function isExpired(endDate: string | null | undefined, now: Date): boolean {
  return endDate != null && localDate(now) > endDate;
}

/** Stored status, or 'expired' for an approved visit or active record that has run out. */
export function displayStatus<S extends RequestStatus | FobStatus>(
  request: { status: S; visitEnd?: string | null; expiresAt?: string | null },
  now: Date,
): S | 'expired' {
  const { status } = request;
  if (status === 'approved' && isExpired(request.visitEnd, now)) return 'expired';
  if (status === 'active' && isExpired(request.expiresAt, now)) return 'expired';
  return status;
}

export function needsDoorUpdate(
  fob: Pick<Fob, 'status' | 'expiresAt' | 'doorUpdate'>,
  now: Date,
): boolean {
  const shouldNotOpen =
    fob.status === 'lost' ||
    fob.status === 'revoked' ||
    (fob.status === 'active' && isExpired(fob.expiresAt, now));
  return shouldNotOpen && fob.doorUpdate.state !== 'done';
}

// Stored documents. Timestamps are epoch milliseconds.

const Millis = z.number().int().nonnegative();
const PartySize = z.number().int().min(1).max(20);

export const FobRequestSchema = z
  .object({
    id: z.string().min(1),
    uid: z.string().min(1).nullable(),
    kind: RequestKindSchema,
    status: z.enum([...PermanentStatusSchema.options, 'approved']),
    name: z.string(),
    email: z.string(),
    phone: z.string(),
    /** Asked for with key fobs only. Visits and records from before it was asked have none. */
    gender: GenderSchema.nullable().optional(),
    reason: RequestReasonSchema.nullable(),
    /** The requester's own optional message. */
    note: z.string().max(500),
    visitStart: DateStringSchema.nullable(),
    visitEnd: DateStringSchema.nullable(),
    partySize: PartySize.nullable(),
    purpose: z.string().nullable(),
    /** The manager's message to the requester. */
    message: z.string().nullable(),
    fobKey: z.string().min(1).nullable(),
    numberMissing: z.boolean(),
    isTest: z.boolean(),
    source: RequestSourceSchema,
    portalId: z.string().nullable(),
    appManaged: z.boolean(),
    /** The member deleted their account while holding this fob; cleared when the fob comes back. */
    accountDeleted: z.literal(true).optional(),
    createdAt: Millis,
    updatedAt: Millis,
  })
  .refine(
    (r) =>
      (r.kind === 'permanent' ? PermanentStatusSchema : VisitStatusSchema).safeParse(r.status)
        .success,
    { path: ['status'], message: 'status does not belong to this kind of request' },
  );
export type FobRequest = z.infer<typeof FobRequestSchema>;

export const DoorUpdateSchema = z.object({
  state: z.enum(['none', 'needed', 'done']),
  /** Actor name. */
  by: z.string().nullable(),
  at: Millis.nullable(),
});

export const FobSchema = z.object({
  /** Display string. */
  number: z.string().min(1),
  status: FobStatusSchema,
  uid: z.string().min(1).nullable(),
  holderName: z.string(),
  holderEmail: z.string(),
  holderPhone: z.string(),
  requestId: z.string().min(1),
  otherRequestIds: z.array(z.string().min(1)),
  issuedAt: Millis.nullable(),
  expiresAt: DateStringSchema.nullable(),
  doorUpdate: DoorUpdateSchema,
  updatedAt: Millis,
});
export type Fob = z.infer<typeof FobSchema>;

export const FobEventTypeSchema = z.enum([
  'created',
  'approved',
  'rejected',
  'cancelled',
  'assigned',
  'unassigned',
  'handedOver',
  'pickedUp',
  'returned',
  'lost',
  'found',
  'revoked',
  'doorUpdated',
  'note',
  'message',
  'imported',
  'linked',
  'expiryChanged',
  'pinViewed',
  'blocked',
  'unblocked',
  'deletedMember',
  'emailFailed',
  'managerAdded',
  'managerRemoved',
  'managerRoleChanged',
]);
export type FobEventType = z.infer<typeof FobEventTypeSchema>;

/** Leads also decide who else is a manager. */
export const ManagerRoleSchema = z.enum(['lead', 'manager']);
export type ManagerRole = z.infer<typeof ManagerRoleSchema>;

export const ManagerAreaSchema = z.enum([
  'fobs',
  'maintenance',
  'spaces',
  'volunteers',
  'feedback',
  'ceremonies',
  'housing',
  'accounting',
  'media',
  'parking',
]);
export type ManagerArea = z.infer<typeof ManagerAreaSchema>;
export const MANAGER_AREAS: readonly ManagerArea[] = ManagerAreaSchema.options;

/** What a manager looks after, in MANAGER_AREAS order. */
export function managerAreas(record: { role: ManagerRole; areas?: ManagerArea[] }): ManagerArea[] {
  if (record.role === 'lead') return [...MANAGER_AREAS];
  // Records saved before there were areas are fob managers'.
  const areas = record.areas ?? ['fobs'];
  return MANAGER_AREAS.filter((a) => areas.includes(a));
}

/** Someone on the app's own list of managers. A removed person stays listed as inactive. */
export const FobManagerRecordSchema = z.object({
  email: z.string().min(1),
  name: z.string(),
  role: ManagerRoleSchema,
  /** Read through managerAreas: leads have none stored. */
  areas: z.array(ManagerAreaSchema).optional(),
  active: z.boolean(),
  /** Name of the lead who last changed this. */
  by: z.string(),
  at: Millis,
});
export type FobManagerRecord = z.infer<typeof FobManagerRecordSchema>;

export const FobEventSchema = z.object({
  id: z.string().min(1),
  requestId: z.string().min(1).nullable(),
  fobKey: z.string().min(1).nullable(),
  type: FobEventTypeSchema,
  actorUid: z.string().min(1).nullable(),
  actorName: z.string(),
  note: z.string().nullable(),
  at: Millis,
});
export type FobEvent = z.infer<typeof FobEventSchema>;

// Actions sent by the app. Strict: the caller's identity never comes from the payload.

const text = (max: number) => z.string().overwrite(visible).trim().min(1).max(max);
const optionalText = (max: number) => z.string().overwrite(visible).trim().max(max).optional();
const RequestId = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/, 'bad request id');
const Name = text(100);
const Phone = z
  .string()
  .overwrite(visible)
  .trim()
  .min(7)
  .max(20)
  .refine((s) => s.replace(/\D/g, '').length >= 7, 'expected at least 7 digits');
const Email = z.string().trim().toLowerCase().max(254).pipe(z.email());
/** Raw text; run through normaliseFobNumber to answer 'bad-number'. */
const FobNumber = text(40);

const act = <A extends string, S extends z.ZodRawShape>(action: A, shape: S) =>
  z.strictObject({ action: z.literal(action), ...shape });

const onRequest = <A extends string>(action: A) => act(action, { requestId: RequestId });

const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86_400_000;

const RequestVisit = act('requestVisit', {
  name: Name,
  phone: Phone,
  visitStart: DateStringSchema,
  visitEnd: DateStringSchema,
  partySize: PartySize,
  purpose: text(200),
}).superRefine((v, ctx) => {
  const days = dayNumber(v.visitEnd) - dayNumber(v.visitStart) + 1;
  if (days < 1) {
    ctx.addIssue({ code: 'custom', path: ['visitEnd'], message: 'ends before it starts' });
  } else if (days > MAX_VISIT_DAYS) {
    ctx.addIssue({
      code: 'custom',
      path: ['visitEnd'],
      message: `a visit is at most ${MAX_VISIT_DAYS} days`,
    });
  }
});

export const memberActionSchema = z.discriminatedUnion('action', [
  act('home', {}),
  act('requestFob', {
    name: Name,
    phone: Phone,
    gender: GenderSchema,
    reason: RequestReasonSchema,
    note: optionalText(500),
  }),
  RequestVisit,
  onRequest('cancelRequest'),
  onRequest('confirmPickup'),
  onRequest('reportLost'),
  onRequest('viewPin'),
  act('deleteAccount', { confirm: z.literal('DELETE') }),
]);
export type MemberAction = z.infer<typeof memberActionSchema>;

export const adminActionSchema = z.discriminatedUnion('action', [
  act('overview', {}),
  act('list', {
    view: z.enum(['requests', 'fobs', 'visitors']),
    /** Look for changes in the older portal now, instead of when they are next due. */
    refresh: z.literal(true).optional(),
  }),
  onRequest('detail'),
  act('approve', {
    requestId: RequestId,
    /** Permanent requests only. */
    fobNumber: FobNumber.optional(),
    expiresAt: DateStringSchema.optional(),
    message: optionalText(500),
  }),
  act('reject', {
    requestId: RequestId,
    message: z.string().overwrite(visible).trim().min(3).max(500),
  }),
  onRequest('handOver'),
  onRequest('undoAssign'),
  act('createForPerson', {
    name: Name,
    email: Email.optional(),
    phone: Phone.optional(),
    gender: GenderSchema.optional(),
    fobNumber: FobNumber,
    expiresAt: DateStringSchema.optional(),
    note: optionalText(1000),
  }),
  act('setFobNumber', { requestId: RequestId, fobNumber: FobNumber }),
  act('changeFob', {
    requestId: RequestId,
    to: z.enum(['returned', 'lost', 'revoked', 'active']),
    note: optionalText(1000),
  }),
  act('revokeVisit', { requestId: RequestId, message: optionalText(500) }),
  act('setExpiry', { requestId: RequestId, expiresAt: DateStringSchema.nullable() }),
  onRequest('confirmDoorUpdate'),
  act('addNote', { requestId: RequestId, note: text(1000) }),
  act('linkMember', { requestId: RequestId, email: Email }),
  act('managers', {}),
  /** Adds someone, or changes the name, role or areas of someone already there. */
  act('saveManager', {
    email: Email,
    name: Name,
    role: ManagerRoleSchema,
    /** Left out, they stay as they are. */
    areas: z.array(ManagerAreaSchema).min(1).max(MANAGER_AREAS.length).optional(),
  }),
  act('removeManager', { email: Email }),
  act('setBlocked', { requestId: RequestId, blocked: z.boolean(), note: optionalText(1000) }),
]);
export type AdminAction = z.infer<typeof adminActionSchema>;
