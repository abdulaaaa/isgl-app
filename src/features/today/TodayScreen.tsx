import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import { useDaySchedule } from '../../data/useDaySchedule';
import { getCountdownState } from '../../domain/countdown';
import { crowdAt } from '../../domain/crowd';
import { hijriFor } from '../../domain/hijri';
import { moonSummary } from '../../domain/moonPhase';
import { addLocalDays } from '../../domain/time';
import { useExtraTimes, useStableDay } from '../../hooks/useExtraTimes';
import { useSkyState } from '../../hooks/useSkyState';
import { useWeather } from '../../hooks/useWeather';
import { useSettings } from '../../state/settings';
import { Glass } from '../../ui/Glass';
import { SlideIn } from '../../ui/motion/SlideIn';
import { MonthLink } from '../month/MonthLink';
import { PrayerListSkeleton } from '../../ui/Skeleton';
import { Skyline } from '../../ui/skyline/Skyline';
import { SkylineScroll } from '../../ui/skyline/SkylineScroll';
import { MAX_CONTENT_WIDTH } from '../../ui/tabs';
import { useTheme } from '../../ui/theme';
import { TodayAnnouncements } from '../info/InfoRows';
import { DateSwitcher } from './components/DateSwitcher';
import { Hero } from './components/Hero';
import { JumuahSection } from './components/JumuahSection';
import { PrayerList } from './components/PrayerList';
import { ShareDay } from './components/ShareDay';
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
  const { today, now } = useToday();
  const [{ offset, turned }, setDay] = useState<{ offset: number; turned: -1 | 0 | 1 }>({
    offset: 0,
    turned: 0,
  });
  const goTo = (to: number) =>
    setDay((d) => ({ offset: to, turned: Math.sign(to - d.offset) as -1 | 0 | 1 }));
  const shownDate = addLocalDays(today, offset);
  const isToday = offset === 0;
  const hijriOffset = useSettings((s) => s.hijriOffsetDays);

  // The sky itself is drawn once by the tab layout; Today draws the masjid, and names the
  // moon at night among the other times.
  const sky = useSkyState();
  const weather = useWeather();
  const timeline = useLiveTimeline(today);

  // The row that the countdown is for, unless that is tomorrow's Fajr.
  const next = getCountdownState(now, timeline);
  const awaited = next.next?.localDate === today ? next.upcomingPrayer : null;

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

  const tonight = moonSummary(sky.moon.phase, sky.moon.illumination);
  // Only while it can be up, and only for tonight.
  const moon =
    isToday && !sky.sun.aboveHorizon
      ? { text: `${tonight.name} \u00b7 ${tonight.percentLit}% lit`, a11y: tonight.a11y }
      : null;

  const message =
    shown.status === 'unpublished'
      ? `Prayer times for ${formatDateHeading(shownDate)} have not been published yet.`
      : shown.status === 'error'
        ? 'Prayer times could not be loaded. Check your connection and try again later.'
        : null;

  return (
    <View style={{ flex: 1 }}>
      <SkylineScroll
        style={{ flex: 1 }}
        contentContainerStyle={{ flexGrow: 1 }}
        contentInsetAdjustmentBehavior="never"
      >
        <View style={{ width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center' }}>
          <Hero weather={weather} timeline={timeline} />
          {isToday ? <TodayAnnouncements date={today} place="above" /> : null}
          <View
            style={{
              paddingHorizontal: tokens.spacing[4],
              paddingBottom: tokens.spacing[3],
            }}
          >
            <DateSwitcher
              date={shownDate}
              hijri={hijri}
              isToday={isToday}
              onPrev={() => goTo(offset - 1)}
              onNext={() => goTo(offset + 1)}
              onToday={isToday ? undefined : () => goTo(0)}
            />
          </View>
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
          <SlideIn id={shownDate} direction={turned}>
            {shown.status === 'loading' ? <PrayerListSkeleton /> : null}
            {message ? (
              <Glass style={{ marginHorizontal: tokens.spacing[4], padding: tokens.spacing[6] }}>
                <Text style={[type.body, { color: palette.inkMuted, textAlign: 'center' }]}>
                  {message}
                </Text>
              </Glass>
            ) : null}
            {fridayCard ? <JumuahSection info={jumuah} prominent /> : null}
            {shownDay ? (
              <PrayerList
                rows={rows}
                night={night}
                highlight={isToday ? awaited : null}
                moon={moon}
                hideCongregations={fridayCard}
              />
            ) : null}
          </SlideIn>
          {!fridayCard ? <JumuahSection info={jumuah} prominent={false} /> : null}
          {isToday ? <TodayAnnouncements date={today} place="below" /> : null}
          <MonthLink />
          {shownDay ? <ShareDay date={shownDate} hijri={hijri} rows={rows} /> : null}
        </View>
        <Skyline sky={sky} weather={weather} crowd={crowdAt(now, timeline)} />
      </SkylineScroll>
    </View>
  );
}
