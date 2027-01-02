import { formatInTimeZone } from 'date-fns-tz';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Text, View, useWindowDimensions, PixelRatio } from 'react-native';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { MonthScheduleDoc } from '../../../shared/schema';
import { MASJID } from '../../config/masjid';
import { useMonthSchedule } from '../../data/useMonthSchedule';
import { addMonths, localDateOf, monthOf } from '../../domain/time';
import { useNow } from '../../hooks/useNow';
import { useSettings } from '../../state/settings';
import { BackBar } from '../../ui/BackBar';
import { SlideIn } from '../../ui/motion/SlideIn';
import { Switcher } from '../../ui/Switcher';
import { ScreenBackground } from '../../ui/ScreenBackground';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { Bone, Skeleton } from '../../ui/Skeleton';
import { maxFontSizeMultiplier, useTheme } from '../../ui/theme';
import { needsFreshnessNotice } from '../today/viewModel';
import { COLUMN_FLEX, MonthRowView, type Columns, type RowSpace } from './MonthRowView';
import { PrintButton } from './PrintButton';
import {
  buildMonthRows,
  hijriSpan,
  monthName,
  monthTitle,
  PRAYER_LABEL,
  type MonthRow,
  type MonthView,
} from './table';

type Sizes = { cell: number; heading: number; space: RowSpace };

const VIEWS: { key: MonthView; label: string }[] = [
  { key: 'athan', label: 'Athan' },
  { key: 'iqamah', label: 'Iqamah' },
  { key: 'both', label: 'Both' },
];

/** Seven columns on a phone leave no room for the usual text sizes. */
const SMALL_PHONE: Sizes = { cell: 15, heading: 11, space: { inset: 4, padding: 8 } };
/** The narrowest phones, where anything larger runs one time into the next. */
const TINY_PHONE: Sizes = { cell: 13, heading: 9, space: { inset: 4, padding: 6 } };
const PHONE: Sizes = { cell: 16, heading: 11, space: { inset: 6, padding: 8 } };
const ROOMY: Sizes = { cell: 18, heading: 14, space: { inset: 10, padding: 14 } };
/** From this window width the table has room for larger times. */
const ROOMY_WIDTH = 560;

const isHighlighted = (row: MonthRow) => row.isToday || row.isFriday;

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
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const fontScale = PixelRatio.getFontScale();
  const clock = useNow(60_000);
  const now = nowProp ?? clock;
  const todayDate = localDateOf(now, MASJID.timeZone);
  const currentMonth = monthOf(todayDate);
  const [month, setMonth] = useState(currentMonth);
  const [turned, setTurned] = useState<-1 | 0 | 1>(0);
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
  const sizes =
    width >= ROOMY_WIDTH ? ROOMY : width >= 375 ? PHONE : width >= 350 ? SMALL_PHONE : TINY_PHONE;
  const sidePadding = sizes.space.inset + sizes.space.padding;
  // Larger text than the columns have room for: each day is stacked rather than scrolled sideways.
  const stacked = fontScale > (width >= ROOMY_WIDTH ? 1.3 : 1.05);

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

  const goTo = (to: string) => {
    setTurned(to > month ? 1 : -1);
    setMonth(to);
  };
  const header = (
    <View>
      <BackBar
        title="Prayer times"
        action={
          rows.length > 0 ? <PrintButton month={month} rows={rows} today={todayDate} /> : null
        }
      />
      <View style={{ paddingHorizontal: 16, paddingTop: 12, gap: 12 }}>
        <Switcher
          title={monthTitle(month)}
          details={[rows.length > 0 ? hijriSpan(rows) : null]}
          previous={{ label: 'Previous month', onPress: () => goTo(addMonths(month, -1)) }}
          next={{ label: 'Next month', onPress: () => goTo(addMonths(month, 1)) }}
          back={
            month === currentMonth
              ? null
              : { label: 'Back to this month', onPress: () => goTo(currentMonth) }
          }
        />
        <SegmentedControl options={VIEWS} value={view} onChange={setView} />
        {banner ? <Text style={[type.caption, { color: palette.ink }]}>{banner}</Text> : null}
      </View>
    </View>
  );

  const columnHeader = (
    <View
      style={{
        flexDirection: 'row',
        // The line stops short of the sheet's edges, like the calendar's.
        marginHorizontal: sidePadding,
        marginBottom: 4,
        paddingTop: 16,
        paddingBottom: 8,
        borderBottomWidth: tokens.hairline,
        borderBottomColor: palette.hairline,
      }}
    >
      <View style={{ width: 56 }}>
        <Text
          style={[type.caption, { color: palette.inkMuted, fontSize: 13, lineHeight: 18 }]}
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
                fontSize: sizes.heading,
                lineHeight: 18,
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
              height: 56,
              marginHorizontal: 16,
              justifyContent: 'center',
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
        // A new list for each month, so that one starts at the 1st, not where the last was left.
        key={month}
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
        extraData={{ view, expanded, now, sizes, stacked }}
        initialNumToRender={31}
        renderItem={({ item, index }) => (
          <MonthRowView
            row={item}
            view={view}
            columns={columns}
            expanded={expanded.has(item.date)}
            onToggle={() => toggle(item.date)}
            now={now}
            cellSize={sizes.cell}
            space={sizes.space}
            stacked={stacked}
            divided={index > 0 && !isHighlighted(item) && !isHighlighted(rows[index - 1]!)}
          />
        )}
        ListHeaderComponent={
          <Text
            style={[
              type.caption,
              { color: palette.inkMuted, paddingHorizontal: sidePadding, paddingVertical: 6 },
            ]}
          >
            {noIqamah && view === 'both'
              ? `${noIqamahText}. Tap a day for more.`
              : 'Times in am / pm. Tap a day for more.'}
          </Text>
        }
        ListFooterComponent={
          <View style={{ paddingHorizontal: sidePadding, paddingVertical: 16, gap: 6 }}>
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
    <View style={{ flex: 1, paddingTop: stacked ? 8 : 0 }}>
      {!stacked && !onlyMissing && (state.status === 'ready' || rows.length > 0)
        ? columnHeader
        : null}
      <SlideIn id={month} direction={turned} fill>
        {body}
      </SlideIn>
    </View>
  );

  return (
    <ScreenBackground sky>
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
          marginBottom: insets.bottom + 16,
        }}
      >
        {table}
      </View>
    </ScreenBackground>
  );
}
