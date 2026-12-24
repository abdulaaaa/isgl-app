import { useRef, useState } from 'react';
import { AccessibilityInfo, Platform, Text, View } from 'react-native';

import type { HomeReply } from '../../../shared/fobReplies';
import { localDate } from '../../../shared/fobs';
import { useNow } from '../../hooks/useNow';
import { Button, Notice } from '../../ui/form';
import { Glass } from '../../ui/Glass';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { tokens, useTheme } from '../../ui/theme';
import { StepperRow } from '../settings/controls';
import { Field, type Focusable } from './fields';
import { FormPage, useSubmit } from './FormPage';
import { dateWords, rangeWords } from './items';
import { dayCount, type Range } from './range';
import { RangeCalendar } from './RangeCalendar';

const PARTY_MAX = 20;

const MESSAGES = {
  name: 'Enter your name.',
  phone: 'Enter a phone number with at least 7 digits.',
  visitStart: 'Choose your dates.',
  visitEnd: 'A visit can be at most 30 days.',
  purpose: 'Say what your visit is for.',
};

function summary({ start, end }: Range): string {
  if (!start) return 'Tap the day you arrive.';
  if (!end) return `${dateWords(start)}. Tap the day you leave, or send for this day only.`;
  if (start === end) return `${dateWords(start)} (1 day)`;
  return `${rangeWords(start, end)} (${dayCount(start, end)} days)`;
}

function Form({ profile }: { profile: HomeReply['profile'] }) {
  const { palette, type } = useTheme();
  // The masjid's date, not the device's.
  const today = localDate(useNow(60_000));
  const [name, setName] = useState(profile.name);
  const [phone, setPhone] = useState(profile.phone);
  const [when, setWhen] = useState<'today' | 'other'>('today');
  const [range, setRange] = useState<Range>({ start: null, end: null });
  const [party, setParty] = useState(1);
  const [purpose, setPurpose] = useState('');
  const nameRef = useRef<Focusable>(null);
  const phoneRef = useRef<Focusable>(null);
  const purposeRef = useRef<Focusable>(null);
  const { submit, busy, errors, refusal } = useSubmit(
    MESSAGES,
    ['name', 'phone', 'visitStart', 'visitEnd', 'purpose'],
    { name: nameRef, phone: phoneRef, purpose: purposeRef },
  );

  const start = when === 'today' ? today : (range.start ?? '');
  const end = when === 'today' ? today : (range.end ?? start);
  const dateError = errors.visitStart ?? errors.visitEnd;
  const send = () =>
    submit({
      action: 'requestVisit',
      name,
      phone,
      visitStart: start,
      visitEnd: end,
      partySize: party,
      purpose,
    });

  const choose = (next: Range) => {
    setRange(next);
    // Live regions cover Android and the web.
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(summary(next));
  };

  return (
    <>
      <View style={{ paddingHorizontal: 16, gap: 16 }}>
        <Field
          inputRef={nameRef}
          label="Name"
          value={name}
          onChangeText={setName}
          error={errors.name}
          autoComplete="name"
          maxLength={100}
          onSubmitEditing={send}
        />
        <Field
          inputRef={phoneRef}
          label="Phone"
          value={phone}
          onChangeText={setPhone}
          error={errors.phone}
          autoComplete="tel"
          keyboardType="phone-pad"
          maxLength={20}
          onSubmitEditing={send}
        />
        <View style={{ gap: 6 }}>
          <Text accessibilityRole="header" style={[type.callout, { color: palette.ink }]}>
            When are you visiting?
          </Text>
          <SegmentedControl
            accessibilityLabel="When are you visiting?"
            options={[
              { key: 'today', label: 'Today only' },
              { key: 'other', label: 'Other dates' },
            ]}
            value={when}
            onChange={setWhen}
          />
        </View>
      </View>
      {when === 'other' ? (
        <View style={{ paddingTop: 16, gap: 8 }}>
          <Text
            accessibilityLiveRegion="polite"
            style={[type.body, { color: palette.ink, paddingHorizontal: 16 }]}
          >
            {summary(range)}
          </Text>
          <RangeCalendar today={today} range={range} onChange={choose} />
        </View>
      ) : null}
      <View style={{ paddingHorizontal: 16, paddingTop: 16, gap: 16 }}>
        {dateError ? (
          <Text accessibilityLiveRegion="polite" style={[type.caption, { color: palette.danger }]}>
            {dateError}
          </Text>
        ) : null}
        <Glass>
          {/* Negative margin clips the row's hairline inside the card. */}
          <View style={{ marginBottom: -tokens.hairline }}>
            <StepperRow
              label="Number of people"
              testID="stepper-party"
              valueText={String(party)}
              canDecrement={party > 1}
              canIncrement={party < PARTY_MAX}
              onDecrement={() => setParty((n) => Math.max(1, n - 1))}
              onIncrement={() => setParty((n) => Math.min(PARTY_MAX, n + 1))}
            />
          </View>
        </Glass>
        <Field
          inputRef={purposeRef}
          label="What is your visit for?"
          value={purpose}
          onChangeText={setPurpose}
          error={errors.purpose}
          maxLength={200}
          onSubmitEditing={send}
        />
        <Text style={[type.callout, { color: palette.inkMuted }]}>
          {start === today && end === today
            ? 'You\u2019ll get the door PIN right away.'
            : 'A manager approves longer or later visits.'}
        </Text>
        <Button label="Send" onPress={send} busy={busy} />
      </View>
      {refusal ? <Notice tone="bad" title={refusal} /> : null}
    </>
  );
}

export function VisitScreen() {
  return <FormPage title="Plan a visit">{(profile) => <Form profile={profile} />}</FormPage>;
}
