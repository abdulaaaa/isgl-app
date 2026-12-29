// The forms for ceremonies, housing, expenses, announcements and the email list, as lists of
// questions. The server checks answers against them, the app draws the forms from them, and managers
// read the answers with the same labels. Pure TS + zod only.
import { z } from 'zod';

import { DateStringSchema } from './schema';
import { visible } from './text';

export const CASE_KINDS = [
  'nikah',
  'janazah',
  'housing',
  'reimbursement',
  'media',
  'emailList',
] as const;
export const CaseKindSchema = z.enum(CASE_KINDS);
export type CaseKind = z.infer<typeof CaseKindSchema>;
export const isCase = (kind: string): kind is CaseKind =>
  (CASE_KINDS as readonly string[]).includes(kind);

type Options = readonly { key: string; label: string }[];
export type Question = {
  key: string;
  label: string;
  required?: true;
  hint?: string;
} & (
  | { type: 'text' | 'long' | 'time' | 'number' | 'money' }
  /** `upcoming` can't be before today, `past` can't be after it. */
  | { type: 'date'; when: 'upcoming' | 'past' | 'any' }
  | { type: 'choice'; options: Options }
);

export type CaseForm = {
  /** Said before the questions. */
  intro: string;
  questions: readonly Question[];
  /** The label of the open question every request has. */
  details: { label: string; required: boolean };
  needsSignIn: boolean;
  phone: 'required' | 'optional' | 'none';
  /** A picture can come with it. */
  photo?: { label: string; hint: string };
};

const pick = (
  ...options: [key: string, label: string][]
): { type: 'choice'; options: Options } => ({
  type: 'choice',
  options: options.map(([key, label]) => ({ key, label })),
});
const must = { required: true } as const;

