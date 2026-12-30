// Where leads see which Iqamah times stop working soon, and what would work instead.
import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { useAuth } from '../../auth';
import { fobErrorMessage, useMemberHome } from '../../data/fobs';
import type { IqamahIssue } from '../../domain/iqamahCheck';
import { Notice, StatusPill } from '../../ui/form';
import { Glass } from '../../ui/Glass';
import { fontFamily, useTheme } from '../../ui/theme';
import { timeLabel } from '../../ui/time';
import { Loading, Page } from '../access-admin/parts';
import { formatShortDate } from '../today/viewModel';
import { useIqamahIssues } from './useIqamahIssues';

const TITLE = 'Iqamah times';
const NAMES = { fajr: 'Fajr', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' };
const PILLS = { early: 'Before the Athan', tight: 'Too soon', late: 'Close to sunrise' };

/** What is wrong, in a sentence or two. */
export function explain(i: IqamahIssue): string {
  const at = timeLabel(i.iqamah);
  const against = timeLabel(i.against);
  const days =
    i.from === i.to
      ? `On ${formatShortDate(i.from)}`
      : `From ${formatShortDate(i.from)} to ${formatShortDate(i.to)}`;
  if (i.problem === 'late') {
    return `${days}, ${at} is less than 30 minutes before sunrise, which gets as early as ${against}.`;
  }
  if (i.problem === 'tight') {
    return `${days}, ${at} is only a few minutes after the Athan, which gets as late as ${against}.`;
  }
  const lead = i.tightFrom ? ` The gap is already short from ${formatShortDate(i.tightFrom)}.` : '';
  return `${days}, ${at} is not after the Athan, which gets as late as ${against}.${lead}`;
}

function Suggestion({ time, why }: { time: string; why: string }) {
  const { palette, type } = useTheme();
  return (
    <View style={{ gap: 2 }}>
      <Text style={[type.headline, { color: palette.ink }]}>{timeLabel(time)}</Text>
      <Text style={[type.callout, { color: palette.inkMuted }]}>{why}</Text>
    </View>
  );
}

export function IssueCard({ issue }: { issue: IqamahIssue }) {
  const { palette, type } = useTheme();
  const { suggestion, afterClass, prayer, problem } = issue;
  const fromClass = afterClass
    ? `Suits students: classes end at ${timeLabel(afterClass.classEnds)}, so they have 10 minutes to get here.`
    : null;
  const same = afterClass?.time === suggestion;
  return (
    <Glass strong style={{ marginHorizontal: 16, marginTop: 16, padding: 20, gap: 12 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <Text accessibilityRole="header" style={[type.headline, { color: palette.ink, flex: 1 }]}>
          {`${NAMES[prayer]} at ${timeLabel(issue.iqamah)}`}
        </Text>
        <StatusPill label={PILLS[problem]} tone={problem === 'early' ? 'bad' : 'waiting'} />
      </View>
      <Text style={[type.body, { color: palette.ink }]}>{explain(issue)}</Text>
      <Text style={[type.callout, { color: palette.ink, fontFamily: fontFamily.semibold }]}>
        {suggestion ? 'Times that would work' : 'No single time works on all of these days'}
      </Text>
      {suggestion ? (
        <Suggestion
          time={suggestion}
          why={same && fromClass ? fromClass : 'The nearest round time that works.'}
        />
      ) : null}
      {afterClass && fromClass && !same ? (
        <Suggestion time={afterClass.time} why={fromClass} />
      ) : null}
    </Glass>
  );
}

/** The checks themselves, for someone who may see them. */
export function IqamahChecks() {
  const { palette, type } = useTheme();
  const { issues, until, failed } = useIqamahIssues();
  if (failed) {
    return (
      <Notice
        tone="bad"
        title={'The prayer times couldn\u2019t be loaded'}
        body="Check your connection and try again."
      />
    );
  }
  if (!issues || !until) return <Loading label="Checking the times" />;
  return (
    <>
      {issues.length === 0 ? (
        <Notice
          title="Nothing to change"
          body={`Every published Iqamah works until ${formatShortDate(until)}.`}
        />
      ) : (
        issues.map((i) => <IssueCard key={`${i.prayer}:${i.from}`} issue={i} />)
      )}
      <Text style={[type.callout, { color: palette.inkMuted, padding: 24 }]}>
        {`These are suggestions. ISGL decides the times and changes them in Masjidal. The app reads Masjidal every night, and a change to a later month shows once that month begins. Checked until ${formatShortDate(until)}.`}
      </Text>
    </>
  );
}

export default function IqamahTimesScreen() {
  const auth = useAuth();
  const home = useMemberHome();
  const toServices = { label: 'Go to Services', onPress: () => router.push('/access') };
  const refused =
    auth.status === 'signedOut'
      ? 'Sign in to check the Iqamah times'
      : home.data && !home.data.isLead
        ? 'Only leads can open this page.'
        : null;
  return (
    <Page title={TITLE}>
      {refused ? (
        <Notice title={refused} action={toServices} />
      ) : home.data ? (
        <IqamahChecks />
      ) : home.isError ? (
        <Notice
          tone="bad"
          title={'This couldn\u2019t be loaded'}
          body={fobErrorMessage(home.error)}
          action={{ label: 'Try again', onPress: () => void home.refetch(), busy: home.isFetching }}
        />
      ) : (
        <Loading label="Checking your sign-in" />
      )}
    </Page>
  );
}
