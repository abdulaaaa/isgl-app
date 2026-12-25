// The private lists managers keep: parking, housing, repairs and staff links. The server checks a
// record against these, and the app draws the lists and forms from them. Pure TS + zod only.
import { z } from 'zod';

import { AnswersSchema, isAnswer, wrongDates, type Answers, type Question } from './cases';
import { siteOf } from './content';
import { KIND_AREA, ISSUE_CATEGORIES } from './services';
import type { ManagerArea } from './fobs';

export const REGISTERS = [
  'vehicles',
  'violations',
  'rooms',
  'stays',
  'repairs',
  'staffLinks',
] as const;
export const RegisterSchema = z.enum(REGISTERS);
export type Register = z.infer<typeof RegisterSchema>;

export type RegisterField = Question & {
  /** Part of what the record is, so it can't be changed later. */
  fixed?: true;
  /** The answer is the id of a room. */
  room?: true;
};

export type RegisterSpec = {
  /** Who keeps it. Null: every manager may read it, and only leads change it. */
  area: ManagerArea | null;
  fields: readonly RegisterField[];
};

const must = { required: true } as const;
const plate = [
  { key: 'plate', label: 'Plate', type: 'text', ...must },
  { key: 'region', label: 'State', hint: 'Like IN or IL', type: 'text', ...must },
] as const satisfies readonly RegisterField[];
const notes = { key: 'notes', label: 'Notes (optional)', type: 'long' } as const;

/** Stored keys never change; labels may. */
export const REGISTER_SPECS: Record<Register, RegisterSpec> = {
  vehicles: {
    area: 'parking',
    fields: [
      ...plate.map((q) => ({ ...q, fixed: true as const })),
      { key: 'name', label: 'Whose is it?', type: 'text', ...must },
      { key: 'unit', label: 'Room or unit (optional)', type: 'text' },
      { key: 'from', label: 'Allowed from (optional)', type: 'date', when: 'any' },
      { key: 'until', label: 'Allowed until (optional)', type: 'date', when: 'any' },
      notes,
    ],
  },
  violations: {
    area: 'parking',
    fields: [
      ...plate,
      { key: 'date', label: 'Which day?', type: 'date', when: 'past', ...must },
      { key: 'time', label: 'About what time?', type: 'time', ...must },
      { key: 'place', label: 'Where was it?', type: 'text', ...must },
      { key: 'reason', label: 'What was wrong?', type: 'text', ...must },
      notes,
    ],
  },
  rooms: {
    area: 'housing',
    fields: [{ key: 'name', label: 'Room', type: 'text', ...must }, notes],
  },
  stays: {
    area: 'housing',
    fields: [
      { key: 'room', label: 'Which room?', type: 'text', ...must, room: true },
      { key: 'name', label: 'Who is staying?', type: 'text', ...must },
      { key: 'phone', label: 'Phone (optional)', type: 'text' },
      { key: 'from', label: 'First day', type: 'date', when: 'any', ...must },
      { key: 'until', label: 'Last day', type: 'date', when: 'any', ...must },
      notes,
    ],
  },
  repairs: {
    area: KIND_AREA.maintenance,
    fields: [
      { key: 'date', label: 'When was it found?', type: 'date', when: 'past', ...must },
      { key: 'place', label: 'Where?', type: 'text', ...must },
      {
        key: 'category',
        label: 'What kind of problem?',
        ...must,
        type: 'choice',
        options: ISSUE_CATEGORIES,
      },
      { key: 'problem', label: 'What was wrong?', type: 'long', ...must },
      { key: 'work', label: 'What was done? (optional)', type: 'long' },
      { key: 'by', label: 'Who fixed it? (optional)', type: 'text' },
      { key: 'cost', label: 'Cost in dollars (optional)', type: 'money' },
      {
        key: 'state',
        label: 'How is it now?',
        ...must,
        type: 'choice',
        options: [
          { key: 'ongoing', label: 'Not fixed yet' },
          { key: 'temporary', label: 'Temporary fix' },
          { key: 'done', label: 'Fixed' },
        ],
      },
      notes,
    ],
  },
  staffLinks: {
    area: null,
    fields: [
      { key: 'title', label: 'Name', type: 'text', ...must },
      { key: 'url', label: 'Link', hint: 'Starts with https://', type: 'long', ...must },
      notes,
    ],
  },
};