/** Stored keys never change; labels may. */
export const CASE_FORMS: Record<CaseKind, CaseForm> = {
  nikah: {
    intro:
      'Tell us about the Nikah you have in mind. It isn\u2019t booked until ISGL confirms it with you. ISGL\u2019s website explains what to do first, such as getting a marriage license. Please don\u2019t send licenses or IDs here.',
    needsSignIn: false,
    phone: 'required',
    details: { label: 'Questions for the Imam, or anything else (optional)', required: false },
    questions: [
      {
        key: 'relation',
        label: 'Who are you?',
        ...must,
        ...pick(
          ['groom', 'The groom'],
          ['bride', 'The bride'],
          ['wali', 'Wali / guardian'],
          ['family', 'Parent / family'],
          ['friend', 'Friend / representative'],
          ['other', 'Other'],
        ),
      },
      { key: 'groom', label: 'Groom\u2019s full name', type: 'text', ...must },
      { key: 'bride', label: 'Bride\u2019s full name', type: 'text', ...must },
      { key: 'date', label: 'Which day?', type: 'date', when: 'upcoming', ...must },
      { key: 'start', label: 'Starts', type: 'time', ...must },
      { key: 'end', label: 'Ends', type: 'time', ...must },
      {
        key: 'wali',
        label: 'Wali',
        hint: 'A bride marrying for the first time needs her wali\u2019s permission.',
        ...must,
        ...pick(
          ['permission', 'First marriage, with her wali\u2019s permission'],
          ['before', 'Married before, will confirm with the Imam'],
          ['guidance', 'We need the Imam\u2019s guidance'],
        ),
      },
      {
        key: 'basement',
        label: 'Would you like the basement for guests?',
        ...must,
        ...pick(['no', 'No'], ['yes', 'Yes']),
      },
      { key: 'people', label: 'How many people? (optional)', type: 'number' },
    ],
  },
  janazah: {
    intro:
      'Inna lillahi wa inna ilayhi raji\u2019un. Please tell ISGL right away. If it is urgent, call the office. ISGL\u2019s website explains what happens next, the burial site and the costs. If the costs are hard for you, tell us and we will talk with you.',
    needsSignIn: false,
    phone: 'required',
    details: { label: 'Anything else we should know (optional)', required: false },
    questions: [
      { key: 'relation', label: 'How are you related to them?', type: 'text', ...must },
      { key: 'deceased', label: 'Name of the person who passed away', type: 'text', ...must },
      {
        key: 'gender',
        label: 'Were they a man or a woman? (optional)',
        ...pick(['male', 'Man'], ['female', 'Woman'], ['discuss', 'Prefer to discuss']),
      },
      { key: 'date', label: 'Which day? (optional)', type: 'date', when: 'upcoming' },
      { key: 'start', label: 'What time, if you know? (optional)', type: 'time' },
      {
        key: 'kafan',
        label: 'Do you need a kafan and supplies?',
        ...must,
        ...pick(['yes', 'Yes'], ['no', 'No'], ['unsure', 'Not sure']),
      },
      {
        key: 'imam',
        label: 'Do you need an Imam to lead the prayer?',
        ...must,
        ...pick(['yes', 'Yes'], ['no', 'No'], ['unsure', 'Not sure']),
      },
      {
        key: 'costs',
        label: 'Would you like to talk about help with costs? (optional)',
        ...pick(['no', 'No'], ['yes', 'Yes, contact me']),
      },
    ],
  },
  housing: {
    intro:
      'Ask for a short stay. This doesn\u2019t promise a room. ISGL will check what is free and contact you, and will need to see a valid photo ID. Please don\u2019t send your ID here.',
    needsSignIn: false,
    phone: 'required',
    details: { label: 'Anything else we should know (optional)', required: false },
    questions: [
      { key: 'gender', label: 'Gender', ...must, ...pick(['male', 'Male'], ['female', 'Female']) },
      {
        key: 'affiliation',
        label: 'Which describes you? (optional)',
        ...pick(
          ['student', 'Purdue student'],
          ['staff', 'Purdue staff / faculty'],
          ['community', 'Community member'],
          ['visitor', 'Visitor'],
          ['other', 'Other'],
        ),
      },
      { key: 'date', label: 'First day', type: 'date', when: 'upcoming', ...must },
      { key: 'until', label: 'Last day', type: 'date', when: 'upcoming', ...must },
      {
        key: 'tenant',
        label: 'Has someone living there agreed to share their room?',
        ...must,
        ...pick(['no', 'No'], ['yes', 'Yes']),
      },
      { key: 'room', label: 'Their room number, if so (optional)', type: 'text' },
    ],
  },
  reimbursement: {
    intro:
      'For people who paid for something for ISGL. Please don\u2019t send bank or card numbers here. The accounting team will ask how to pay you.',
    needsSignIn: true,
    phone: 'optional',
    details: { label: 'What was it for?', required: true },
    photo: { label: 'Receipt (optional)', hint: 'Cover any card numbers first.' },
    questions: [
      { key: 'committee', label: 'Your role or committee', type: 'text', ...must },
      { key: 'date', label: 'When did you pay?', type: 'date', when: 'past', ...must },
      { key: 'amount', label: 'Amount in dollars', type: 'money', ...must },
      {
        key: 'category',
        label: 'What kind of expense?',
        ...must,
        ...pick(
          ['event', 'Event'],
          ['supplies', 'Supplies'],
          ['maintenance', 'Maintenance'],
          ['food', 'Food'],
          ['travel', 'Travel'],
          ['education', 'Program / education'],
          ['other', 'Other'],
        ),
      },
      { key: 'payTo', label: 'Who should be paid, if not you? (optional)', type: 'text' },
    ],
  },
  media: {
    intro: 'For coordinators and volunteers who want something announced to the community.',
    needsSignIn: true,
    phone: 'none',
    details: { label: 'What should it say?', required: true },
    questions: [
      { key: 'committee', label: 'Your role or committee', type: 'text', ...must },
      { key: 'title', label: 'Title', type: 'text', ...must },
      { key: 'date', label: 'Publish on (optional)', type: 'date', when: 'upcoming' },
      {
        key: 'where',
        label: 'Where should it go?',
        ...must,
        ...pick(
          ['app', 'The app'],
          ['social', 'Social media'],
          ['email', 'Community email'],
          ['appSocial', 'App and social media'],
          ['all', 'Everywhere'],
        ),
      },
      { key: 'links', label: 'Links to a flyer or files, or other notes (optional)', type: 'long' },
    ],
  },
  emailList: {
    intro: 'Join ISGL\u2019s community email list, change your details, or leave it.',
    needsSignIn: false,
    phone: 'none',
    details: { label: 'Anything else (optional)', required: false },
    questions: [
      {
        key: 'action',
        label: 'What would you like?',
        ...must,
        ...pick(['add', 'Add me'], ['update', 'Change my details'], ['remove', 'Remove me']),
      },
      {
        key: 'affiliation',
        label: 'Which describes you? (optional)',
        ...pick(
          ['student', 'Purdue student'],
          ['staff', 'Purdue staff / faculty'],
          ['community', 'Community member'],
          ['other', 'Other'],
        ),
      },
    ],
  },
};

