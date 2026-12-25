import { useEffect, useState, type RefObject } from 'react';
import { AccessibilityInfo, Platform, Text, View } from 'react-native';

import { localDate } from '../../../shared/fobs';
import {
  FRIDAY_RATINGS,
  FRIDAY_TOPICS,
  ISSUE_CATEGORIES,
  JUMUAH_SESSIONS,
  KHUTBAH_LENGTHS,
  MAX_DAYS_AHEAD,
  MAX_DETAILS,
  RATINGS,
  SPACES,
  URGENCIES,
  USES,
  VOLUNTEER_AREAS,
  type ServiceForm,
  type ServiceKind,
  type Space,
} from '../../../shared/services';
import { MASJID } from '../../config/masjid';
import { addLocalDays } from '../../domain/time';
import { useNow } from '../../hooks/useNow';
import { ChoiceField } from '../../ui/ChoiceField';
import { Button } from '../../ui/form';
import { Glass } from '../../ui/Glass';
import { PhotoField } from '../../ui/PhotoField';
import { tokens, useTheme } from '../../ui/theme';
import { TimeField } from '../../ui/TimeField';
import { SwitchRow } from '../settings/controls';
import { Field } from './fields';
import { dateWords } from './items';
import { TextLink } from './parts';
import { DayCalendar } from './RangeCalendar';
import type { FormState, Sender } from './ServiceScreen';

export type Props = {
  kind: ServiceKind;
  sender: Sender;
  form: FormState;
  /** The page's Send button calls whatever is put here. */
  submitRef: RefObject<() => void>;
};

/** Keeps the Send button on the page pointed at the latest answers. */
export function useSendButton(submitRef: Props['submitRef'], send: () => void) {
  useEffect(() => {
    submitRef.current = send;
  });
}

export const group = { paddingHorizontal: 16, gap: 16 } as const;

export function Muted({ children }: { children: string }) {
  const { palette, type } = useTheme();
  return <Text style={[type.callout, { color: palette.inkMuted }]}>{children}</Text>;
}

/** The long answer. The count appears only near the limit. */
export function Details({
  label,
  value,
  onChange,
  form,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  form: FormState;
}) {
  return (
    <Field
      inputRef={form.ref('details')}
      label={label}
      value={value}
      onChangeText={onChange}
      error={form.errors.details}
      hint={
        value.length > MAX_DETAILS - 200
          ? `${value.length} of ${MAX_DETAILS} characters`
          : undefined
      }
      maxLength={MAX_DETAILS}
      multiline
    />
  );
}

export function useContact(sender: Sender) {
  const [name, setName] = useState(sender.name);
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState(sender.phone);
  return { name, setName, email, setEmail, phone, setPhone };
}

export function Contact({
  contact: c,
  sender,
  form,
  emailLabel = 'Email',
  emailHint,
  phone = false,
  phoneLabel = 'Phone (optional)',
}: {
  contact: ReturnType<typeof useContact>;
  sender: Sender;
  form: FormState;
  emailLabel?: string;
  emailHint?: string;
  phone?: boolean;
  phoneLabel?: string;
}) {
  return (
    <>
      <Field
        inputRef={form.ref('name')}
        label="Your name"
        value={c.name}
        onChangeText={c.setName}
        error={form.errors.name}
        autoComplete="name"
        maxLength={100}
      />
      {sender.email === null ? (
        <Field
          inputRef={form.ref('email')}
          label={emailLabel}
          hint={emailHint}
          value={c.email}
          onChangeText={c.setEmail}
          error={form.errors.email}
          autoComplete="email"
          autoCapitalize="none"
          keyboardType="email-address"
          maxLength={254}
        />
      ) : (
        <Muted>{`We\u2019ll answer at ${sender.email}.`}</Muted>
      )}
      {phone ? (
        <Field
          inputRef={form.ref('phone')}
          label={phoneLabel}
          value={c.phone}
          onChangeText={c.setPhone}
          error={form.errors.phone}
          autoComplete="tel"
          keyboardType="phone-pad"
          maxLength={20}
        />
      ) : null}
    </>
  );
}

