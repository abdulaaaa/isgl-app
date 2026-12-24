import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';

import { useDaySchedule } from '../../data/useDaySchedule';
import { buildTimeline } from '../../domain/countdown';
import { hijriFor } from '../../domain/hijri';
import { addLocalDays } from '../../domain/time';
import { useExtraTimes, useStableDay } from '../../hooks/useExtraTimes';
import { useSkyState } from '../../hooks/useSkyState';
import { useWeather } from '../../hooks/useWeather';
import { useSettings } from '../../state/settings';
import { Glass } from '../../ui/Glass';
import { Icon } from '../../ui/Icon';
import { SkyBackdrop } from '../../ui/sky/SkyBackdrop';
import { MAX_CONTENT_WIDTH, useTabBarClearance } from '../../ui/tabs';
import { useTheme } from '../../ui/theme';
import { DateSwitcher } from './components/DateSwitcher';
import { Hero } from './components/Hero';
import { JumuahSection } from './components/JumuahSection';
import { PrayerList } from './components/PrayerList';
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
  const weather = useWeather();
  const clearance = useTabBarClearance();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });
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
  const dialMarkers = useMemo(
    () =>
      shownDay
        ? buildTimeline([shownDay])
            .filter((e) => e.kind === 'athan' || e.kind === 'sunrise')
            .map((e) => ({
              id: e.id,
              at: e.at,
              label: e.label.replace(/ Athan$/, ''),
              kind: e.kind as 'athan' | 'sunrise',
            }))
        : [],
    [shownDay],
  );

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
    <View style={{ flex: 1, backgroundColor: palette.background }}>
      {/* The living sky sits behind everything and drifts a little as the page scrolls. */}
      <SkyBackdrop
        sky={sky}
        weather={weather}
        palette={palette}
        width={width}
        height={height + 140}
        scrollY={scrollY}
      />
      <Animated.ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: clearance + tokens.spacing[4] }}
        contentInsetAdjustmentBehavior="never"
        scrollEventThrottle={16}
        onScroll={onScroll}
      >
        <View style={{ width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center' }}>
          <Hero
            sky={sky}
            weather={weather}
            timeline={timeline}
            dialDate={shownDate}
            dialMarkers={dialMarkers}
            dialNow={now}
            width={Math.min(width, MAX_CONTENT_WIDTH)}
          />
          <View style={{ height: tokens.spacing[8] }} />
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
            <Glass style={{ marginHorizontal: tokens.spacing[4], padding: tokens.spacing[6] }}>
              <Text style={[type.body, { color: palette.inkMuted, textAlign: 'center' }]}>
                {message}
              </Text>
            </Glass>
          ) : null}
          {fridayCard ? <JumuahSection info={jumuah} prominent /> : null}
          {shownDay ? (
            <PrayerList rows={rows} night={night} hideCongregations={fridayCard} />
          ) : null}
          {!fridayCard ? <JumuahSection info={jumuah} prominent={false} /> : null}
          <Pressable
            accessibilityRole="link"
            accessibilityLabel="Monthly timetable"
            onPress={() => router.navigate('/month')}
            style={{ marginHorizontal: tokens.spacing[4], marginTop: tokens.spacing[3] }}
          >
            <Glass
              style={{
                minHeight: tokens.minTouchTarget + 12,
                paddingHorizontal: tokens.spacing[5],
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <Text style={[type.callout, { color: palette.ink }]}>Monthly timetable</Text>
              <Icon name="chevron" size={16} color={palette.inkMuted} />
            </Glass>
          </Pressable>
        </View>
      </Animated.ScrollView>
    </View>
  );
}
