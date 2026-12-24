import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions } from 'react-native';

import { useDaySchedule } from '../../data/useDaySchedule';
import { buildTimeline } from '../../domain/countdown';
import { hijriFor } from '../../domain/hijri';
import { addLocalDays } from '../../domain/time';
import { useExtraTimes, useStableDay } from '../../hooks/useExtraTimes';
import { useSkyState } from '../../hooks/useSkyState';
import { useSettings } from '../../state/settings';
import { Icon } from '../../ui/Icon';
import { useTheme } from '../../ui/theme';
import { DateSwitcher } from './components/DateSwitcher';
import { JumuahSection } from './components/JumuahSection';
import { PrayerList } from './components/PrayerList';
import { SkyHeader } from './components/SkyHeader';
import { useLiveTimeline, useToday } from './hooks';
import {
  buildNightRows,
  buildTodayRows,
  formatDateHeading,
  staleness,
  upcomingJumuah,
  upcomingJumuahDate,
} from './viewModel';

export default function TodayScreen() {
  const { palette, type, tokens } = useTheme();
  const { width, height } = useWindowDimensions();
  const { today, now } = useToday();
  const [offset, setOffset] = useState(0);
  const shownDate = addLocalDays(today, offset);
  const isToday = offset === 0;
  const hijriOffset = useSettings((s) => s.hijriOffsetDays);

  const sky = useSkyState();
  const timeline = useLiveTimeline(today);

  const shown = useDaySchedule(shownDate);
  const todaySched = useDaySchedule(today);
  const shownDay = useStableDay(shown.status === 'ready' ? shown.day : null);
  const extras = useExtraTimes(shownDay, shown.status === 'ready' ? shown.nextDay : null);

  const jumuahDate = upcomingJumuahDate(
    today,
    now,
    todaySched.status === 'ready' ? todaySched.day : null,
  );
  const jumuahSched = useDaySchedule(jumuahDate);
  const jumuah = upcomingJumuah(jumuahSched, jumuahDate);
  const fridayCard = jumuahDate === shownDate && jumuahDate === today;

  const rows = useMemo(
    () => (shownDay ? buildTodayRows(shownDay, { duha: extras?.duha ?? null }, now, isToday) : []),
    [shownDay, extras, now, isToday],
  );
  const night = useMemo(
    () =>
      buildNightRows({ midnight: extras?.midnight ?? null, lastThird: extras?.lastThird ?? null }),
    [extras],
  );
  const arcEvents = useMemo(
    () =>
      shownDay
        ? buildTimeline([shownDay])
            .filter((e) => e.kind === 'athan' || e.kind === 'sunrise')
            .map((e) => ({ id: e.id, at: e.at, label: e.label, kind: e.kind }))
        : [],
    [shownDay],
  );
  const arcNow = isToday ? now : (arcEvents[0]?.at ?? now);

  const hijri = shownDay ? hijriFor(shownDate, shownDay.hijri, hijriOffset) : null;
  const banner =
    shown.status === 'ready'
      ? staleness(
          {
            lastSyncedAt: shown.lastSyncedAt,
            isFromCache: shown.isFromCache,
            isOffline: shown.isOffline,
          },
          now,
        )
      : null;

  const message =
    shown.status === 'loading'
      ? 'Loading prayer times\u2026'
      : shown.status === 'unpublished'
        ? `Prayer times for ${formatDateHeading(shownDate)} have not been published yet.`
        : shown.status === 'error'
          ? 'Prayer times could not be loaded. Check your connection and try again later.'
          : null;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.background }}
      contentContainerStyle={{ paddingBottom: tokens.spacing[8] }}
      contentInsetAdjustmentBehavior="never"
    >
      <SkyHeader
        sky={sky}
        timeline={timeline}
        arcEvents={arcEvents}
        arcNow={arcNow}
        width={width}
        height={Math.round(height * 0.4)}
      />
      <DateSwitcher
        date={shownDate}
        hijri={hijri}
        isToday={isToday}
        onPrev={() => setOffset((o) => o - 1)}
        onNext={() => setOffset((o) => o + 1)}
        onToday={() => setOffset(0)}
      />
      {banner ? (
        <Text
          accessibilityRole="alert"
          style={[
            type.caption,
            { color: palette.inkMuted, textAlign: 'center', paddingBottom: tokens.spacing[2] },
          ]}
        >
          {banner}
        </Text>
      ) : null}
      {message ? (
        <Text
          style={[
            type.body,
            { color: palette.inkMuted, padding: tokens.spacing[6], textAlign: 'center' },
          ]}
        >
          {message}
        </Text>
      ) : null}
      {fridayCard ? <JumuahSection info={jumuah} prominent /> : null}
      {shownDay ? <PrayerList rows={rows} night={night} hideCongregations={fridayCard} /> : null}
      {!fridayCard ? <JumuahSection info={jumuah} prominent={false} /> : null}
      <Pressable
        accessibilityRole="link"
        accessibilityLabel="Monthly timetable"
        onPress={() => router.navigate('/month')}
        style={{
          minHeight: tokens.minTouchTarget,
          marginTop: tokens.spacing[2],
          marginHorizontal: tokens.spacing[6],
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderTopWidth: tokens.hairline,
          borderTopColor: palette.hairline,
        }}
      >
        <Text style={[type.callout, { color: palette.ink }]}>Monthly timetable</Text>
        <Icon name="chevron" size={16} color={palette.inkMuted} />
      </Pressable>
    </ScrollView>
  );
}
