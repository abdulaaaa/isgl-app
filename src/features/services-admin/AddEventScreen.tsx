// An event ISGL holds itself. Adding it books the space straight away.
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Platform, Text, View } from 'react-native';

import { localDate } from '../../../shared/fobs';
import {
  MAX_DAYS_AHEAD,
  MAX_DETAILS,
  serviceAdminActionSchema,
  SPACES,
  type Space,
} from '../../../shared/services';
import { useAuth } from '../../auth';
import {
  serviceErrorMessage,
  serviceErrorReason,
  useServiceChange,
  type ServiceChange,
} from '../../data/services';
import { addLocalDays } from '../../domain/time';
import { useNow } from '../../hooks/useNow';
import { ChoiceField } from '../../ui/ChoiceField';
import { Button, Notice, TextField } from '../../ui/form';
import { useTheme } from '../../ui/theme';
import { TimeField } from '../../ui/TimeField';
import { Panel } from '../access-admin/DetailActions';
import { Page } from '../access-admin/parts';
import { dateWords } from '../access/items';
import { useOnce } from '../access/parts';
import { DayCalendar } from '../access/RangeCalendar';
import { SwitchRow } from '../settings/controls';
import { gate } from './parts';

const MESSAGES: Record<string, string> = {
  eventName: 'Give it a name.',
  space: 'Choose a space.',
  date: 'Choose a day.',
  start: 'Choose a start time.',
  end: 'Choose an end time at least 15 minutes after the start.',
};

export default function AddEventScreen() {
  const { palette, type } = useTheme();
  const auth = useAuth();
  const today = localDate(useNow(60_000));
  const last = addLocalDays(today, MAX_DAYS_AHEAD);
  const change = useServiceChange();
  const [busy, once] = useOnce();
  const [eventName, setEventName] = useState('');
  const [details, setDetails] = useState('');
  const [space, setSpace] = useState<Space | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [start, setStart] = useState<string | null>(null);
  const [end, setEnd] = useState<string | null>(null);
  const [listPublicly, setListPublicly] = useState(true);
  const [checkedByHand, setChecked] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const instead = gate(auth, change.error);
  if (instead) return instead;

  const mustCheck = checkedByHand || serviceErrorReason(change.error) === 'portal-unreadable';
  const add = () => {
    const event = {
      eventName,
      details,
      space: space ?? undefined,
      date: date ?? undefined,
      start: start ?? undefined,
      end: end ?? undefined,
      listPublicly,
    };
    const checked = serviceAdminActionSchema.safeParse({
      action: 'addEvent',
      event,
      ...(checkedByHand && { checkedByHand }),
    });
    const wrong: Record<string, string> = {};
    for (const issue of checked.error?.issues ?? []) {
      const field = String(issue.path[1]);
      wrong[field] = MESSAGES[field] ?? 'Check this.';
    }
    // The rules compare times only once everything else is right.
    if (start && end && end <= start) wrong.end = MESSAGES.end!;
    setErrors(wrong);
    if (!checked.success) return;
    void once(async () => {
      try {
        const reply = await change.mutateAsync(checked.data as ServiceChange);
        router.replace(`/access/manage-services/${reply.request.id}` as Href);
      } catch {
        // Shown from the mutation's own error.
      }
    });
  };
  const wrong = Object.keys(errors).length;

  return (
    <Page title="Add an event">
      <Panel>
        <Text style={[type.callout, { color: palette.inkMuted }]}>
          This books the space straight away.
        </Text>
        <TextField
          label="Name of the event"
          value={eventName}
          onChangeText={setEventName}
          error={errors.eventName}
          maxLength={160}
        />
        <ChoiceField
          wrap
          label="Which space?"
          options={SPACES}
          value={space}
          onChange={setSpace}
          error={space ? null : errors.space}
        />
        <View style={{ gap: 2 }}>
          <Text accessibilityRole="header" style={[type.callout, { color: palette.ink }]}>
            Which day?
          </Text>
          <Text accessibilityLiveRegion="polite" style={[type.body, { color: palette.ink }]}>
            {date ? dateWords(date, true) : 'Tap a day.'}
          </Text>
          {errors.date && !date ? (
            <Text
              accessibilityLiveRegion="polite"
              style={[type.caption, { color: palette.danger }]}
            >
              {errors.date}
            </Text>
          ) : null}
        </View>
      </Panel>
      <View style={{ paddingTop: 16 }}>
        <DayCalendar
          single
          today={today}
          last={last}
          range={{ start: date, end: null }}
          canPick={(d) => d >= today && d <= last}
          onPick={setDate}
        />
      </View>
      <Panel>
        <TimeField
          label="Starts"
          value={start}
          onChange={(next) => {
            setStart(next);
            if (end && end <= next) setEnd(null);
          }}
          error={start ? null : errors.start}
        />
        <TimeField
          label="Ends"
          value={end}
          onChange={setEnd}
          min={start ?? undefined}
          error={errors.end}
        />
        <TextField
          label="Notes for managers (optional)"
          hint="Not shown to the public"
          value={details}
          onChangeText={setDetails}
          maxLength={MAX_DETAILS}
          multiline
        />
        <SwitchRow
          indent={0}
          label="Tell everyone about it"
          detail="Its name, day, time and place show in the Calendar and on the screen in the building"
          value={listPublicly}
          onValueChange={setListPublicly}
        />
        {mustCheck ? (
          <SwitchRow
            indent={0}
            label="I checked the older portal and the space is free"
            value={checkedByHand}
            onValueChange={setChecked}
          />
        ) : null}
        {wrong > 0 ? (
          <Text
            accessibilityLiveRegion={Platform.OS === 'ios' ? undefined : 'polite'}
            style={[type.callout, { color: palette.danger }]}
          >
            Check the answers marked above.
          </Text>
        ) : null}
        <Button label="Add event" onPress={add} busy={busy} />
      </Panel>
      {change.error && !busy ? (
        <Notice tone="bad" title={serviceErrorMessage(change.error)} />
      ) : null}
    </Page>
  );
}