/** Turns empty choices into missing ones, which is how the rules read "not answered". */
const answered = <T,>(value: T | null) => value ?? undefined;

export function MaintenanceForm({ sender, form, submitRef }: Props) {
  const { palette, type } = useTheme();
  const contact = useContact(sender);
  const [location, setLocation] = useState('');
  const [category, setCategory] = useState<(typeof ISSUE_CATEGORIES)[number]['key'] | null>(null);
  const [urgency, setUrgency] = useState<(typeof URGENCIES)[number]['key']>('normal');
  const [details, setDetails] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  useSendButton(submitRef, () =>
    form.send({
      name: contact.name,
      email: contact.email,
      location,
      category: answered(category),
      urgency,
      details,
      photo: answered(photo),
    }),
  );
  return (
    <View style={group}>
      <Field
        inputRef={form.ref('location')}
        label="Where is it?"
        value={location}
        onChangeText={setLocation}
        error={form.errors.location}
        maxLength={160}
      />
      <Details label={'What\u2019s wrong?'} value={details} onChange={setDetails} form={form} />
      <ChoiceField
        wrap
        inputRef={form.ref('urgency')}
        label="How urgent is it?"
        options={URGENCIES}
        value={urgency}
        onChange={setUrgency}
      />
      {urgency === 'safety' ? (
        <View accessibilityLiveRegion="polite">
          <Text style={[type.body, { color: palette.ink }]}>
            If someone could get hurt now, call. In an emergency, call 911.
          </Text>
          <TextLink
            label={`Call the office: ${MASJID.contact.phoneDisplay}`}
            url={`tel:${MASJID.contact.phoneE164}`}
          />
        </View>
      ) : null}
      <ChoiceField
        wrap
        label="What kind of problem? (optional)"
        options={ISSUE_CATEGORIES}
        value={category}
        onChange={setCategory}
        onClear={() => setCategory(null)}
      />
      <PhotoField
        label="Photo (optional)"
        value={photo}
        onChange={setPhoto}
        error={form.errors.photo}
      />
      <Muted>Please leave people out of the photo.</Muted>
      <Contact
        contact={contact}
        sender={sender}
        form={form}
        emailLabel="Email (optional)"
        emailHint={'So that we can tell you when it\u2019s fixed.'}
      />
    </View>
  );
}

