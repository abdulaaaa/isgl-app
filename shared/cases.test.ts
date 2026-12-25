import { CASE_FORMS, CASE_KINDS, type CaseKind, type Question } from './cases';
import { canMove, caseDateProblems, ServiceFormSchema, type CaseSubmission } from './services';

const sample = (q: Question): string => {
  switch (q.type) {
    case 'choice':
      return q.options[0]!.key;
    case 'date':
      return '2026-12-30';
    case 'time':
      return q.key === 'end' ? '15:00' : '14:00';
    case 'number':
      return '40';
    case 'money':
      return '12.50';
    default:
      return 'Example';
  }
};
const full = (kind: CaseKind) => ({
  kind,
  name: 'Amina Example',
  email: 'amina@example.com',
  phone: '765-555-0101',
  details: 'Some words',
  answers: Object.fromEntries(CASE_FORMS[kind].questions.map((q) => [q.key, sample(q)])),
});
const problems = (form: object) =>
  ServiceFormSchema.safeParse(form).error?.issues.map((i) => i.path.join('.')) ?? [];

describe.each(CASE_KINDS)('the %s form', (kind) => {
  const { questions, details, phone, photo } = CASE_FORMS[kind];

  it('takes every answer, or only the required ones', () => {
    expect(ServiceFormSchema.parse(full(kind))).toEqual(full(kind));
    const needed = questions.filter((q) => q.required).map((q) => [q.key, sample(q)]);
    expect(problems({ ...full(kind), answers: Object.fromEntries(needed) })).toEqual([]);
  });

  it('names each required answer that is missing or blank', () => {
    for (const q of questions.filter((x) => x.required)) {
      const answers = { ...full(kind).answers, [q.key]: '  ' };
      expect(problems({ ...full(kind), answers })).toContain(`answers.${q.key}`);
    }
    expect(problems({ ...full(kind), details: '' })).toEqual(details.required ? ['details'] : []);
    expect(problems({ ...full(kind), phone: '' })).toEqual(phone === 'required' ? ['phone'] : []);
    expect(problems({ ...full(kind), photo: 'AAAA' })).toEqual(photo ? [] : ['photo']);
  });

  it('refuses a question it doesn\u2019t ask', () => {
    const answers = { ...full(kind).answers, constructor: 'x' };
    expect(problems({ ...full(kind), answers })).toEqual(['answers.constructor']);
  });
});

it.each([
  ['nikah', { start: '15:00', end: '14:00' }, 'end'],
  ['nikah', { relation: 'stranger' }, 'relation'],
  ['nikah', { people: '0' }, 'people'],
  ['housing', { date: '2027-01-05', until: '2027-01-04' }, 'until'],
  ['housing', { date: '2027-02-30', until: '2027-03-02' }, 'date'],
  ['reimbursement', { amount: '0.00' }, 'amount'],
  ['reimbursement', { amount: '12.5' }, 'amount'],
  ['reimbursement', { amount: '-5' }, 'amount'],
  ['reimbursement', { committee: 'x'.repeat(161) }, 'committee'],
] as const)('refuses a wrong %s answer: %j', (kind, wrong, field) => {
  const form = full(kind);
  expect(problems({ ...form, answers: { ...form.answers, ...wrong } })).toEqual([
    `answers.${field}`,
  ]);
});

it('knows which side of today a date belongs on', () => {
  const on = (kind: CaseKind, date: string) =>
    caseDateProblems(
      { ...full(kind), answers: { date } } as CaseSubmission,
      new Date('2026-12-24T17:00:00Z'),
    );
  expect(on('nikah', '2026-12-23')).toEqual(['date']);
  expect(on('nikah', '2026-12-24')).toEqual([]);
  expect(on('reimbursement', '2026-12-25')).toEqual(['date']);
  expect(on('reimbursement', '2026-12-24')).toEqual([]);
});

it('approves and declines everything but the email list', () => {
  for (const kind of CASE_KINDS) {
    const decides = kind !== 'emailList';
    expect(canMove(kind, 'new', 'approved')).toBe(decides);
    expect(canMove(kind, 'inProgress', 'declined')).toBe(decides);
    expect(canMove(kind, 'approved', 'closed')).toBe(true);
    expect(canMove(kind, 'closed', 'inProgress')).toBe(true);
    expect(canMove(kind, 'closed', 'approved')).toBe(false);
    expect(canMove(kind, 'new', 'fixed')).toBe(false);
    expect(canMove(kind, 'declined', 'cancelled')).toBe(false);
  }
});
