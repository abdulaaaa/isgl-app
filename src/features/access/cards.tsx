import { formatInTimeZone } from 'date-fns-tz';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import type { MemberRequest } from '../../../shared/fobReplies';
import { FOB_TIME_ZONE, localDate, type MemberAction } from '../../../shared/fobs';
import { fobErrorMessage, useMemberAction } from '../../data/fobs';
import { Button, Notice, StatusPill, type Tone } from '../../ui/form';
import { Glass } from '../../ui/Glass';
import { tokens, useTheme } from '../../ui/theme';
import { dateWords, rangeWords } from './items';
import { ConfirmButton, useOnce } from './parts';
import { VisitPin } from './VisitPin';
import { Press } from '../../ui/motion/Press';
import { Chevron } from '../../ui/Chevron';
import { Expand } from '../../ui/motion/Expand';

const PILLS: Record<MemberRequest['status'], [string, Tone]> = {
  pending: ['Waiting', 'waiting'],
  ready: ['Ready', 'good'],
  approved: ['Approved', 'good'],
  active: ['Active', 'good'],
  expired: ['Expired', 'neutral'],
  rejected: ['Not approved', 'bad'],
  lost: ['Lost', 'bad'],
  cancelled: ['Cancelled', 'neutral'],
  returned: ['Returned', 'neutral'],
  revoked: ['Ended', 'neutral'],
};

type Words = { heading: string; lines: string[] };

/** A manager's own words, when there are any. */
const fromOffice = (r: MemberRequest) => (r.message ? [r.message] : []);

function fobWords(r: MemberRequest): Words {
  switch (r.status) {
    case 'pending':
      return {
        heading: 'Key fob request',
        lines: ['A key fob manager will review it. You\u2019ll see the answer here.'],
      };
    case 'ready':
      return {
        heading: 'Your key fob is ready',
        lines: ['Collect it from the key fob locker outside the office.', ...fromOffice(r)],
      };
    case 'active':
      return {
        heading: 'Your key fob',
        lines: [
          r.numberMissing || !r.fob
            ? 'The office is confirming your fob number.'
            : `Fob number ${r.fob.number}`,
          ...(r.fob?.expiresAt ? [`Ends ${dateWords(r.fob.expiresAt, true)}`] : []),
        ],
      };
    case 'rejected':
      return {
        heading: 'Your request wasn\u2019t approved',
        lines: [r.message ?? 'Contact the office if you have questions.'],
      };
    case 'lost':
      return { heading: 'Reported lost', lines: ['Ask for a new one when you need it.'] };
    default:
      return {
        heading: 'Your key fob has expired',
        lines: ['Ask for a new one if you still need access.'],
      };
  }
}

function visitWords(r: MemberRequest, pinToday: boolean, today: string): Words {
  const start = r.visitStart ?? today;
  const end = r.visitEnd ?? start;
  const dates = rangeWords(start, end);
  switch (r.status) {
    case 'pending':
      return {
        heading: 'Visit request',
        lines: [
          dates,
          start === today && end === today
            ? 'A manager needs to approve today\u2019s visit. You\u2019ll see the answer here.'
            : 'A manager will review your visit. You\u2019ll see the answer here.',
        ],
      };
    case 'approved':
      return {
        heading: 'Your visit',
        lines: [
          dates,
          ...fromOffice(r),
          ...(pinToday
            ? []
            : [
                start > today
                  ? `Come back here on ${dateWords(start)} for the door PIN.`
                  : 'Contact the office if you need the door PIN.',
              ]),
        ],
      };
    case 'rejected':
      return {
        heading: 'Your visit wasn\u2019t approved',
        lines: [dates, r.message ?? 'Contact the office if you have questions.'],
      };
    default:
      return { heading: 'Your visit has ended', lines: [dates] };
  }
}