export function SpaceForm({ sender, form, submitRef }: Props) {
  const { palette, type } = useTheme();
  const today = localDate(useNow(60_000));
  const contact = useContact(sender);
  const [space, setSpace] = useState<Space | null>(null);
  const [use, setUse] = useState<(typeof USES)[number]['key'] | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [start, setStart] = useState<string | null>(null);
  const [end, setEnd] = useState<string | null>(null);
  const [eventName, setEventName] = useState('');
  const [organization, setOrganization] = useState('');
  const [people, setPeople] = useState('');
  const [details, setDetails] = useState('');
  const [help, setHelp] = useState('');
  const [listPublicly, setListPublicly] = useState(false);
  const event = use === 'event';
  const last = addLocalDays(today, MAX_DAYS_AHEAD);

  useSendButton(submitRef, () =>
    form.send(
      {
        name: contact.name,
        phone: contact.phone,
        space: answered(space),
        use: answered(use),
        date: answered(date),
        start: answered(start),
        end: answered(end),
        eventName: event ? eventName : '',
        organization,
        people: people.trim() ? Number(people) : undefined,
        details,
        help: event ? help : '',
        listPublicly: event && listPublicly,
      },
      // The rules compare times only once everything else is right.
      start && end && end <= start ? ['end'] : [],
    ),
  );
  const pickDate = (next: string) => {
    setDate(next);
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(dateWords(next, true));
  };
  const pickStart = (next: string) => {
    setStart(next);
    if (end && end <= next) setEnd(null);
  };

  return (
    <>
      <View style={group}>
        <Muted>{'The space isn\u2019t reserved until a manager approves your request.'}</Muted>
        <ChoiceField
          wrap
          inputRef={form.ref('space')}
          label="Which space?"
          options={SPACES}
          value={space}
          onChange={setSpace}
          error={space ? null : form.errors.space}
        />
        <ChoiceField
          inputRef={form.ref('use')}
          label={'What\u2019s it for?'}
          options={USES}
          value={use}
          onChange={setUse}
          error={use ? null : form.errors.use}
        />
        {event ? (
          <Field
            inputRef={form.ref('eventName')}
            label="Name of the event (optional)"
            value={eventName}
            onChangeText={setEventName}
            error={form.errors.eventName}
            maxLength={160}
          />
        ) : null}
        <View style={{ gap: 2 }}>
          <Text accessibilityRole="header" style={[type.callout, { color: palette.ink }]}>
            Which day?
          </Text>
          <Text accessibilityLiveRegion="polite" style={[type.body, { color: palette.ink }]}>
            {date ? dateWords(date, true) : 'Tap a day.'}
          </Text>
          {form.errors.date && !date ? (
            <Text
              accessibilityLiveRegion="polite"
              style={[type.caption, { color: palette.danger }]}
            >
              {form.errors.date}
            </Text>
          ) : null}
        </View>
      </View>
      <View style={{ paddingVertical: 8 }}>
        <DayCalendar
          single
          today={today}
          last={last}
          range={{ start: date, end: null }}
          canPick={(d) => d >= today && d <= last}
          onPick={pickDate}
        />
      </View>
      <View style={[group, { paddingTop: 8 }]}>
        <TimeField
          inputRef={form.ref('start')}
          label="Starts"
          value={start}
          onChange={pickStart}
          error={form.errors.start}
        />
        <TimeField
          inputRef={form.ref('end')}
          label="Ends"
          value={end}
          onChange={setEnd}
          min={start ?? undefined}
          error={form.errors.end}
        />
        <Details
          label={event ? 'Tell us about the event' : 'What will you use it for?'}
          value={details}
          onChange={setDetails}
          form={form}
        />
        <Field
          inputRef={form.ref('people')}
          label="How many people? (optional)"
          value={people}
          onChangeText={setPeople}
          error={form.errors.people}
          keyboardType="number-pad"
          maxLength={4}
        />
        <Field
          inputRef={form.ref('organization')}
          label="Group or organization (optional)"
          value={organization}
          onChangeText={setOrganization}
          error={form.errors.organization}
          maxLength={160}
        />
        {event ? (
          <>
            <Field
              inputRef={form.ref('help')}
              label="What do you need from us? (optional)"
              hint="Tables, chairs, a microphone."
              value={help}
              onChangeText={setHelp}
              error={form.errors.help}
              maxLength={1000}
              multiline
            />
            <Card>
              <SwitchRow
                label="You may announce it"
                detail="If it is approved, everyone can see its name, your group, the place, day and time."
                value={listPublicly}
                onValueChange={setListPublicly}
              />
            </Card>
          </>
        ) : null}
        <Contact contact={contact} sender={sender} form={form} phone />
      </View>
    </>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <Glass>
      {/* Negative margin clips the row's hairline inside the card. */}
      <View style={{ marginBottom: -tokens.hairline }}>{children}</View>
    </Glass>
  );
}

