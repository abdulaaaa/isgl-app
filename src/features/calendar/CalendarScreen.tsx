import { useMemo, useRef, useState } from 'react';
import {
  Linking,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
  type ScrollViewInstance,
} from 'react-native';

import { isSchoolDay } from '../../../shared/school';
import type { PublicEvent } from '../../../shared/services';
import { MASJID } from '../../config/masjid';
import {
  PURDUE_CALENDAR,
  purdueEventsBetween,
  type AcademicEvent,
} from '../../config/purdueCalendar';
import { usePublicContent } from '../../data/content';
import { useIsglEvents } from '../../data/isglEvents';
import { MSA, type MsaEvent } from '../../data/msaEventsSource';
import { useMonthSchedule } from '../../data/useMonthSchedule';
import { HIJRI_MONTHS, hijriToGregorian } from '../../domain/hijri';
import { occasionsBetween, type DatedOccasion } from '../../domain/occasions';
import { addLocalDays, localDateOf, monthOf } from '../../domain/time';
import { useMsaEvents } from '../../hooks/useMsaEvents';
import { useNow } from '../../hooks/useNow';
import { useSettings } from '../../state/settings';
import { Glass } from '../../ui/Glass';
import { timeLabel } from '../../ui/time';
import { ScreenBackground } from '../../ui/ScreenBackground';
import { ScreenHeader } from '../../ui/ScreenHeader';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { useTabBarClearance } from '../../ui/tabs';
import { DayTimes } from '../day/DayTimes';
import { formatDateHeading, formatTime } from '../today/viewModel';
import { fontFamily, maxFontSizeMultiplier, useTheme } from '../../ui/theme';
import {
  buildGregorianMonth,
  buildHijriMonth,
  cellA11yLabel,
  GREGORIAN_MONTHS,
  gregorianMonthTitle,
  gregorianSpanOf,
  hijriMonthOf,
  hijriMonthTitle,
  hijriSpanOf,
  inMonthCells,
  stepGregorian,
  stepHijri,
  WEEKDAY_LETTERS,
  WEEKDAY_NAMES,
  type CalendarCell,
  type MasjidHijriByDate,
} from './grid';

type Mode = 'gregorian' | 'hijri';
const MODES: { key: Mode; label: string }[] = [
  { key: 'gregorian', label: 'Gregorian' },
  { key: 'hijri', label: 'Hijri' },
];

/** Short form for agenda rows: "12 Dec", "14–19 Dec" or "30 Nov – 2 Dec". */
function shortRangeLabel(start: string, end: string): string {
  const [, sm, sd] = start.split('-').map(Number) as [number, number, number];
  const [, em, ed] = end.split('-').map(Number) as [number, number, number];
  const mon = (m: number) => (GREGORIAN_MONTHS[m - 1] ?? '').slice(0, 3);
  if (start === end) return `${sd} ${mon(sm)}`;
  if (sm === em) return `${sd}\u2013${ed} ${mon(sm)}`;
  return `${sd} ${mon(sm)} \u2013 ${ed} ${mon(em)}`;
}

// Purdue's marker colour: an old-gold tone with enough contrast on each background.
const purdueColor = (scheme: 'light' | 'dark') => (scheme === 'dark' ? '#D9BE7C' : '#8A6A14');
// MSA's marker colour: a green, distinct from the accent and Purdue's gold, readable on glass.
const msaColor = (scheme: 'light' | 'dark') => (scheme === 'dark' ? '#86D3AE' : '#1D6B4A');

// ISGL's own events: a blue, apart from the accent, Purdue's gold and MSA's green.
const isglColor = (scheme: 'light' | 'dark') => (scheme === 'dark' ? '#9CC4F5' : '#1F5FA8');

/** How much of a day's times to bring into view when one is chosen. */
const PEEK = 380;

