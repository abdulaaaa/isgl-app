// One day's prayer times, for opening under a date on Calendar and Month.
import { useMemo } from 'react';
import { Text, View } from 'react-native';

import { MASJID } from '../../config/masjid';
import { useDaySchedule } from '../../data/useDaySchedule';
import { useMonthSchedule } from '../../data/useMonthSchedule';
import { occasionsBetween } from '../../domain/occasions';
import { localDateOf, monthOf, resolveDay } from '../../domain/time';
import { useExtraTimes, useStableDay } from '../../hooks/useExtraTimes';
import { useSettings } from '../../state/settings';
import { PrayerListSkeleton } from '../../ui/Skeleton';
import { useTheme } from '../../ui/theme';
import { PrayerList } from '../today/components/PrayerList';
import { buildNightRows, buildTodayRows, staleness } from '../today/viewModel';

/** The date in a link, if it is a real one that the calendar can show. */
export function linkedDate(date: string | undefined): string | undefined {
  if (!date || !/^20\d{2}-\d{2}-\d{2}$/.test(date)) return undefined;
  const t = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().startsWith(date) ? date : undefined;
}

type Props = {
  date: string;
  now: Date;
  /** Without a card of its own, for inside another one. */
  bare?: boolean;
};

export function DayTimes({ date, now, bare = false }: Props) {
  const { palette, type, tokens } = useTheme();
  const sched = useDaySchedule(date);
  // Saved times are still worth showing when fresh ones can't be loaded, as Month does.
  const month = useMonthSchedule(monthOf(date), { prefetchNext: false });
  const saved = month.status === 'error' ? month.cached : undefined;
  const savedDay = useMemo(() => {
    const doc = saved?.days.find((d) => d.date === date);
    return saved && doc ? resolveDay(doc, saved.timezone) : null;
  }, [saved, date]);

  const day = useStableDay(sched.status === 'ready' ? sched.day : savedDay);
  const extras = useExtraTimes(day, sched.status === 'ready' ? sched.nextDay : null);
  const isToday = date === localDateOf(now, MASJID.timeZone);
  const rows = useMemo(
    () => (day ? buildTodayRows(day, { duha: extras?.duha ?? null }, now, isToday) : []),
    [day, extras, now, isToday],
  );
  const night = useMemo(
    () =>
      buildNightRows({ midnight: extras?.midnight ?? null, lastThird: extras?.lastThird ?? null }),
    [extras],
  );
  // Month says this itself, above its table.
  const banner = !bare && sched.status === 'ready' ? staleness(sched, now) : null;

  if (sched.status === 'loading') return <PrayerListSkeleton />;
  if (!day) {
    return (
      <Text
        style={[
          type.callout,
          { color: palette.inkMuted, padding: tokens.spacing[5], textAlign: 'center' },
        ]}
      >
        {sched.status === 'error'
          ? 'Prayer times could not be loaded. Check your connection and try again later.'
          : 'ISGL hasn\u2019t published times for this date yet'}
      </Text>
    );
  }
  return (
    <>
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
      <PrayerList rows={rows} night={night} bare={bare} />
    </>
  );
}

/** What the day is known for, if anything. */
export function DayOccasions({ date }: { date: string }) {
  const { palette, type, tokens } = useTheme();
  const offsetDays = useSettings((s) => s.hijriOffsetDays);
  const occasions = useMemo(() => occasionsBetween(date, date, { offsetDays }), [date, offsetDays]);
  return occasions.map((o) => (
    <View
      key={o.id}
      accessible
      style={{ paddingHorizontal: tokens.spacing[5], paddingVertical: tokens.spacing[2] }}
    >
      <Text style={[type.body, { color: palette.ink }]}>{o.name}</Text>
      <Text style={[type.caption, { color: palette.accent }]}>{o.status}</Text>
      <Text style={[type.caption, { color: palette.inkMuted }]}>{o.description}</Text>
    </View>
  ));
}
