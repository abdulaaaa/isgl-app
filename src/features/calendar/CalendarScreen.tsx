import { useMemo, useRef, useState, type ReactNode } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Linking,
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
import { ArrowButton } from '../../ui/ArrowButton';
import { Chevron } from '../../ui/Chevron';
import { Expand } from '../../ui/motion/Expand';
import { Press } from '../../ui/motion/Press';
import { SlideIn } from '../../ui/motion/SlideIn';
import { EXPAND_MS } from '../../ui/motion/speed';
import { useLast } from '../../ui/motion/useLinger';
import { Switcher } from '../../ui/Switcher';
import { TopBar } from '../../ui/TopBar';
import { MonthLink } from '../month/MonthLink';
import { DateSwitcher } from '../today/components/DateSwitcher';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { useTabBarClearance } from '../../ui/tabs';
import { DayTimes } from '../day/DayTimes';
import { formatTime } from '../today/viewModel';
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

const CELL_HEIGHT = 66;

/** Dates that fewer people come for, closed until asked for. */
function DropSection({
  title,
  count,
  testID,
  children,
}: {
  title: string;
  count: number;
  testID: string;
  children: ReactNode;
}) {
  const { palette, type, tokens } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View
      testID={testID}
      style={{ borderTopWidth: tokens.hairline, borderTopColor: palette.hairline }}
    >
      <Press
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityState={{ expanded: open }}
        aria-expanded={open}
        onPress={() => setOpen(!open)}
        sink={0.98}
        style={{ minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 8 }}
      >
        <Text style={[type.headline, { flex: 1, color: palette.ink }]}>{title}</Text>
        {count > 0 ? <Text style={[type.body, { color: palette.inkMuted }]}>{count}</Text> : null}
        <Chevron open={open} />
      </Press>
      <Expand open={open}>
        <View style={{ paddingBottom: 16 }}>{children}</View>
      </Expand>
    </View>
  );
}

/** How much of a day's times to bring into view when one is chosen. */
const PEEK = 380;