/** How a plate or a state is kept, however it was typed. */
export const plateOf = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

const tidy = (values: Answers): Answers => ({
  ...values,
  ...(values.plate !== undefined && { plate: plateOf(values.plate) }),
  ...(values.region !== undefined && { region: plateOf(values.region) }),
});

/** One vehicle has one record, so its id says which. Null: the id is made up. */
export const keyOf = (register: Register, values: Answers): string | null =>
  register === 'vehicles' ? `${values.region ?? ''}-${values.plate ?? ''}` : null;

/** The fields that are missing or wrong, in the order they are asked. */
export function wrongValues(register: Register, values: Answers, today: string): string[] {
  const { fields } = REGISTER_SPECS[register];
  const wrong = new Set(
    fields
      .filter((q) => (values[q.key] ? !isAnswer(q, values[q.key]!) : q.required))
      .map((q) => q.key),
  );
  Object.keys(values).forEach((key) => {
    if (!fields.some((q) => q.key === key)) wrong.add(key);
  });
  wrongDates(fields, values, today).forEach((key) => wrong.add(key));
  const { from, until, plate: number, region, url } = values;
  if (from && until && until < from) wrong.add('until');
  if (number !== undefined && !/^[A-Z0-9]{2,12}$/.test(number)) wrong.add('plate');
  if (region !== undefined && !/^[A-Z0-9]{2,30}$/.test(region)) wrong.add('region');
  if (url !== undefined && siteOf(url) === null) wrong.add('url');
  return [...fields.map((q) => q.key).filter((key) => wrong.delete(key)), ...wrong];
}

type Period = { from?: string; until?: string };
export type Phase = 'now' | 'upcoming' | 'past';

/** Where today falls in a vehicle's or a stay's dates. Both days are included. */
export function phaseOf({ from, until }: Period, today: string): Phase {
  if (from && from > today) return 'upcoming';
  return until && until < today ? 'past' : 'now';
}

/** Someone may arrive on the day another leaves. */
export const staysClash = (a: Answers, b: Answers) =>
  a.room === b.room && (a.from === b.from || (a.from! < b.until! && b.from! < a.until!));

export const RegisterRecordSchema = z.object({
  id: z.string().min(1),
  /** Goes up with every change. */
  version: z.number().int().positive(),
  values: z.record(z.string(), z.string()),
  updatedAt: z.number().int().nonnegative(),
  updatedBy: z.string(),
});
export type RegisterRecord = z.infer<typeof RegisterRecordSchema>;

export const REGISTER_ERRORS = [
  'not-manager',
  'not-lead',
  /** Someone else changed or removed it first. */
  'changed',
  /** That vehicle is on the list already. */
  'exists',
  /** Someone else has the room then. */
  'room-taken',
  /** There are stays in that room. */
  'in-use',
] as const;
export type RegisterErrorCode = (typeof REGISTER_ERRORS)[number];

const Id = z.string().regex(/^[A-Za-z0-9-]{3,50}$/);
export const registerActionSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('list'), register: RegisterSchema }),
  z.strictObject({
    action: z.literal('save'),
    register: RegisterSchema,
    /** Chosen by the app, so that sending twice can't add twice. */
    id: Id,
    /** The version being changed, or 0 for a new one. */
    version: z.number().int().nonnegative(),
    values: AnswersSchema.transform(tidy),
  }),
  z.strictObject({
    action: z.literal('remove'),
    register: RegisterSchema,
    id: Id,
    version: z.number().int().positive(),
  }),
]);
export type RegisterAction = z.infer<typeof registerActionSchema>;

/** Newest change first. `full` when there are more than could be sent. */
export type RegisterListReply = {
  records: RegisterRecord[];
  full: boolean;
  /** Records in the older portal that couldn't be used here. */
  notCopied: number;
};
export type RegisterReplies = {
  list: RegisterListReply;
  save: { record: RegisterRecord };
  remove: { removed: true };
};
