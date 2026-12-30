// What the person has sent, and what came of it.
import { useState } from 'react';
import { Text, View } from 'react-native';

import type { MyServiceRequest } from '../../../shared/serviceReplies';
import {
  canMove,
  hasStarted,
  isOpen,
  isUnderway,
  labelOf,
  SPACES,
  type ServiceStatus,
} from '../../../shared/services';
import { serviceErrorMessage, useCancelSpace, useMyServices } from '../../data/services';
import { Button, Notice, StatusPill, type Tone } from '../../ui/form';
import { Glass } from '../../ui/Glass';
import { tokens, useTheme } from '../../ui/theme';
import { timeLabel } from '../../ui/time';
import { dateWords } from './items';
import { ConfirmButton, useOnce } from './parts';
import { Press } from '../../ui/motion/Press';
import { Chevron } from '../../ui/Chevron';
import { Expand } from '../../ui/motion/Expand';

const PILLS: Record<ServiceStatus, [string, Tone]> = {
  new: ['Sent', 'waiting'],
  inProgress: ['In progress', 'waiting'],
  fixed: ['Fixed', 'good'],
  closed: ['Closed', 'neutral'],
  pending: ['Waiting', 'waiting'],
  approved: ['Approved', 'good'],
  declined: ['Not approved', 'bad'],
  cancelled: ['Cancelled', 'neutral'],
};

const TITLES = {
  maintenance: 'Maintenance report',
  volunteer: 'Offer to volunteer',
  friday: 'Friday feedback',
  general: 'General feedback',
  nikah: 'Nikah request',
  janazah: 'Janazah request',
  housing: 'Housing request',
  reimbursement: 'Reimbursement request',
  media: 'Announcement request',
  emailList: 'Email list request',
};
const title = (r: MyServiceRequest) =>
  r.kind === 'space' ? labelOf(SPACES, r.space)! : TITLES[r.kind];

function lines(r: MyServiceRequest): string[] {
  if ('answers' in r) {
    const { title, amount, date, until } = r.answers;
    const when = date && until ? `${dateWords(date)} to ${dateWords(until, true)}` : date;
    return [title, amount && `$${amount}`, when && (until ? when : dateWords(when, true))].filter(
      (line): line is string => Boolean(line),
    );
  }
  if (r.kind !== 'space') return [r.kind === 'maintenance' ? r.location : r.details];
  return [
    dateWords(r.date, true),
    `${timeLabel(r.start)} to ${timeLabel(r.end)}`,
    ...(r.status === 'pending' ? ['Not reserved until a manager approves it.'] : []),
  ];
}

/** Still to come, or still being dealt with. */
const current = (r: MyServiceRequest, now: Date) =>
  isOpen(r.status) ||
  isUnderway(r) ||
  (r.kind === 'space' && r.status === 'approved' && !hasStarted(r, now));

function Request({ request: r }: { request: MyServiceRequest }) {
  const { palette, type } = useTheme();
  const cancel = useCancelSpace();
  const [busy, once] = useOnce();
  const [error, setError] = useState<string | null>(null);
  const [pill, tone] = PILLS[r.status];
  const booked = r.status === 'approved';
  const cancellable =
    r.kind === 'space' &&
    canMove('space', r.status, 'cancelled') &&
    !(booked && hasStarted(r, new Date()));
  const send = () =>
    void once(async () => {
      setError(null);
      try {
        await cancel.mutateAsync(r.id);
      } catch (e) {
        setError(serviceErrorMessage(e));
      }
    });
  return (
    <View
      testID="my-service"
      style={{
        paddingVertical: 16,
        gap: 8,
        borderTopWidth: tokens.hairline,
        borderTopColor: palette.glassBorder,
      }}
    >
      <View accessibilityLiveRegion="polite" style={{ gap: 6 }}>
        <StatusPill label={pill} tone={tone} />
        <Text style={[type.headline, { color: palette.ink }]}>{title(r)}</Text>
        {lines(r).map((line) => (
          <Text key={line} numberOfLines={2} style={[type.callout, { color: palette.inkMuted }]}>
            {line}
          </Text>
        ))}
        {r.message ? (
          <Text style={[type.body, { color: palette.ink }]}>{`From ISGL: ${r.message}`}</Text>
        ) : null}
      </View>
      {cancellable ? (
        <ConfirmButton
          label={booked ? 'Cancel booking' : 'Cancel request'}
          question={booked ? 'Cancel this booking?' : 'Cancel this request?'}
          detail={booked ? 'Someone else may take the space.' : undefined}
          busy={busy}
          onConfirm={send}
        />
      ) : null}
      {error ? (
        <Text accessibilityRole="alert" style={[type.callout, { color: palette.danger }]}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const SHOWN_AT_FIRST = 5;

/** `quiet` when the page already says that loading failed. */
export function MyServices({ quiet }: { quiet: boolean }) {
  const { palette, type } = useTheme();
  const mine = useMyServices();
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  if (!mine.data) {
    return mine.isError && !quiet ? (
      <Notice
        tone="bad"
        title={'We couldn\u2019t load what you\u2019ve sent'}
        body="Check your connection and try again."
        action={{
          label: 'Try again',
          onPress: () => void mine.refetch(),
          busy: mine.isFetching,
        }}
      />
    ) : null;
  }
  const { requests } = mine.data;
  if (requests.length === 0) return null;
  const now = new Date();
  const active = requests.filter((r) => current(r, now));
  const finished = requests.filter((r) => !current(r, now));
  const shown = all ? finished : finished.slice(0, SHOWN_AT_FIRST);
  return (
    <View style={{ marginTop: 16 }}>
      <Text
        accessibilityRole="header"
        style={[type.overline, { color: palette.inkMuted, paddingHorizontal: 32, marginBottom: 8 }]}
      >
        {'What you\u2019ve sent'}
      </Text>
      <Glass style={{ marginHorizontal: 16, paddingHorizontal: 20 }}>
        <View style={{ marginTop: -tokens.hairline }}>
          {active.map((r) => (
            <Request key={r.id} request={r} />
          ))}
          {finished.length > 0 ? (
            <Press
              accessibilityRole="button"
              accessibilityLabel="Finished requests"
              accessibilityState={{ expanded: open }}
              aria-expanded={open}
              onPress={() => setOpen(!open)}
              style={{
                minHeight: 52,
                flexDirection: 'row',
                alignItems: 'center',
                borderTopWidth: tokens.hairline,
                borderTopColor: palette.glassBorder,
              }}
            >
              <Text style={[type.body, { flex: 1, color: palette.ink }]}>
                {`Finished (${finished.length})`}
              </Text>
              <Chevron open={open} />
            </Press>
          ) : null}
          <Expand open={open}>
            {shown.map((r) => (
              <Request key={r.id} request={r} />
            ))}
            {shown.length < finished.length ? (
              <Button
                kind="secondary"
                label="Show all"
                onPress={() => setAll(true)}
                style={{ marginBottom: 16 }}
              />
            ) : null}
          </Expand>
        </View>
      </Glass>
    </View>
  );
}