/** `asked` is the day a link to this page wants open. */
export function CalendarScreen({ now: nowProp, asked }: { now?: Date; asked?: string }) {
  const { palette, type, tokens } = useTheme();
  const clearance = useTabBarClearance();
  const clock = useNow(60_000);
  const now = nowProp ?? clock;
  const todayDate = localDateOf(now, MASJID.timeZone);
  const offset = useSettings((s) => s.hijriOffsetDays);

  const [mode, setMode] = useState<Mode>('gregorian');
  const [anchor, setAnchor] = useState(asked ?? todayDate);
  const [selected, setSelected] = useState<string | null>(asked ?? null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(0);

  const gMonth = monthOf(anchor);
  const hMonth = hijriMonthOf(anchor, offset);

  const calculated = useMemo(
    () =>
      mode === 'gregorian'
        ? buildGregorianMonth(gMonth, offset, undefined, todayDate)
        : buildHijriMonth(hMonth.year, hMonth.month, offset, undefined, todayDate),
    [mode, gMonth, hMonth.year, hMonth.month, offset, todayDate],
  );
  const inCells = inMonthCells(calculated);
  const firstMonth = monthOf(inCells[0]?.date ?? anchor);
  const lastMonth = monthOf(inCells[inCells.length - 1]?.date ?? anchor);
  const s1 = useMonthSchedule(firstMonth);
  const s2 = useMonthSchedule(lastMonth, { prefetchNext: false });

  const doc1 = s1.status === 'ready' ? s1.month : s1.status === 'error' ? s1.cached : undefined;
  const doc2 = s2.status === 'ready' ? s2.month : s2.status === 'error' ? s2.cached : undefined;
  const masjidHijri = useMemo(() => {
    const map: MasjidHijriByDate = {};
    for (const doc of [doc1, doc2]) {
      for (const d of doc?.days ?? []) if (d.hijri) map[d.date] = d.hijri;
    }
    return map;
  }, [doc1, doc2]);

  const weeks = useMemo(
    () =>
      mode === 'gregorian'
        ? buildGregorianMonth(gMonth, offset, masjidHijri, todayDate)
        : buildHijriMonth(hMonth.year, hMonth.month, offset, masjidHijri, todayDate),
    [mode, gMonth, hMonth.year, hMonth.month, offset, masjidHijri, todayDate],
  );
  const cells = useMemo(() => inMonthCells(weeks), [weeks]);

  const occasions = useMemo(() => {
    const first = cells[0]?.date;
    const last = cells[cells.length - 1]?.date;
    return first && last ? occasionsBetween(first, last, { offsetDays: offset }) : [];
  }, [cells, offset]);
  const byDate = useMemo(() => {
    const m = new Map<string, DatedOccasion[]>();
    for (const o of occasions) m.set(o.date, [...(m.get(o.date) ?? []), o]);
    return m;
  }, [occasions]);

  const purdueEvents = useMemo(() => {
    const first = cells[0]?.date;
    const last = cells[cells.length - 1]?.date;
    return first && last ? purdueEventsBetween(first, last) : [];
  }, [cells]);
  const purdueOn = (date: string): AcademicEvent[] =>
    purdueEvents.filter((e) => e.start <= date && e.end >= date);
  const pColor = purdueColor(palette.scheme);

  // MSA events, live from BoilerLink. A Hijri month spans two Gregorian months, so ask for both
  // (React Query shares one request when they are the same month), the same two as above.
  const msaFirst = useMsaEvents(firstMonth);
  const msaLast = useMsaEvents(lastMonth);
  const msaStatus =
    msaFirst.status === 'ready' && msaLast.status === 'ready'
      ? 'ready'
      : msaFirst.status === 'loading' || msaLast.status === 'loading'
        ? 'loading'
        : 'unavailable';
  const msaEvents = useMemo(() => {
    const first = cells[0]?.date;
    const last = cells[cells.length - 1]?.date;
    if (!first || !last) return [];
    const seen = new Map<string, MsaEvent>();
    for (const e of [...msaFirst.events, ...msaLast.events]) {
      if (e.startDate <= last && e.endDate >= first) seen.set(e.id, e);
    }
    return [...seen.values()].sort((a, b) => a.start.localeCompare(b.start));
  }, [cells, msaFirst.events, msaLast.events]);
  const msaOn = (date: string): MsaEvent[] =>
    msaEvents.filter((e) => e.startDate <= date && e.endDate >= date);
  const mColor = msaColor(palette.scheme);

  const isgl = useIsglEvents();
  const isglEvents = useMemo(() => {
    const first = cells[0]?.date ?? '';
    const last = cells[cells.length - 1]?.date ?? '';
    return isgl.events.filter((e) => e.date >= first && e.date <= last);
  }, [cells, isgl.events]);
  const isglOn = (date: string) => isglEvents.filter((e) => e.date === date);
  const iColor = isglColor(palette.scheme);

  const { school } = usePublicContent().content;
  const schoolDates = useMemo(
    () => cells.map((c) => c.date).filter((date) => isSchoolDay(date, school)),
    [cells, school],
  );
  // One list in date order; a day's classes come before its evening events.
  const isglAgenda = [
    ...schoolDates.map((date) => ({ date, event: null })),
    ...isglEvents.map((event) => ({ date: event.date, event })),
  ].sort((a, b) => a.date.localeCompare(b.date));

  const title =
    mode === 'gregorian' ? gregorianMonthTitle(gMonth) : hijriMonthTitle(hMonth.year, hMonth.month);
  const subtitle = mode === 'gregorian' ? hijriSpanOf(weeks) : gregorianSpanOf(weeks);
  const isCurrent =
    mode === 'gregorian'
      ? gMonth === monthOf(todayDate)
      : (() => {
          const t = hijriMonthOf(todayDate, offset);
          return t.year === hMonth.year && t.month === hMonth.month;
        })();

  const step = (delta: number) => {
    setSelected(null);
    if (mode === 'gregorian') {
      setAnchor(`${stepGregorian(gMonth, delta)}-15`);
    } else {
      const n = stepHijri(hMonth.year, hMonth.month, delta);
      const g = hijriToGregorian(n.year, n.month, 15, offset);
      if (g) setAnchor(g);
    }
  };

  const changeMode = (m: Mode) => {
    setMode(m);
    setPickerOpen(false);
  };

  const openPicker = () => {
    setPickerYear(mode === 'gregorian' ? Number(gMonth.slice(0, 4)) : hMonth.year);
    setPickerOpen((o) => !o);
  };

  const pick = (monthIndex: number) => {
    setSelected(null);
    if (mode === 'gregorian') {
      setAnchor(
        `${String(pickerYear).padStart(4, '0')}-${String(monthIndex + 1).padStart(2, '0')}-15`,
      );
    } else {
      const g = hijriToGregorian(pickerYear, monthIndex + 1, 15, offset);
      if (g) setAnchor(g);
    }
    setPickerOpen(false);
  };

  // The chosen day opens below the grid, which on a phone is mostly out of sight.
  const { height } = useWindowDimensions();
  const scroller = useRef<ScrollViewInstance>(null);
  const scrolled = useRef(0);
  const panelTop = useRef(0);
  const justOpened = useRef(asked !== undefined);
  const reveal = () => {
    const wanted = panelTop.current + PEEK - height;
    if (wanted > scrolled.current) scroller.current?.scrollTo({ y: wanted, animated: true });
  };

  const onCellPress = (cell: CalendarCell) => {
    if (selected === cell.date) {
      setSelected(null);
      return;
    }
    setSelected(cell.date);
    if (selected) reveal();
    else justOpened.current = true;
  };

  /** From the open day to the one beside it, which can be in another month. */
  const goToDay = (date: string) => {
    setSelected(date);
    if (!cells.some((c) => c.date === date)) setAnchor(date);
  };

  const roundButton = (label: string, glyph: string, onPress: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4}>
      <Glass
        radius={tokens.radii.pill}
        style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
      >
        <Text style={{ fontSize: 26, color: palette.ink, lineHeight: 30 }}>{glyph}</Text>
      </Glass>
    </Pressable>
  );

  const selectedCell = selected ? cells.find((c) => c.date === selected) : undefined;
  const selectedOccasions = selected ? (byDate.get(selected) ?? []) : [];
  const selectedPurdue = selected ? purdueOn(selected) : [];
  const selectedMsa = selected ? msaOn(selected) : [];
  const selectedSchool = selected !== null && schoolDates.includes(selected);
  const selectedIsgl = selected ? isglOn(selected) : [];

  // Reading surfaces are solid: on glass, clouds and stars show through the numbers.
  const sheet = {
    marginHorizontal: 16,
    marginTop: 16,
    borderRadius: tokens.radii.lg,
    backgroundColor: palette.surface,
  } as const;

  const dot = (testID: string, color: string) => (
    <View
      testID={testID}
      style={{
        width: 5,
        height: 5,
        borderRadius: 2.5,
        marginHorizontal: 1.5,
        backgroundColor: color,
      }}
    />
  );

  const sectionHeader = (label: string, color: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
      {dot(`legend-${label}`, color)}
      <Text
        accessibilityRole="header"
        style={[
          type.callout,
          { fontFamily: fontFamily.semibold, color: palette.ink, marginLeft: 8 },
        ]}
      >
        {label}
      </Text>
    </View>
  );

  const note = (text: string) => (
    <Text style={[type.caption, { color: palette.inkMuted }]}>{text}</Text>
  );

  const divided = {
    paddingVertical: 16,
    borderTopWidth: tokens.hairline,
    borderTopColor: palette.hairline,
  } as const;

  const dateColumn = (label: string, muted: boolean) => (
    // Wide enough for "28–30 Dec" on one line; numberOfLines keeps larger text sizes from wrapping.
    <Text
      numberOfLines={1}
      style={[
        type.callout,
        // The event name's line height, so both sit on one line.
        {
          width: 96,
          lineHeight: type.body.lineHeight,
          color: muted ? palette.inkMuted : palette.ink,
          paddingRight: 8,
        },
      ]}
    >
      {label}
    </Text>
  );

  const purdueRow = (e: AcademicEvent, showDate: boolean) => {
    const past = showDate && e.end < todayDate;
    return (
      <View
        key={`${e.name}-${e.start}`}
        testID={showDate ? `purdue-row-${e.start}${past ? '-past' : ''}` : undefined}
        style={{ flexDirection: 'row', paddingVertical: 4 }}
      >
        {showDate ? dateColumn(shortRangeLabel(e.start, e.end), past) : null}
        <View style={{ flex: 1 }}>
          <Text style={[type.body, { color: past ? palette.inkMuted : palette.ink }]}>
            {e.name}
          </Text>
          {showDate ? null : (
            <Text style={[type.caption, { color: palette.inkMuted }]}>
              Purdue academic calendar
            </Text>
          )}
        </View>
      </View>
    );
  };

  const msaRow = (e: MsaEvent, showDate: boolean) => {
    const past = showDate && e.endDate < todayDate;
    const when = `${formatTime(new Date(e.start))} \u2013 ${formatTime(new Date(e.end))}`;
    const details = [showDate ? null : MSA.name, when, e.location].filter(Boolean).join(' \u00B7 ');
    return (
      <Pressable
        key={e.id}
        testID={showDate ? `msa-row-${e.id}${past ? '-past' : ''}` : `msa-day-row-${e.id}`}
        accessibilityRole="link"
        accessibilityLabel={`${e.name}, ${showDate ? shortRangeLabel(e.startDate, e.endDate) + ', ' : ''}${details}. Opens on BoilerLink.`}
        onPress={() => Linking.openURL(e.url).catch(() => undefined)}
        style={{ flexDirection: 'row', paddingVertical: 4, minHeight: 44 }}
      >
        {showDate ? dateColumn(shortRangeLabel(e.startDate, e.endDate), past) : null}
        <View style={{ flex: 1 }}>
          <Text style={[type.body, { color: past ? palette.inkMuted : palette.ink }]}>
            {e.name}
          </Text>
          <Text style={[type.caption, { color: palette.inkMuted }]}>{details}</Text>
        </View>
      </Pressable>
    );
  };

  const isglRow = (e: PublicEvent, showDate: boolean) => {
    const past = showDate && e.date < todayDate;
    const details = [
      showDate ? null : MASJID.shortName,
      `${timeLabel(e.start)} \u2013 ${timeLabel(e.end)}`,
      e.place,
      e.organization,
    ]
      .filter(Boolean)
      .join(' \u00B7 ');
    return (
      <View
        key={e.id}
        testID={showDate ? `isgl-row-${e.id}${past ? '-past' : ''}` : `isgl-day-row-${e.id}`}
        style={{ flexDirection: 'row', paddingVertical: 4 }}
      >
        {showDate ? dateColumn(shortRangeLabel(e.date, e.date), past) : null}
        <View style={{ flex: 1 }}>
          <Text style={[type.body, { color: past ? palette.inkMuted : palette.ink }]}>
            {e.title}
          </Text>
          <Text style={[type.caption, { color: palette.inkMuted }]}>{details}</Text>
        </View>
      </View>
    );
  };

  const schoolRow = (date: string, showDate: boolean) => {
    const past = showDate && date < todayDate;
    const details = [showDate ? null : MASJID.shortName, school?.timing]
      .filter(Boolean)
      .join(' \u00B7 ');
    return (
      <View
        key={`school-${date}`}
        testID={showDate ? `school-row-${date}${past ? '-past' : ''}` : `school-day-row-${date}`}
        style={{ flexDirection: 'row', paddingVertical: 4 }}
      >
        {showDate ? dateColumn(shortRangeLabel(date, date), past) : null}
        <View style={{ flex: 1 }}>
          <Text style={[type.body, { color: past ? palette.inkMuted : palette.ink }]}>
            Sunday School
          </Text>
          {details ? (
            <Text style={[type.caption, { color: palette.inkMuted }]}>{details}</Text>
          ) : null}
        </View>
      </View>
    );
  };

  const occasionRow = (o: DatedOccasion, showDate: boolean) => {
    const past = showDate && o.date < todayDate;
    return (
      <View
        key={`${o.id}-${o.date}`}
        testID={showDate ? `occasion-row-${o.date}${past ? '-past' : ''}` : undefined}
        style={{ flexDirection: 'row', paddingVertical: 4 }}
      >
        {showDate ? dateColumn(shortRangeLabel(o.date, o.date), past) : null}
        <View style={{ flex: 1 }}>
          <Text style={[type.body, { color: past ? palette.inkMuted : palette.ink }]}>
            {o.name}
          </Text>
          <Text style={[type.caption, { color: palette.inkMuted }]}>{o.status}</Text>
          {showDate ? null : (
            <Text style={[type.caption, { color: palette.inkMuted }]}>{o.description}</Text>
          )}
        </View>
      </View>
    );
  };

  return (
    <ScreenBackground>
      <ScrollView
        ref={scroller}
        scrollEventThrottle={32}
        onScroll={(e) => {
          scrolled.current = e.nativeEvent.contentOffset.y;
        }}
        contentContainerStyle={{
          paddingBottom: clearance,
        }}
      >
        <ScreenHeader
          overline="Calendar"
          title={title}
          subtitle={subtitle || undefined}
          onTitlePress={openPicker}
          titleAction={{ label: 'Choose month and year', expanded: pickerOpen }}
          accessory={
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {!isCurrent ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Go to current month"
                  onPress={() => {
                    setAnchor(todayDate);
                    setSelected(null);
                  }}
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
              {roundButton('Previous month', '\u2039', () => step(-1))}
              {roundButton('Next month', '\u203A', () => step(1))}
            </View>
          }
        />
        <View style={{ paddingHorizontal: 20, gap: 4 }}>
          {mode === 'hijri' ? (
            <Text style={[type.caption, { color: palette.inkMuted }]}>
              Month start calculated (Umm al-Qura); ISGL may announce it differently
            </Text>
          ) : null}
          <SegmentedControl options={MODES} value={mode} onChange={changeMode} />
        </View>

        {pickerOpen ? (
          <Glass testID="month-picker" style={{ marginHorizontal: 16, marginTop: 12, padding: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
              {roundButton('Previous year', '\u2039', () => setPickerYear((y) => y - 1))}
              <Text
                accessibilityLiveRegion="polite"
                style={[type.title, { color: palette.ink, minWidth: 96, textAlign: 'center' }]}
              >
                {pickerYear}
              </Text>
              {roundButton('Next year', '\u203A', () => setPickerYear((y) => y + 1))}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 }}>
              {(mode === 'gregorian' ? GREGORIAN_MONTHS : HIJRI_MONTHS).map((name, i) => (
                <Pressable
                  key={name}
                  accessibilityRole="button"
                  accessibilityLabel={`${name} ${pickerYear}`}
                  onPress={() => pick(i)}
                  style={{
                    width: '33.33%',
                    minHeight: 44,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={[type.callout, { color: palette.ink }]} numberOfLines={1}>
                    {name}
                  </Text>
                </Pressable>
              ))}
            </View>
          </Glass>
        ) : null}

        <View testID="calendar-sheet" style={[sheet, { padding: 12 }]}>
          <View style={{ flexDirection: 'row' }}>
            {WEEKDAY_LETTERS.map((l, i) => (
              <View
                key={i}
                accessible
                accessibilityLabel={WEEKDAY_NAMES[i]}
                style={{ flex: 1, alignItems: 'center', paddingBottom: 6 }}
              >
                <Text
                  maxFontSizeMultiplier={maxFontSizeMultiplier}
                  style={[type.caption, { color: palette.inkMuted }]}
                >
                  {l}
                </Text>
              </View>
            ))}
          </View>
          <View
            testID="calendar-grid"
            style={{
              borderTopWidth: tokens.hairline,
              borderTopColor: palette.hairline,
              paddingTop: 4,
            }}
          >
            {weeks.map((week, wi) => (
              <View key={wi} style={{ flexDirection: 'row' }}>
                {week.map((cell) => {
                  if (!cell.inMonth)
                    return <View key={cell.date} style={{ flex: 1, height: 60 }} />;
                  const occ = byDate.get(cell.date) ?? [];
                  const purdue = purdueOn(cell.date);
                  const msa = msaOn(cell.date);
                  const ours = isglOn(cell.date);
                  const hasSchool = schoolDates.includes(cell.date);
                  const extras = [
                    ...(hasSchool ? ['ISGL: Sunday School'] : []),
                    ...ours.map((e) => `ISGL: ${e.title}`),
                    ...purdue.map((e) => `Purdue: ${e.name}`),
                    ...msa.map((e) => `MSA: ${e.name}`),
                  ];
                  const big = mode === 'gregorian' ? cell.gDay : cell.hijri.day;
                  const small = mode === 'gregorian' ? cell.hijri.day : cell.gDay;
                  const isSel = selected === cell.date;
                  const gone = cell.date < todayDate;
                  return (
                    <Pressable
                      key={cell.date}
                      testID={`cell-${cell.date}`}
                      accessibilityRole="button"
                      accessibilityLabel={cellA11yLabel(cell, occ.length, extras)}
                      accessibilityState={{ selected: isSel }}
                      onPress={() => onCellPress(cell)}
                      style={{
                        flex: 1,
                        height: 60,
                        paddingBottom: 8,
                        minWidth: 44,
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderRadius: tokens.radii.sm,
                        backgroundColor: isSel ? palette.surfaceMuted : 'transparent',
                      }}
                    >
                      <View
                        testID={cell.isToday ? `today-${cell.date}` : undefined}
                        style={{
                          width: 30,
                          height: 30,
                          borderRadius: 15,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: cell.isToday ? palette.accent : 'transparent',
                        }}
                      >
                        <Text
                          maxFontSizeMultiplier={maxFontSizeMultiplier}
                          style={[
                            type.body,
                            {
                              color: cell.isToday
                                ? palette.accentInk
                                : gone
                                  ? palette.inkMuted
                                  : palette.ink,
                            },
                          ]}
                        >
                          {big}
                        </Text>
                      </View>
                      <Text
                        maxFontSizeMultiplier={maxFontSizeMultiplier}
                        style={[type.caption, { color: palette.inkMuted, fontSize: 11 }]}
                      >
                        {small}
                      </Text>
                      {occ.length > 0 ||
                      purdue.length > 0 ||
                      msa.length > 0 ||
                      ours.length > 0 ||
                      hasSchool ? (
                        <View
                          style={{
                            position: 'absolute',
                            bottom: 3,
                            left: 0,
                            right: 0,
                            flexDirection: 'row',
                            justifyContent: 'center',
                            opacity: gone ? 0.5 : 1,
                          }}
                        >
                          {occ.length > 0 ? dot(`dot-occasion-${cell.date}`, palette.accent) : null}
                          {ours.length > 0 || hasSchool
                            ? dot(`dot-isgl-${cell.date}`, iColor)
                            : null}
                          {purdue.length > 0 ? dot(`dot-purdue-${cell.date}`, pColor) : null}
                          {msa.length > 0 ? dot(`dot-msa-${cell.date}`, mColor) : null}
                        </View>
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>
        </View>

        {selectedCell ? (
          <View
            testID="day-panel"
            onLayout={(e) => {
              panelTop.current = e.nativeEvent.layout.y;
              if (justOpened.current) reveal();
              justOpened.current = false;
            }}
            style={{ marginTop: 16, gap: 8 }}
          >
            <Glass strong style={{ marginHorizontal: 16, padding: 16 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                {roundButton('Previous day', '\u2039', () =>
                  goToDay(addLocalDays(selectedCell.date, -1)),
                )}
                <View accessibilityLiveRegion="polite" style={{ flex: 1, alignItems: 'center' }}>
                  <Text
                    accessibilityRole="header"
                    style={[type.headline, { color: palette.ink, textAlign: 'center' }]}
                  >
                    {formatDateHeading(selectedCell.date)}
                  </Text>
                  <Text style={[type.callout, { color: palette.accent }]}>
                    {`${selectedCell.hijri.day} ${selectedCell.hijri.monthName} ${selectedCell.hijri.year}`}
                    {selectedCell.hijri.source === 'calculated' ? (
                      <Text style={[type.caption, { color: palette.inkMuted }]}>
                        {' \u00b7 calculated'}
                      </Text>
                    ) : null}
                  </Text>
                </View>
                {roundButton('Next day', '\u203A', () =>
                  goToDay(addLocalDays(selectedCell.date, 1)),
                )}
              </View>
              {selectedSchool ||
              selectedOccasions.length +
                selectedPurdue.length +
                selectedIsgl.length +
                selectedMsa.length >
                0 ? (
                <View style={{ marginTop: 8 }}>
                  {selectedOccasions.map((o) => occasionRow(o, false))}
                  {selectedSchool ? schoolRow(selectedCell.date, false) : null}
                  {selectedIsgl.map((e) => isglRow(e, false))}
                  {selectedPurdue.map((e) => purdueRow(e, false))}
                  {selectedMsa.map((e) => msaRow(e, false))}
                </View>
              ) : null}
            </Glass>
            <DayTimes date={selectedCell.date} now={now} />
          </View>
        ) : null}

        <View testID="month-agenda" style={[sheet, { paddingHorizontal: 16 }]}>
          <View testID="occasion-list" style={{ paddingVertical: 16 }}>
            {sectionHeader('Islamic occasions', palette.accent)}
            {occasions.length === 0
              ? note('No occasions this month')
              : occasions.map((o) => occasionRow(o, true))}
          </View>

          <View testID="isgl-list" style={divided}>
            {sectionHeader('ISGL events', iColor)}
            {isglAgenda.map(({ date, event }) =>
              event ? isglRow(event, true) : schoolRow(date, true),
            )}
            {schoolDates.length > 0
              ? note('Sunday School times can change in Ramadan and when the clocks change.')
              : null}
            {isgl.status === 'loading'
              ? note('Loading ISGL events\u2026')
              : isgl.status === 'unavailable'
                ? note('ISGL events could not be loaded.')
                : isglAgenda.length === 0
                  ? note('No ISGL events this month')
                  : null}
          </View>

          <View testID="msa-list" style={divided}>
            {sectionHeader('MSA events', mColor)}
            {msaStatus === 'loading'
              ? note('Loading MSA events…')
              : msaStatus === 'unavailable'
                ? note('MSA events could not be loaded here.')
                : msaEvents.length === 0
                  ? note('No MSA events this month')
                  : msaEvents.map((e) => msaRow(e, true))}
            <Text style={[type.caption, { color: palette.inkMuted, marginTop: 6 }]}>
              From the Purdue Muslim Student Association on BoilerLink.
            </Text>
            <Pressable
              accessibilityRole="link"
              accessibilityLabel="All MSA events on BoilerLink"
              onPress={() => Linking.openURL(MSA.pageUrl).catch(() => undefined)}
              style={{ minHeight: 44, justifyContent: 'center' }}
            >
              <Text style={[type.callout, { color: palette.accent }]}>
                See all MSA events on BoilerLink
              </Text>
            </Pressable>
          </View>

          <View testID="purdue-list" style={divided}>
            {sectionHeader('Purdue calendar', pColor)}
            {purdueEvents.length === 0
              ? note('No Purdue dates this month')
              : purdueEvents.map((e) => purdueRow(e, true))}
            <Text style={[type.caption, { color: palette.inkMuted, marginTop: 6 }]}>
              {PURDUE_CALENDAR.note}
            </Text>
            <Pressable
              accessibilityRole="link"
              accessibilityLabel="Purdue Registrar academic calendar"
              onPress={() => Linking.openURL(PURDUE_CALENDAR.sourceUrl).catch(() => undefined)}
              style={{ minHeight: 44, justifyContent: 'center' }}
            >
              <Text style={[type.callout, { color: palette.accent }]}>
                Check the Purdue Registrar calendar
              </Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </ScreenBackground>
  );
}