export function VolunteerForm({ sender, form, submitRef }: Props) {
  const contact = useContact(sender);
  const [area, setArea] = useState<(typeof VOLUNTEER_AREAS)[number]['key'] | null>(null);
  const [details, setDetails] = useState('');
  useSendButton(submitRef, () =>
    form.send(
      {
        name: contact.name,
        email: contact.email,
        phone: contact.phone,
        area: answered(area),
        details,
      },
      sender.email === null && !contact.email.trim() ? ['email'] : [],
    ),
  );
  return (
    <View style={group}>
      <ChoiceField
        wrap
        label="What would you like to help with? (optional)"
        options={VOLUNTEER_AREAS}
        value={area}
        onChange={setArea}
        onClear={() => setArea(null)}
      />
      <Details
        label="When are you free, and what can you do?"
        value={details}
        onChange={setDetails}
        form={form}
      />
      <Contact contact={contact} sender={sender} form={form} phone />
    </View>
  );
}

type FridayAnswers = Extract<ServiceForm, { kind: 'friday' }>;

/** Friday and general feedback: nobody's name goes with it unless they switch that on. */
export function FeedbackForm({ kind, sender, form, submitRef }: Props) {
  const friday = kind === 'friday';
  const contact = useContact(sender);
  const [share, setShare] = useState(false);
  const [details, setDetails] = useState('');
  const [session, setSession] = useState<FridayAnswers['session'] | null>(null);
  const [ratings, setRatings] = useState<FridayAnswers['ratings']>({});
  const [khutbahLength, setLength] = useState<(typeof KHUTBAH_LENGTHS)[number]['key'] | null>(null);
  const [topic, setTopic] = useState<(typeof FRIDAY_TOPICS)[number]['key'] | null>(null);
  const [more, setMore] = useState(false);
  useSendButton(submitRef, () =>
    form.send(
      {
        share,
        name: share ? contact.name : '',
        email: share ? contact.email : '',
        details,
        ...(friday
          ? {
              session: answered(session),
              ratings,
              khutbahLength: answered(khutbahLength),
              topic: answered(topic),
            }
          : {}),
      },
      share && !contact.name.trim() ? ['name'] : [],
    ),
  );
  const rate = (key: keyof FridayAnswers['ratings'], label: string) => (
    <ChoiceField
      key={key}
      wrap
      label={`${label} (optional)`}
      options={RATINGS}
      value={ratings[key] ?? null}
      onChange={(value) => setRatings({ ...ratings, [key]: value })}
      onClear={() => setRatings({ ...ratings, [key]: undefined })}
    />
  );
  const [overall, ...others] = FRIDAY_RATINGS;
  return (
    <View style={group}>
      {friday ? (
        <>
          <ChoiceField
            wrap
            inputRef={form.ref('session')}
            label={'Which Jumu\u2019ah?'}
            options={JUMUAH_SESSIONS}
            value={session}
            onChange={setSession}
            error={session ? null : form.errors.session}
          />
          {rate(overall!.key, overall!.label)}
        </>
      ) : null}
      <Details
        label={friday ? 'What went well, or could be better?' : 'What would you like to tell us?'}
        value={details}
        onChange={setDetails}
        form={form}
      />
      {friday && !more ? (
        <Button kind="quiet" label="Rate more (optional)" onPress={() => setMore(true)} />
      ) : null}
      {friday && more ? (
        <>
          {others.map((r) => rate(r.key, r.label))}
          <ChoiceField
            wrap
            label="Length of the khutbah (optional)"
            options={KHUTBAH_LENGTHS}
            value={khutbahLength}
            onChange={setLength}
            onClear={() => setLength(null)}
          />
          <ChoiceField
            wrap
            label="This is mostly about (optional)"
            options={FRIDAY_TOPICS}
            value={topic}
            onChange={setTopic}
            onClear={() => setTopic(null)}
          />
        </>
      ) : null}
      <Card>
        <SwitchRow
          label="Share my name"
          detail={
            share
              ? 'ISGL will see who this is from.'
              : 'Sent without your name, even if you\u2019re signed in. We can\u2019t reply.'
          }
          value={share}
          onValueChange={setShare}
        />
      </Card>
      {share ? (
        <Contact contact={contact} sender={sender} form={form} emailLabel="Email (optional)" />
      ) : null}
    </View>
  );
}
