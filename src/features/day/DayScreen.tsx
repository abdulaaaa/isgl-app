import { router, type Href } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDaySchedule } from '../../data/useDaySchedule';
import { formatHijri, hijriFor } from '../../domain/hijri';
import { occasionsBetween } from '../../domain/occasions';
import { addLocalDays } from '../../domain/time';
import { useExtraTimes, useStableDay } from '../../hooks/useExtraTimes';
import { useSettings } from '../../state/settings';
import { useTheme } from '../../ui/theme';
import { PrayerList } from '../today/components/PrayerList';
import { useToday } from '../today/hooks';
import { buildNightRows, buildTodayRows, formatDateHeading, staleness } from '../today/viewModel';

export function isValidDate(date: string | undefined): date is string {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

export default function DayScreen({ date }: { date: string | undefined }) {
  const { palette, type, tokens } = useTheme();
  const target = tokens.minTouchTarget;
  const insets = useSafeAreaInsets();
  const valid = isValidDate(date);
  const shownDate = valid ? date : '1970-01-01';
  const { today, now } = useToday();
  const hijriOffset = useSettings((s) => s.hijriOffsetDays);

  const sched = useDaySchedule(shownDate);
  const day = useStableDay(valid && sched.status === 'ready' ? sched.day : null);
  const extras = useExtraTimes(day, valid && sched.status === 'ready' ? sched.nextDay : null);
  const isToday = shownDate === today;

  const rows = useMemo(
    () => (day ? buildTodayRows(day, { duha: extras?.duha ?? null }, now, isToday) : []),
    [day, extras, now, isToday],
  );
  const night = useMemo(
    () =>
      buildNightRows({ midnight: extras?.midnight ?? null, lastThird: extras?.lastThird ?? null }),
    [extras],
  );
  // Hijri is shown even when prayer times are unpublished: masjid value wins, else calculated.
  const hijri = valid ? hijriFor(shownDate, day?.hijri ?? null, hijriOffset) : null;
  const occasions = useMemo(
    () => (valid ? occasionsBetween(shownDate, shownDate, { offsetDays: hijriOffset }) : []),
    [valid, shownDate, hijriOffset],
  );
  const banner =
    sched.status === 'ready'
      ? staleness(
          {
            lastSyncedAt: sched.lastSyncedAt,
            isFromCache: sched.isFromCache,
            isOffline: sched.isOffline,
          },
          now,
        )
      : null;

  const iconButton = (label: string, glyph: string, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      style={{ width: target, height: target, alignItems: 'center', justifyContent: 'center' }}
    >
      <Text style={[type.title, { color: palette.ink }]}>{glyph}</Text>
    </Pressable>
  );
  const goTo = (d: string) => router.replace(`/day/${d}` as Href);

  const note = (text: string) => (
    <Text
      style={[
        type.body,
        { color: palette.inkMuted, padding: tokens.spacing[6], textAlign: 'center' },
      ]}
    >
      {text}
    </Text>
  );

  let body;
  if (!valid) {
    body = (
      <View style={{ alignItems: 'center' }}>
        {note('Invalid date')}
        <Pressable
          accessibilityRole="link"
          accessibilityLabel="Back to Today"
          onPress={() => router.replace('/')}
          style={{ minHeight: target, justifyContent: 'center' }}
        >
          <Text style={[type.callout, { color: palette.accent }]}>Back to Today</Text>
        </Pressable>
      </View>
    );
  } else if (sched.status === 'loading') {
    body = note('Loading prayer times\u2026');
  } else if (sched.status === 'unpublished') {
    body = note('ISGL hasn\u2019t published times for this date yet');
  } else if (sched.status === 'error') {
    body = note('Prayer times could not be loaded. Check your connection and try again later.');
  } else {
    body = (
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
        {day ? <PrayerList rows={rows} night={night} /> : null}
      </>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.background }}
      contentContainerStyle={{ paddingBottom: tokens.spacing[8] }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: tokens.spacing[2],
          paddingTop: insets.top + tokens.spacing[2],
        }}
      >
        {iconButton('Back', '\u2039', goBack)}
        <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
          <Text accessibilityRole="header" style={[type.headline, { color: palette.ink }]}>
            {valid ? formatDateHeading(shownDate) : 'Day'}
          </Text>
          {hijri ? (
            <Text style={[type.callout, { color: palette.accent }]}>
              {formatHijri(hijri)}
              {hijri.source === 'calculated' ? (
                <Text style={[type.caption, { color: palette.inkMuted }]}> · calculated</Text>
              ) : null}
            </Text>
          ) : null}
        </View>
        {valid ? (
          <View style={{ flexDirection: 'row' }}>
            {iconButton('Previous day', '\u2039', () => goTo(addLocalDays(shownDate, -1)))}
            {iconButton('Next day', '\u203a', () => goTo(addLocalDays(shownDate, 1)))}
          </View>
        ) : (
          <View style={{ width: target }} />
        )}
      </View>
      {body}
      {valid && sched.status !== 'loading' ? (
        <>
          {occasions.map((o) => (
            <View
              key={o.id}
              accessible
              style={{
                marginHorizontal: tokens.spacing[4],
                marginTop: tokens.spacing[4],
                padding: tokens.spacing[4],
                borderRadius: tokens.radii.md,
                backgroundColor: palette.surfaceMuted,
                gap: tokens.spacing[1],
              }}
            >
              <Text style={[type.headline, { color: palette.ink }]}>{o.name}</Text>
              <Text style={[type.caption, { color: palette.inkMuted }]}>{o.status}</Text>
              <Text style={[type.callout, { color: palette.inkMuted }]}>{o.description}</Text>
            </View>
          ))}
        </>
      ) : null}
    </ScrollView>
  );
}