export const TEXT_MAX = 160;
export const LONG_MAX = 1000;
export const MAX_AMOUNT = 100_000;

/** Whether an answer that isn't empty is a proper one. */
export function isAnswer(q: Question, answer: string): boolean {
  switch (q.type) {
    case 'text':
      return answer.length <= TEXT_MAX;
    case 'long':
      return answer.length <= LONG_MAX;
    case 'time':
      return /^([01]\d|2[0-3]):[0-5]\d$/.test(answer);
    case 'number':
      return /^[1-9]\d{0,3}$/.test(answer) && Number(answer) <= 2000;
    case 'money':
      return (
        /^\d{1,6}(\.\d{2})?$/.test(answer) && Number(answer) > 0 && Number(answer) <= MAX_AMOUNT
      );
    case 'date':
      return DateStringSchema.safeParse(answer).success;
    case 'choice':
      return q.options.some((o) => o.key === answer);
  }
}

export type Answers = Record<string, string>;

/** The questions answered wrongly or missed, in the order they are asked. */
export function wrongAnswers(kind: CaseKind, answers: Answers): string[] {
  const { questions } = CASE_FORMS[kind];
  const wrong = questions
    .filter((q) => {
      const answer = answers[q.key];
      return answer ? !isAnswer(q, answer) : q.required;
    })
    .map((q) => q.key);
  // An unknown question is refused, never ignored.
  wrong.push(...Object.keys(answers).filter((key) => !questions.some((q) => q.key === key)));
  const { start, end, date, until } = answers;
  if (start && end && end <= start && !wrong.includes('end')) wrong.push('end');
  if (date && until && until < date && !wrong.includes('until')) wrong.push('until');
  return wrong;
}

/** Dates on the wrong side of today, which a schema can't check. */
export function wrongDates(
  questions: readonly Question[],
  answers: Answers,
  today: string,
): string[] {
  return questions
    .filter((q) => {
      const answer = answers[q.key];
      if (q.type !== 'date' || q.when === 'any' || !answer) return false;
      return q.when === 'upcoming' ? answer < today : answer > today;
    })
    .map((q) => q.key);
}

/** Trims, and drops what was left empty. */
export const AnswersSchema = z
  .record(z.string().max(40), z.string().overwrite(visible).trim().max(LONG_MAX))
  .transform((a): Answers => Object.fromEntries(Object.entries(a).filter(([, v]) => v !== '')));

export const CaseStatusSchema = z.enum(['new', 'inProgress', 'approved', 'declined', 'closed']);
export type CaseStatus = z.infer<typeof CaseStatusSchema>;

const MOVES: Record<CaseStatus, readonly CaseStatus[]> = {
  new: ['inProgress', 'approved', 'declined', 'closed'],
  inProgress: ['approved', 'declined', 'closed'],
  approved: ['inProgress', 'closed'],
  declined: ['inProgress'],
  closed: ['inProgress'],
};
/** There is nothing to approve about joining a list. */
export const canMoveCase = (kind: CaseKind, from: CaseStatus, to: CaseStatus) =>
  !(kind === 'emailList' && (to === 'approved' || to === 'declined')) && MOVES[from].includes(to);
