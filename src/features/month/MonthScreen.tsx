import { formatInTimeZone } from 'date-fns-tz';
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

import type { MonthScheduleDoc } from '../../../shared/schema';
import { MASJID } from '../../config/masjid';
import { useMonthSchedule } from '../../data/useMonthSchedule';
import { addMonths, localDateOf, monthOf } from '../../domain/time';
import { useNow } from '../../hooks/useNow';
import { useSettings } from '../../state/settings';
import { Glass } from '../../ui/Glass';
import { ScreenBackground } from '../../ui/ScreenBackground';
import { ScreenHeader } from '../../ui/ScreenHeader';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { useTabBarClearance } from '../../ui/tabs';
import { Bone, Skeleton } from '../../ui/Skeleton';
import { maxFontSizeMultiplier, useTheme } from '../../ui/theme';
import { needsFreshnessNotice } from '../today/viewModel';
import { COLUMN_FLEX, MonthRowView, TABLE_PADDING, type Columns } from './MonthRowView';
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

/** From this window width the table has room for larger times. */
const ROOMY_WIDTH = 560;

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
  const { palette, type, tokens } = useTheme();
  const clearance = useTabBarClearance();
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
  const roomy = width >= ROOMY_WIDTH;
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

  const noIqamah =
    rows.length > 0 && rows.every((r) => Object.values(r.iqamah).every((t) => t === null));
  const noIqamahText = `Iqamah times for ${monthName(month)} aren\u2019t out yet`;
  const onlyMissing = noIqamah && view === 'iqamah';

  const hasChanges = view !== 'athan' && rows.some((r) => r.iqamahChanged.length > 0);

  const navButton = (label: string, glyph: string, delta: number) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => setMonth((m) => addMonths(m, delta))}
      hitSlop={4}
    >
      <Glass
        radius={tokens.radii.pill}
        style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
      >
        <Text style={{ fontSize: 26, color: palette.ink, lineHeight: 30 }}>{glyph}</Text>
      </Glass>
    </Pressable>
  );

  const header = (
    <View>
      <ScreenHeader
        overline="Timetable"
        title={monthTitle(month)}
        subtitle={rows.length > 0 ? hijriSpan(rows) : undefined}
        accessory={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {month !== currentMonth ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Go to current month"
                onPress={() => setMonth(currentMonth)}
                hitSlop={4}
              >
                <Glass
                  radius={tokens.radii.pill}
                  style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 16 }}
                >
                  <Text style={[type.callout, { color: palette.accent }]}>Today</Text>
                </Glass>
              </Pressable>
            ) : null}
            {navButton('Previous month', '\u2039', -1)}
            {navButton('Next month', '\u203A', 1)}
          </View>
        }
      />
      <View style={{ paddingHorizontal: 20 }}>
        <SegmentedControl options={VIEWS} value={view} onChange={setView} />
        {banner ? (
          <Text style={[type.caption, { color: palette.inkMuted, marginTop: 8 }]}>{banner}</Text>
        ) : null}
      </View>
    </View>
  );

  const columnHeader = (
    <View
      style={{
        flexDirection: 'row',
        paddingHorizontal: TABLE_PADDING,
        paddingTop: 14,
        paddingBottom: 8,
        borderBottomWidth: 1,
        borderBottomColor: palette.hairline,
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
        <View key={c} style={{ flex: COLUMN_FLEX[c], alignItems: 'flex-end' }}>
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={maxFontSizeMultiplier}
            style={[
              type.caption,
              {
                color: c === 'sunrise' ? palette.inkMuted : palette.ink,
                fontSize: roomy ? 13 : 11,
              },
            ]}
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
      <Skeleton label="Loading schedule">
        {Array.from({ length: 12 }, (_, i) => (
          <View
            key={i}
            testID="skeleton-row"
            style={{
              height: 52,
              marginHorizontal: 16,
              justifyContent: 'center',
              borderBottomWidth: tokens.hairline,
              borderBottomColor: palette.hairline,
            }}
          >
            <Bone height={12} />
          </View>
        ))}
      </Skeleton>
    );
  } else if (state.status === 'unpublished') {
    body = (
      <View style={{ padding: 32, alignItems: 'center' }}>
        <Text style={[type.body, { color: palette.inkMuted, textAlign: 'center' }]}>
          {`ISGL hasn\u2019t published ${monthName(month)} yet`}
        </Text>
      </View>
    );
  } else if (onlyMissing) {
    body = (
      <View style={{ padding: 32, alignItems: 'center' }}>
        <Text style={[type.body, { color: palette.inkMuted, textAlign: 'center' }]}>
          {noIqamahText}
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
        // On the web a scrollbar takes width from the rows but not from the column headings.
        showsVerticalScrollIndicator={false}
        onContentSizeChange={onContentSizeChange}
        onScrollToIndexFailed={({ index, averageItemLength }) =>
          listRef.current?.scrollToOffset({ offset: index * averageItemLength, animated: false })
        }
        data={rows}
        keyExtractor={(r) => r.date}
        extraData={{ view, expanded, now, roomy }}
        initialNumToRender={31}
        renderItem={({ item }) => (
          <MonthRowView
            row={item}
            view={view}
            columns={columns}
            expanded={expanded.has(item.date)}
            onToggle={() => toggle(item.date)}
            now={now}
            roomy={roomy}
          />
        )}
        ListHeaderComponent={
          <Text
            style={[
              type.caption,
              { color: palette.inkMuted, paddingHorizontal: TABLE_PADDING, paddingVertical: 6 },
            ]}
          >
            {noIqamah && view === 'both'
              ? `${noIqamahText}. Tap a day for more.`
              : 'Times in am / pm. Tap a day for more.'}
          </Text>
        }
        ListFooterComponent={
          <View style={{ padding: 16, paddingBottom: 16, gap: 6 }}>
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
      {!onlyMissing && (state.status === 'ready' || rows.length > 0) ? columnHeader : null}
      <View style={{ flex: 1 }}>{body}</View>
    </View>
  );

  return (
    <ScreenBackground>
      {header}
      <View
        testID="month-sheet"
        style={{
          flex: 1,
          overflow: 'hidden',
          borderRadius: tokens.radii.lg,
          // Solid: on glass, clouds and stars show through the times.
          backgroundColor: palette.surface,
          marginHorizontal: 16,
          marginTop: 16,
          marginBottom: clearance,
        }}
      >
        {wide ? (
          <ScrollView horizontal style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }}>
            {table}
          </ScrollView>
        ) : (
          table
        )}
      </View>
    </ScreenBackground>
  );
}
