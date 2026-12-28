// The forms for ceremonies, housing, expenses, announcements and the email list, drawn from the
// questions in CASE_FORMS.
import { useState } from 'react';
import { View } from 'react-native';

import {
  CASE_FORMS,
  LONG_MAX,
  TEXT_MAX,
  type CaseKind,
  type Question,
} from '../../../shared/cases';
import { localDate } from '../../../shared/fobs';
import { MAX_DAYS_AHEAD } from '../../../shared/services';
import { MASJID } from '../../config/masjid';
import { addLocalDays } from '../../domain/time';
import { useNow } from '../../hooks/useNow';
import { ChoiceField } from '../../ui/ChoiceField';
import { PhotoField } from '../../ui/PhotoField';
import { TimeField } from '../../ui/TimeField';
import { DateField } from './DateField';
import { Field } from './fields';
import { TextLink } from './parts';
import {
  Contact,
  Details,
  group,
  Muted,
  useContact,
  useSendButton,
  type Props,
} from './serviceForms';
import type { FormState } from './ServiceScreen';

export const field = (key: string) => `answers.${key}`;

/** The order on screen, for putting the cursor on the first mistake. */
export const caseOrder = (kind: CaseKind) => [
  ...CASE_FORMS[kind].questions.map((q) => field(q.key)),
  ...['details', 'photo', 'name', 'email', 'phone'],
];

export const WRONG: Record<Question['type'], string> = {
  text: 'Write an answer.',
  long: 'Write an answer.',
  choice: 'Choose one.',
  date: 'Choose a day.',
  time: 'Choose a time.',
  number: 'Enter a number from 1 to 2000.',
  money: 'Enter an amount, like 24.50.',
};

export function caseMessage(kind: CaseKind, wrong: string): string | null {
  const q = CASE_FORMS[kind].questions.find((x) => field(x.key) === wrong);
  if (!q) return null;
  if (q.key === 'end') return 'Choose an end time after the start.';
  if (q.key === 'until') return 'Choose a last day, not before the first.';
  return WRONG[q.type];
}

/** One question, as the control that suits it. */
export function Answer({
  question: q,
  value,
  onChange,
  form,
  today,
  after,
}: {
  question: Question;
  value: string | undefined;
  onChange: (value: string) => void;
  form: Pick<FormState, 'errors' | 'ref'>;
  today: string;
  /** For an end: the start it has to follow. */
  after: string | undefined;
}) {
  const name = field(q.key);
  const shared = { label: q.label, inputRef: form.ref(name), error: form.errors[name] };
  // A car or a tenant may be allowed for years.
  const reach = q.type === 'date' && q.when === 'any' ? 4 : 1;
  switch (q.type) {
    case 'choice':
      return (
        <View style={{ gap: 6 }}>
          <ChoiceField
            wrap
            {...shared}
            error={value ? null : shared.error}
            options={q.options}
            value={value ?? null}
            onChange={onChange}
            onClear={q.required ? undefined : () => onChange('')}
          />
          {q.hint ? <Muted>{q.hint}</Muted> : null}
        </View>
      );
    case 'date':
      return (
        <DateField
          {...shared}
          value={value || null}
          onChange={(d) => onChange(d ?? '')}
          today={today}
          onClear={q.required ? undefined : () => onChange('')}
          from={after ?? (q.when === 'upcoming' ? today : addLocalDays(today, -MAX_DAYS_AHEAD))}
          to={q.when === 'past' ? today : addLocalDays(today, MAX_DAYS_AHEAD * reach)}
        />
      );
    case 'time':
      return <TimeField {...shared} value={value || null} onChange={onChange} min={after} />;
    default: {
      const digits = q.type === 'number' || q.type === 'money';
      return (
        <Field
          {...shared}
          hint={q.hint}
          value={value ?? ''}
          onChangeText={onChange}
          keyboardType={q.type === 'number' ? 'number-pad' : digits ? 'decimal-pad' : undefined}
          maxLength={digits ? 10 : q.type === 'long' ? LONG_MAX : TEXT_MAX}
          multiline={q.type === 'long'}
        />
      );
    }
  }
}

/** "$1,240.5" as people type it, "1240.50" as it is kept. */
export function moneyText(typed: string): string {
  const plain = typed.replace(/[$,\s]/g, '');
  return /^\d+\.\d$/.test(plain) ? `${plain}0` : plain.replace(/\.$/, '');
}

const GUIDES = {
  nikah: 'How to arrange a Nikah',
  janazah: 'What happens next, burial site and costs',
};

export function CaseFields({ kind, sender, form, submitRef }: Props & { kind: CaseKind }) {
  const { intro, questions, details: open, phone, photo: asksPhoto } = CASE_FORMS[kind];
  const today = localDate(useNow(60_000));
  const contact = useContact(sender);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [details, setDetails] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);

  useSendButton(submitRef, () => {
    const sent = Object.fromEntries(
      questions.map((q) => {
        const value = answers[q.key] ?? '';
        return [q.key, q.type === 'money' ? moneyText(value) : value];
      }),
    );
    form.send(
      {
        name: contact.name,
        email: contact.email,
        phone: phone === 'none' ? '' : contact.phone,
        details,
        answers: sent,
        photo: photo ?? undefined,
      },
      sender.email === null && !contact.email.trim() && kind !== 'janazah' ? ['email'] : [],
    );
  });

  const change = (key: string, value: string) =>
    setAnswers((old) => {
      const next = { ...old, [key]: value };
      // An end that no longer follows its start is asked again.
      if (key === 'start' && next.end && next.end <= value) delete next.end;
      if (key === 'date' && next.until && next.until < value) delete next.until;
      return next;
    });
  const after: Record<string, string | undefined> = { end: answers.start, until: answers.date };

  return (
    <View style={group}>
      <Muted>{intro}</Muted>
      {kind === 'janazah' ? (
        <TextLink
          label={`Call the office: ${MASJID.contact.phoneDisplay}`}
          url={`tel:${MASJID.contact.phoneE164}`}
        />
      ) : null}
      {kind === 'nikah' || kind === 'janazah' ? (
        <TextLink label={GUIDES[kind]} url={MASJID.pages[kind]} />
      ) : null}
      {questions.map((q) => (
        <Answer
          key={q.key}
          question={q}
          value={answers[q.key]}
          onChange={(value) => change(q.key, value)}
          form={form}
          today={today}
          after={after[q.key] || undefined}
        />
      ))}
      <Details label={open.label} value={details} onChange={setDetails} form={form} />
      {asksPhoto ? (
        <>
          <PhotoField
            label={asksPhoto.label}
            value={photo}
            onChange={setPhoto}
            error={form.errors.photo}
          />
          <Muted>{asksPhoto.hint}</Muted>
        </>
      ) : null}
      <Contact
        contact={contact}
        sender={sender}
        form={form}
        emailLabel={kind === 'janazah' ? 'Email (optional)' : 'Email'}
        phone={phone !== 'none'}
        phoneLabel={phone === 'required' ? 'Phone' : undefined}
      />
    </View>
  );
}