export function RequestCard({
  request: r,
  pinToday,
  onRefused,
}: {
  request: MemberRequest;
  pinToday: boolean;
  /** Reads the requests again: someone else may have changed them. */
  onRefused: () => void;
}) {
  const { palette, type } = useTheme();
  const action = useMemberAction();
  const [busy, once] = useOnce();
  const [error, setError] = useState<string | null>(null);
  const permanent = r.kind === 'permanent';
  const words = permanent ? fobWords(r) : visitWords(r, pinToday, localDate(new Date()));
  const [pill, tone] = PILLS[r.status];

  const send = (name: 'cancelRequest' | 'confirmPickup' | 'reportLost') =>
    void once(async () => {
      setError(null);
      try {
        await action.mutateAsync({ action: name, requestId: r.id } as Extract<
          MemberAction,
          { requestId: string; action: 'cancelRequest' }
        >);
      } catch (e) {
        setError(fobErrorMessage(e));
        onRefused();
      }
    });

  const cancellable =
    r.status === 'pending' || (permanent ? r.status === 'ready' : r.status === 'approved');

  return (
    <>
      <Glass strong style={{ marginHorizontal: 16, marginTop: 16, padding: 20, gap: 12 }}>
        <View accessibilityLiveRegion="polite" style={{ gap: 8 }}>
          <StatusPill label={pill} tone={tone} />
          <Text accessibilityRole="header" style={[type.headline, { color: palette.ink }]}>
            {words.heading}
          </Text>
          {words.lines.map((line) => (
            <Text key={line} style={[type.body, { color: palette.inkMuted }]}>
              {line}
            </Text>
          ))}
        </View>
        {!permanent && pinToday ? <VisitPin requestId={r.id} /> : null}
        {r.status === 'ready' ? (
          <Button
            label={'I\u2019ve picked it up'}
            onPress={() => send('confirmPickup')}
            busy={busy}
          />
        ) : null}
        {permanent && r.status === 'rejected' ? (
          <Button
            label="Ask again"
            onPress={() =>
              router.push(
                (r.reason === 'lost' ? '/access/request?reason=lost' : '/access/request') as Href,
              )
            }
          />
        ) : null}
        {permanent && r.status === 'active' ? (
          <ConfirmButton
            label="Report it lost"
            kind="secondary"
            question="Report this fob as lost?"
            detail={
              'The fob keeps opening the door until a manager removes it from the door system, ' +
              'so report it as soon as you can.'
            }
            busy={busy}
            onConfirm={() => send('reportLost')}
          />
        ) : null}
        {cancellable ? (
          <ConfirmButton
            label="Cancel request"
            question="Cancel this request?"
            busy={busy}
            onConfirm={() => send('cancelRequest')}
          />
        ) : null}
      </Glass>
      {error ? <Notice tone="bad" title={error} /> : null}
    </>
  );
}

const SHOWN_AT_FIRST = 5;

/** Finished requests, closed until asked for. */
export function Earlier({ requests }: { requests: MemberRequest[] }) {
  const { palette, type } = useTheme();
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  const rows = all ? requests : requests.slice(0, SHOWN_AT_FIRST);
  return (
    <Glass style={{ marginHorizontal: 16, marginTop: 16, paddingHorizontal: 20 }}>
      <Press
        accessibilityRole="button"
        accessibilityLabel="Earlier"
        accessibilityState={{ expanded: open }}
        aria-expanded={open}
        onPress={() => setOpen(!open)}
        style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center' }}
      >
        <Text style={[type.body, { flex: 1, color: palette.ink }]}>Earlier</Text>
        <Chevron open={open} />
      </Press>
      <Expand open={open}>
        <View style={{ paddingBottom: 12 }}>
          {rows.map((r) => (
            <View
              key={r.id}
              testID="earlier-row"
              accessible
              style={{
                paddingVertical: 8,
                borderTopWidth: tokens.hairline,
                borderTopColor: palette.glassBorder,
              }}
            >
              <Text style={[type.body, { color: palette.ink }]}>
                {`${r.kind === 'visit' ? 'Visit' : 'Key fob'}: ${PILLS[r.status][0].toLowerCase()}`}
              </Text>
              <Text style={[type.callout, { color: palette.inkMuted }]}>
                {dateWords(formatInTimeZone(r.updatedAt, FOB_TIME_ZONE, 'yyyy-MM-dd'), true)}
              </Text>
              {r.message ? (
                <Text style={[type.callout, { color: palette.inkMuted }]}>{r.message}</Text>
              ) : null}
            </View>
          ))}
          {rows.length < requests.length ? (
            <Button kind="secondary" label="Show all" onPress={() => setAll(true)} />
          ) : null}
        </View>
      </Expand>
    </Glass>
  );
}
