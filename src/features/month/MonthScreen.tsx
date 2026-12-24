import { formatInTimeZone } from 'date-fns-tz';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
  PixelRatio,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { MonthScheduleDoc } from '../../../shared/schema';
import { MASJID } from '../../config/masjid';
import { useMonthSchedule } from '../../data/useMonthSchedule';
import { addMonths, localDateOf, monthOf } from '../../domain/time';
import { useNow } from '../../hooks/useNow';
import { useSettings } from '../../state/settings';
import { fontFamily, maxFontSizeMultiplier, useTheme } from '../../ui/theme';
import { needsFreshnessNotice } from '../today/viewModel';
import { MonthRowView, type Columns } from './MonthRowView';
import {
  buildMonthRows,
  hijriSpan,
  monthName,
  monthTitle,
  PRAYER_LABEL,
  type MonthRow,
  type MonthView,
} from './table';

const VIEWS: { key: MonthView; label: string }[] = [
  { key: 'athan', label: 'Athan' },
  { key: 'iqamah', label: 'Iqamah' },
  { key: 'both', label: 'Both' },
];

function columnsFor(view: MonthView): Columns {
  return view === 'iqamah'
    ? ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']
    : ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
}

function syncedText(iso: string | null): string {
  if (!iso) return 'saved times';
  return `saved times from ${formatInTimeZone(new Date(iso), MASJID.timeZone, 'MMM d, h:mm a')}`;
}

