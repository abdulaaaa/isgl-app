import { Linking, Pressable, ScrollView, Text, View } from 'react-native';

import { MASJID } from '../../config/masjid';
import { formatRemaining } from '../../domain/countdown';
import { formatHijri, hijriFor } from '../../domain/hijri';
import { addLocalDays } from '../../domain/time';
import { useDaySchedule } from '../../data/useDaySchedule';
import { useNow } from '../../hooks/useNow';
import { useSettings } from '../../state/settings';
import { BackBar } from '../../ui/BackBar';
import { Glass } from '../../ui/Glass';
import { Icon } from '../../ui/Icon';
import { ScreenBackground } from '../../ui/ScreenBackground';
import { useTabBarClearance } from '../../ui/tabs';
import { timeText, useTheme } from '../../ui/theme';
import { useToday } from '../today/hooks';
import {
  formatDateHeading,
  upcomingJumuah,
  upcomingJumuahDate,
  type JumuahInfo,
} from '../today/viewModel';

const MESSAGES = {
  loading: 'Loading\u2026',
  unpublished: 'ISGL hasn\u2019t published times for this Friday yet',
  error: 'Times could not be loaded. Check your connection and try again later.',
  none: 'ISGL lists no Jumu\u2019ah congregation for this Friday',
} as const;

function Countdown({ target }: { target: Date }) {
  const { palette, type, tokens } = useTheme();
  const now = useNow(1000);
  const ms = target.getTime() - now.getTime();
  if (ms <= 0) return null;
  const r = formatRemaining(ms);
  return (
    <Glass
      strong
      radius={tokens.radii.pill}
      style={{
        alignSelf: 'flex-start',
        marginHorizontal: tokens.spacing[4],
        marginTop: tokens.spacing[4],
        paddingVertical: tokens.spacing[2],
        paddingHorizontal: tokens.spacing[4],
      }}
    >
      <Text
        accessibilityLabel={`Next congregation in ${r.a11y}`}
        style={[type.callout, timeText, { color: palette.accent }]}
      >
        {`Next congregation in ${r.text}`}
      </Text>
    </Glass>
  );
}

function Congregations({ info, large }: { info: JumuahInfo; large: boolean }) {
  const { palette, type, tokens } = useTheme();
  return (
    <Glass
      strong={large}
      style={{ marginHorizontal: tokens.spacing[4], marginTop: tokens.spacing[3] }}
    >
      {info.status !== 'ready' ? (
        <Text style={[type.body, { color: palette.inkMuted, padding: tokens.spacing[5] }]}>
          {MESSAGES[info.status]}
        </Text>
      ) : (
        info.congregations.map((c, i) => (
          <View
            key={c.label}
            accessible
            accessibilityLabel={`${c.label} at ${c.time}, khateeb ${c.khateeb}`}
            style={{
              paddingVertical: tokens.spacing[4],
              paddingHorizontal: tokens.spacing[5],
              borderTopWidth: i === 0 ? 0 : tokens.hairline,
              borderTopColor: palette.glassBorder,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
              <Text style={[large ? type.title : type.body, { flex: 1, color: palette.ink }]}>
                {c.label}
              </Text>
              <Text
                style={[large ? type.numeralSmall : type.body, timeText, { color: palette.ink }]}
              >
                {c.time}
              </Text>
            </View>
            <Text
              style={[type.callout, { color: palette.inkMuted }]}
            >{`Khateeb: ${c.khateeb}`}</Text>
          </View>
        ))
      )}
    </Glass>
  );
}

export default function JumuahScreen() {
  const { palette, type, tokens } = useTheme();
  const clearance = useTabBarClearance();
  const { today, now } = useToday();
  const hijriOffset = useSettings((s) => s.hijriOffsetDays);
  const todaySched = useDaySchedule(today);
  const friday = upcomingJumuahDate(
    today,
    now,
    todaySched.status === 'ready' ? todaySched.day : null,
  );
  const sched = useDaySchedule(friday);
  const info = upcomingJumuah(sched, friday);
  const following = addLocalDays(friday, 7);
  const nextSched = useDaySchedule(following);
  const nextInfo = upcomingJumuah(nextSched, following);

  const hijri = sched.status === 'ready' ? hijriFor(friday, sched.day.hijri, hijriOffset) : null;
  const nextAt =
    friday === today && sched.status === 'ready'
      ? (sched.day.jumuah
          .map((j) => j.at)
          .filter((d) => d.getTime() > now.getTime())
          .sort((a, b) => a.getTime() - b.getTime())[0] ?? null)
      : null;

  return (
    <ScreenBackground sky>
      <ScrollView contentContainerStyle={{ paddingBottom: clearance }}>
        <BackBar title={'Jumu\u2019ah'} />
        <Glass
          style={{
            marginHorizontal: tokens.spacing[4],
            marginTop: tokens.spacing[4],
            paddingHorizontal: tokens.spacing[5],
            paddingTop: tokens.spacing[4],
            gap: 2,
          }}
        >
          <Text accessibilityRole="header" style={[type.title, { color: palette.ink }]}>
            {formatDateHeading(friday)}
          </Text>
          {hijri ? (
            <Text style={[type.callout, { color: palette.accent }]}>
              {formatHijri(hijri)}
              {hijri.source === 'calculated' ? (
                <Text style={[type.caption, { color: palette.inkMuted }]}> · calculated</Text>
              ) : null}
            </Text>
          ) : null}
          <Text style={[type.callout, { color: palette.inkMuted }]}>{MASJID.address}</Text>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel="Directions to ISGL"
            onPress={() => void Linking.openURL(MASJID.mapsUrl).catch(() => undefined)}
            style={{
              minHeight: tokens.minTouchTarget,
              flexDirection: 'row',
              alignItems: 'center',
              gap: tokens.spacing[2],
            }}
          >
            <Icon name="directions" size={18} color={palette.accent} />
            <Text style={[type.callout, { flex: 1, color: palette.ink }]}>Directions</Text>
            <Icon name="external" size={16} color={palette.inkMuted} />
          </Pressable>
        </Glass>
        {nextAt ? <Countdown target={nextAt} /> : null}
        <Congregations info={info} large />
        {nextInfo.status === 'ready' ? (
          <View style={{ paddingTop: tokens.spacing[6] }}>
            <Text
              accessibilityRole="header"
              style={[
                type.overline,
                { color: palette.inkMuted, paddingHorizontal: tokens.spacing[6] },
              ]}
            >
              {`Following Friday \u00b7 ${nextInfo.dateLabel}`}
            </Text>
            <Congregations info={nextInfo} large={false} />
          </View>
        ) : null}
      </ScrollView>
    </ScreenBackground>
  );
}