/** `asked` is the day a link to this page wants open. */
export function CalendarScreen({ now: nowProp, asked }: { now?: Date; asked?: string }) {
  const { palette, type, tokens } = useTheme();
  const clearance = useTabBarClearance();
  const insets = useSafeAreaInsets();
  const clock = useNow(60_000);
  const now = nowProp ?? clock;
  const todayDate = localDateOf(now, MASJID.timeZone);
  const offset = useSettings((s) => s.hijriOffsetDays);

  const [mode, setMode] = useState<Mode>('gregorian');
  const [anchor, setAnchor] = useState(asked ?? todayDate);
  const [selected, setSelected] = useState<string | null>(asked ?? null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(0);
  const [turned, setTurned] = useState<-1 | 0 | 1>(0);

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

  const isgl = useIsglEvents();
  const isglEvents = useMemo(() => {
    const first = cells[0]?.date ?? '';
    const last = cells[cells.length - 1]?.date ?? '';
    return isgl.events.filter((e) => e.date >= first && e.date <= last);
  }, [cells, isgl.events]);
  const isglOn = (date: string) => isglEvents.filter((e) => e.date === date);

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

  const step = (delta: -1 | 1) => {
    setSelected(null);
    setTurned(delta);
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
    setTurned(0);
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
  const cameWithDay = useRef(asked !== undefined);
  // The panel is always in the page, closed or not, so its place is known before it opens.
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
    // Once it has room to scroll into.
    setTimeout(reveal, EXPAND_MS / 2);
  };

  /** From the open day to the one beside it, which can be in another month. */
  const goToDay = (date: string) => {
    setSelected(date);
    if (cells.some((c) => c.date === date)) return;
    setTurned(date > anchor ? 1 : -1);
    setAnchor(date);
  };

  const selectedCell = selected ? cells.find((c) => c.date === selected) : undefined;
  // While the panel closes it still shows the day it was opened for.
  const panel = useLast(selectedCell);
  const selectedOccasions = panel ? (byDate.get(panel.date) ?? []) : [];
  const selectedPurdue = panel ? purdueOn(panel.date) : [];
  const selectedMsa = panel ? msaOn(panel.date) : [];
  const selectedSchool = panel !== undefined && schoolDates.includes(panel.date);
  const selectedIsgl = panel ? isglOn(panel.date) : [];

  // Reading surfaces are solid: on glass, clouds and stars show through the numbers.
  const sheet = {
    marginHorizontal: 16,
    marginTop: 16,
    borderRadius: tokens.radii.lg,
    backgroundColor: palette.surface,
  } as const;

  const sectionHeader = (label: string) => (
    <Text
      accessibilityRole="header"
      style={[type.headline, { color: palette.ink, marginBottom: 4 }]}
    >
      {label}
    </Text>
  );

  const note = (text: string) => (
    <Text style={[type.callout, { color: palette.inkMuted }]}>{text}</Text>
  );

  const divided = {
    paddingVertical: 16,
    borderTopWidth: tokens.hairline,
    borderTopColor: palette.hairline,
  } as const;

  /** The date of a row in a list, over its name. */
  const dateLine = (label: string, past: boolean) => (
    <Text
      style={[
        type.callout,
        { fontFamily: fontFamily.semibold, color: past ? palette.inkMuted : palette.accent },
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
        style={{ paddingVertical: 8 }}
      >
        {showDate ? dateLine(shortRangeLabel(e.start, e.end), past) : null}
        <View>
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
      <Press
        key={e.id}
        testID={showDate ? `msa-row-${e.id}${past ? '-past' : ''}` : `msa-day-row-${e.id}`}
        accessibilityRole="link"
        accessibilityLabel={`${e.name}, ${showDate ? shortRangeLabel(e.startDate, e.endDate) + ', ' : ''}${details}. Opens on BoilerLink.`}
        onPress={() => Linking.openURL(e.url).catch(() => undefined)}
        style={{ paddingVertical: 8, minHeight: 44 }}
      >
        {showDate ? dateLine(shortRangeLabel(e.startDate, e.endDate), past) : null}
        <View>
          <Text style={[type.body, { color: past ? palette.inkMuted : palette.ink }]}>
            {e.name}
          </Text>
          <Text style={[type.callout, { color: palette.inkMuted }]}>{details}</Text>
        </View>
      </Press>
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
        style={{ paddingVertical: 8 }}
      >
        {showDate ? dateLine(shortRangeLabel(e.date, e.date), past) : null}
        <View>
          <Text style={[type.body, { color: past ? palette.inkMuted : palette.ink }]}>
            {e.title}
          </Text>
          <Text style={[type.callout, { color: palette.inkMuted }]}>{details}</Text>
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
        style={{ paddingVertical: 8 }}
      >
        {showDate ? dateLine(shortRangeLabel(date, date), past) : null}
        <View>
          <Text style={[type.body, { color: past ? palette.inkMuted : palette.ink }]}>
            Sunday School
          </Text>
          {details ? (
            <Text style={[type.callout, { color: palette.inkMuted }]}>{details}</Text>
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
        style={{ paddingVertical: 8 }}
      >
        {showDate ? dateLine(shortRangeLabel(o.date, o.date), past) : null}
        <View>
          <Text style={[type.body, { color: past ? palette.inkMuted : palette.ink }]}>
            {o.name}
          </Text>
          <Text style={[type.callout, { color: palette.inkMuted }]}>{o.status}</Text>
          {showDate ? null : (
            <Text style={[type.callout, { color: palette.inkMuted }]}>{o.description}</Text>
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
        <View
          style={{
            paddingTop: insets.top + tokens.spacing[3],
            paddingHorizontal: tokens.spacing[4],
            gap: tokens.spacing[4],
          }}
        >
          <TopBar />
          <Switcher
            title={title}
            details={[subtitle]}
            previous={{ label: 'Previous month', onPress: () => step(-1) }}
            next={{ label: 'Next month', onPress: () => step(1) }}
            choose={{ label: 'Choose month and year', open: pickerOpen, onPress: openPicker }}
            back={
              isCurrent
                ? null
                : {
                    label: 'Back to this month',
                    onPress: () => {
                      setTurned(anchor > todayDate ? -1 : 1);
                      setAnchor(todayDate);
                      setSelected(null);
                    },
                  }
            }
          />
        </View>

        <Expand open={pickerOpen}>
          <Glass testID="month-picker" style={{ marginHorizontal: 16, marginTop: 12, padding: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
              <ArrowButton
                to="left"
                label="Previous year"
                onPress={() => setPickerYear((y) => y - 1)}
              />
              <Text
                accessibilityLiveRegion="polite"
                style={[type.title, { color: palette.ink, minWidth: 112, textAlign: 'center' }]}
              >
                {pickerYear}
              </Text>
              <ArrowButton
                to="right"
                label="Next year"
                onPress={() => setPickerYear((y) => y + 1)}
              />
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 }}>
              {(mode === 'gregorian' ? GREGORIAN_MONTHS : HIJRI_MONTHS).map((name, i) => (
                <Press
                  key={name}
                  accessibilityRole="button"
                  accessibilityLabel={`${name} ${pickerYear}`}
                  onPress={() => pick(i)}
                  style={{
                    // Hijri names are long.
                    width: mode === 'gregorian' ? '33.33%' : '50%',
                    minHeight: 52,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text
                    style={[type.body, { color: palette.ink }]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  >
                    {name}
                  </Text>
                </Press>
              ))}
            </View>
          </Glass>
        </Expand>

        <View style={{ paddingHorizontal: 16, paddingTop: 16, gap: 6 }}>
          <SegmentedControl options={MODES} value={mode} onChange={changeMode} />
          {mode === 'hijri' ? (
            <Text style={[type.caption, { color: palette.ink }]}>
              Month start calculated (Umm al-Qura); ISGL may announce it differently
            </Text>
          ) : null}
        </View>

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
          <SlideIn id={title} direction={turned}>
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
                      return <View key={cell.date} style={{ flex: 1, height: CELL_HEIGHT }} />;
                    const occ = byDate.get(cell.date) ?? [];
                    const purdue = purdueOn(cell.date);
                    const msa = msaOn(cell.date);
                    const ours = isglOn(cell.date);
                    const extras = [
                      ...(schoolDates.includes(cell.date) ? ['ISGL: Sunday School'] : []),
                      ...ours.map((e) => `ISGL: ${e.title}`),
                      ...purdue.map((e) => `Purdue: ${e.name}`),
                      ...msa.map((e) => `MSA: ${e.name}`),
                    ];
                    const big = mode === 'gregorian' ? cell.gDay : cell.hijri.day;
                    const small = mode === 'gregorian' ? cell.hijri.day : cell.gDay;
                    const isSel = selected === cell.date;
                    const gone = cell.date < todayDate;
                    return (
                      <Press
                        key={cell.date}
                        testID={`cell-${cell.date}`}
                        accessibilityRole="button"
                        accessibilityLabel={cellA11yLabel(cell, occ.length, extras)}
                        accessibilityState={{ selected: isSel }}
                        onPress={() => onCellPress(cell)}
                        style={{
                          flex: 1,
                          height: CELL_HEIGHT,
                          paddingBottom: 9,
                          alignItems: 'center',
                          justifyContent: 'center',
                          borderRadius: tokens.radii.sm,
                          backgroundColor: isSel ? palette.surfaceMuted : 'transparent',
                        }}
                      >
                        <View
                          testID={cell.isToday ? `today-${cell.date}` : undefined}
                          style={{
                            width: 36,
                            height: 34,
                            borderRadius: 17,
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
                                fontSize: 20,
                                fontFamily: fontFamily.semibold,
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
                          style={[
                            type.caption,
                            { color: palette.inkMuted, fontSize: 13, lineHeight: 16 },
                          ]}
                        >
                          {small}
                        </Text>
                        {occ.length + extras.length > 0 ? (
                          <View
                            testID={`dot-${cell.date}`}
                            style={{
                              position: 'absolute',
                              bottom: 3,
                              width: 7,
                              height: 7,
                              borderRadius: 3.5,
                              backgroundColor: palette.accent,
                              opacity: gone ? 0.5 : 1,
                            }}
                          />
                        ) : null}
                      </Press>
                    );
                  })}
                </View>
              ))}
            </View>
          </SlideIn>
        </View>

        <View
          onLayout={(e) => {
            panelTop.current = e.nativeEvent.layout.y;
            if (cameWithDay.current) setTimeout(reveal, EXPAND_MS);
            cameWithDay.current = false;
          }}
        >
          <Expand open={selectedCell !== undefined} testID="day-panel">
            {panel ? (
              <View style={{ paddingTop: 16, gap: 8 }}>
                <Glass strong style={{ marginHorizontal: 16, padding: 12 }}>
                  <DateSwitcher
                    date={panel.date}
                    hijri={panel.hijri}
                    isToday={panel.isToday}
                    onPrev={() => goToDay(addLocalDays(panel.date, -1))}
                    onNext={() => goToDay(addLocalDays(panel.date, 1))}
                  />
                  {selectedSchool ||
                  selectedOccasions.length +
                    selectedPurdue.length +
                    selectedIsgl.length +
                    selectedMsa.length >
                    0 ? (
                    <View style={{ marginTop: 8, paddingHorizontal: 4 }}>
                      {selectedOccasions.map((o) => occasionRow(o, false))}
                      {selectedSchool ? schoolRow(panel.date, false) : null}
                      {selectedIsgl.map((e) => isglRow(e, false))}
                      {selectedPurdue.map((e) => purdueRow(e, false))}
                      {selectedMsa.map((e) => msaRow(e, false))}
                    </View>
                  ) : null}
                </Glass>
                <DayTimes date={panel.date} now={now} />
              </View>
            ) : null}
          </Expand>
        </View>

        <MonthLink />

        <View testID="month-agenda" style={[sheet, { paddingHorizontal: 16 }]}>
          <View testID="occasion-list" style={{ paddingVertical: 16 }}>
            {sectionHeader('Islamic occasions')}
            {occasions.length === 0
              ? note('No occasions this month')
              : occasions.map((o) => occasionRow(o, true))}
          </View>

          <View testID="isgl-list" style={divided}>
            {sectionHeader('ISGL events')}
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

          <DropSection testID="msa-list" title="MSA events" count={msaEvents.length}>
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
            <Press
              accessibilityRole="link"
              accessibilityLabel="All MSA events on BoilerLink"
              onPress={() => Linking.openURL(MSA.pageUrl).catch(() => undefined)}
              style={{ minHeight: 44, justifyContent: 'center' }}
            >
              <Text style={[type.callout, { color: palette.accent }]}>
                See all MSA events on BoilerLink
              </Text>
            </Press>
          </DropSection>

          <DropSection testID="purdue-list" title="Purdue calendar" count={purdueEvents.length}>
            {purdueEvents.length === 0
              ? note('No Purdue dates this month')
              : purdueEvents.map((e) => purdueRow(e, true))}
            <Text style={[type.caption, { color: palette.inkMuted, marginTop: 6 }]}>
              {PURDUE_CALENDAR.note}
            </Text>
            <Press
              accessibilityRole="link"
              accessibilityLabel="Purdue Registrar academic calendar"
              onPress={() => Linking.openURL(PURDUE_CALENDAR.sourceUrl).catch(() => undefined)}
              style={{ minHeight: 44, justifyContent: 'center' }}
            >
              <Text style={[type.callout, { color: palette.accent }]}>
                Check the Purdue Registrar calendar
              </Text>
            </Press>
          </DropSection>
        </View>
      </ScrollView>
    </ScreenBackground>
  );
}