export function MonthScreen({ now: nowProp }: { now?: Date }) {
  const { palette, type } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const fontScale = PixelRatio.getFontScale();
  const clock = useNow(60_000);
  const now = nowProp ?? clock;
  const todayDate = localDateOf(now, MASJID.timeZone);
  const currentMonth = monthOf(todayDate);
  const [month, setMonth] = useState(currentMonth);
  const [view, setView] = useState<MonthView>('athan');
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const hijriOffset = useSettings((s) => s.hijriOffsetDays);
  const state = useMonthSchedule(month);

  const doc: MonthScheduleDoc | null =
    state.status === 'ready'
      ? state.month
      : state.status === 'error'
        ? (state.cached ?? null)
        : null;
  const rows = useMemo(
    () => (doc ? buildMonthRows(doc, { todayDate, hijriOffset }) : []),
    [doc, todayDate, hijriOffset],
  );

  const listRef = useRef<FlatList<MonthRow>>(null);
  const scrolledFor = useRef<string | null>(null);
  // On web the list may not be laid out yet when the rows first render, so the first scroll can
  // be a no-op; the pending index is scrolled to again once the list reports its content size.
  const pendingScroll = useRef<number | null>(null);
  const todayIndex = month === currentMonth ? rows.findIndex((r) => r.isToday) : -1;
  useEffect(() => {
    if (todayIndex < 0) {
      scrolledFor.current = null;
      pendingScroll.current = null;
      return;
    }
    if (scrolledFor.current === month) return;
    scrolledFor.current = month;
    pendingScroll.current = todayIndex;
    listRef.current?.scrollToIndex({ index: todayIndex, viewPosition: 0, animated: false });
  }, [todayIndex, month]);
  const onContentSizeChange = () => {
    const index = pendingScroll.current;
    if (index === null) return;
    pendingScroll.current = null;
    listRef.current?.scrollToIndex({ index, viewPosition: 0, animated: false });
  };

  const columns = columnsFor(view);
  const wide = fontScale > 1.3;
  const tableMinWidth = wide ? Math.round(width * (fontScale / 1.3)) : undefined;

  const toggle = (date: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (!next.delete(date)) next.add(date);
      return next;
    });

  let banner: string | null = null;
  if (state.status === 'error' && state.cached) {
    banner = `Couldn\u2019t refresh \u2014 showing ${syncedText(state.cached.fetchedAt)}`;
  } else if (state.status === 'ready' && needsFreshnessNotice(state, now)) {
    banner = `${state.isOffline ? 'Offline' : 'Showing saved times'} \u2014 ${syncedText(state.lastSyncedAt)}`;
  }

  const hasChanges = view !== 'athan' && rows.some((r) => r.iqamahChanged.length > 0);

  const navButton = (label: string, glyph: string, delta: number) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => setMonth((m) => addMonths(m, delta))}
      hitSlop={4}
      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
    >
      <Text style={{ fontSize: 28, color: palette.ink, lineHeight: 32 }}>{glyph}</Text>
    </Pressable>
  );

  const header = (
    <View style={{ paddingHorizontal: 16, paddingTop: insets.top + 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" style={[type.title, { color: palette.ink }]}>
            {monthTitle(month)}
          </Text>
          {rows.length > 0 ? (
            <Text style={[type.callout, { color: palette.accent }]}>{hijriSpan(rows)}</Text>
          ) : null}
        </View>
        {month !== currentMonth ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go to current month"
            onPress={() => setMonth(currentMonth)}
            style={{
              minHeight: 44,
              justifyContent: 'center',
              paddingHorizontal: 14,
              marginRight: 4,
            }}
          >
            <Text style={[type.callout, { color: palette.accent }]}>Today</Text>
          </Pressable>
        ) : null}
        {navButton('Previous month', '\u2039', -1)}
        {navButton('Next month', '\u203A', 1)}
      </View>
      <View
        accessibilityRole="tablist"
        style={{
          flexDirection: 'row',
          backgroundColor: palette.surfaceMuted,
          borderRadius: 12,
          padding: 2,
          marginTop: 12,
        }}
      >
        {VIEWS.map((v) => {
          const selected = v.key === view;
          return (
            <Pressable
              key={v.key}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => setView(v.key)}
              style={{
                flex: 1,
                minHeight: 44,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 10,
                backgroundColor: selected ? palette.surface : 'transparent',
              }}
            >
              <Text
                style={[
                  type.callout,
                  { color: selected ? palette.ink : palette.inkMuted },
                  selected ? { fontFamily: fontFamily.semibold } : null,
                ]}
              >
                {v.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {banner ? (
        <Text style={[type.caption, { color: palette.inkMuted, marginTop: 8 }]}>{banner}</Text>
      ) : null}
    </View>
  );

  const columnHeader = (
    <View
      style={{
        flexDirection: 'row',
        paddingHorizontal: 16,
        paddingTop: 12,
        paddingBottom: 6,
        borderBottomWidth: 1,
        borderBottomColor: palette.hairline,
        backgroundColor: palette.background,
      }}
    >
      <View style={{ width: 56 }}>
        <Text
          style={[type.caption, { color: palette.inkMuted }]}
          maxFontSizeMultiplier={maxFontSizeMultiplier}
        >
          Date
        </Text>
      </View>
      {columns.map((c) => (
        <View key={c} style={{ flex: 1, alignItems: 'flex-end' }}>
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={maxFontSizeMultiplier}
            style={[type.caption, { color: palette.inkMuted, fontSize: 11 }]}
          >
            {PRAYER_LABEL[c]}
          </Text>
        </View>
      ))}
    </View>
  );

  let body;
  if (state.status === 'loading') {
    body = (
      <View accessibilityLabel="Loading schedule" accessibilityRole="progressbar">
        {Array.from({ length: 12 }, (_, i) => (
          <View
            key={i}
            testID="skeleton-row"
            style={{
              height: 52,
              marginHorizontal: 16,
              justifyContent: 'center',
              borderBottomWidth: 1,
              borderBottomColor: palette.hairline,
            }}
          >
            <View style={{ height: 12, borderRadius: 6, backgroundColor: palette.surfaceMuted }} />
          </View>
        ))}
      </View>
    );
  } else if (state.status === 'unpublished') {
    body = (
      <View style={{ padding: 32, alignItems: 'center' }}>
        <Text style={[type.body, { color: palette.inkMuted, textAlign: 'center' }]}>
          {`ISGL hasn\u2019t published ${monthName(month)} yet`}
        </Text>
      </View>
    );
  } else if (rows.length === 0) {
    body = (
      <View style={{ padding: 32, alignItems: 'center' }}>
        <Text style={[type.body, { color: palette.inkMuted, textAlign: 'center' }]}>
          {'Couldn\u2019t load the schedule. Check your connection and try again.'}
        </Text>
      </View>
    );
  } else {
    body = (
      <FlatList<MonthRow>
        ref={listRef}
        testID="month-list"
        onContentSizeChange={onContentSizeChange}
        onScrollToIndexFailed={({ index, averageItemLength }) =>
          listRef.current?.scrollToOffset({ offset: index * averageItemLength, animated: false })
        }
        data={rows}
        keyExtractor={(r) => r.date}
        extraData={{ view, expanded }}
        initialNumToRender={31}
        renderItem={({ item }) => (
          <MonthRowView
            row={item}
            view={view}
            columns={columns}
            expanded={expanded.has(item.date)}
            onToggleJumuah={() => toggle(item.date)}
            onOpen={() => router.push({ pathname: '/day/[date]', params: { date: item.date } })}
          />
        )}
        ListHeaderComponent={
          <Text
            style={[
              type.caption,
              { color: palette.inkFaint, paddingHorizontal: 16, paddingTop: 6 },
            ]}
          >
            Times in am / pm
          </Text>
        }
        ListFooterComponent={
          <View style={{ padding: 16, paddingBottom: insets.bottom + 24, gap: 6 }}>
            {hasChanges ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View
                  style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: palette.accent }}
                />
                <Text style={[type.caption, { color: palette.inkMuted }]}>Iqamah changes</Text>
              </View>
            ) : null}
            {view === 'both' ? (
              <Text style={[type.caption, { color: palette.inkMuted }]}>
                Athan above, iqamah below
              </Text>
            ) : null}
          </View>
        }
      />
    );
  }

  const table = (
    <View style={{ flex: 1, minWidth: tableMinWidth, width: tableMinWidth }}>
      {state.status === 'ready' || rows.length > 0 ? columnHeader : null}
      <View style={{ flex: 1 }}>{body}</View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: palette.background }}>
      {header}
      {wide ? (
        <ScrollView horizontal style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }}>
          {table}
        </ScrollView>
      ) : (
        table
      )}
    </View>
  );
}
