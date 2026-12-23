import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MASJID } from '../../config/masjid';
import { useMonthSchedule } from '../../data/useMonthSchedule';
import { HIJRI_MONTHS, hijriToGregorian } from '../../domain/hijri';
import { occasionsBetween, type DatedOccasion } from '../../domain/occasions';
import { localDateOf, monthOf } from '../../domain/time';
import { useNow } from '../../hooks/useNow';
import { useSettings } from '../../state/settings';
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

const occasionDate = (date: string) => {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return `${d} ${GREGORIAN_MONTHS[m - 1]} ${y}`;
};

export function CalendarScreen({ now: nowProp }: { now?: Date }) {
  const { palette, type } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const clock = useNow(60_000);
  const now = nowProp ?? clock;
  const todayDate = localDateOf(now, MASJID.timeZone);
  const offset = useSettings((s) => s.hijriOffsetDays);

  const [mode, setMode] = useState<Mode>('gregorian');
  const [anchor, setAnchor] = useState(todayDate);
  const [selected, setSelected] = useState<string | null>(null);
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

  const openDay = (date: string) => router.push(`/day/${date}`);

  const onCellPress = (cell: CalendarCell) => {
    if (selected === cell.date) openDay(cell.date);
    else setSelected(cell.date);
  };

  const roundButton = (label: string, glyph: string, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
    >
      <Text style={{ fontSize: 28, color: palette.ink, lineHeight: 32 }}>{glyph}</Text>
    </Pressable>
  );

  const selectedCell = selected ? cells.find((c) => c.date === selected) : undefined;
  const selectedOccasions = selected ? (byDate.get(selected) ?? []) : [];

  const occasionRow = (o: DatedOccasion, showDate: boolean) => (
    <View key={`${o.id}-${o.date}`} style={{ paddingVertical: 4 }}>
      <Text style={[type.body, { color: palette.ink }]}>{o.name}</Text>
      <Text style={[type.caption, { color: palette.inkMuted }]}>
        {showDate ? `${occasionDate(o.date)} \u00B7 ` : ''}
        {o.status}
      </Text>
    </View>
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.background }}
      contentContainerStyle={{
        paddingHorizontal: 16,
        paddingTop: insets.top + 8,
        paddingBottom: insets.bottom + 24,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Choose month and year"
          accessibilityState={{ expanded: pickerOpen }}
          onPress={openPicker}
          style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}
        >
          <Text style={[type.title, { color: palette.ink }]}>{title}</Text>
          {subtitle ? (
            <Text style={[type.callout, { color: palette.accent }]}>{subtitle}</Text>
          ) : null}
          {mode === 'hijri' ? (
            <Text style={[type.caption, { color: palette.inkMuted }]}>
              Month start calculated (Umm al-Qura); ISGL may announce it differently
            </Text>
          ) : null}
        </Pressable>
        {!isCurrent ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go to current month"
            onPress={() => {
              setAnchor(todayDate);
              setSelected(null);
            }}
            style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 14 }}
          >
            <Text style={[type.callout, { color: palette.accent }]}>Today</Text>
          </Pressable>
        ) : null}
        {roundButton('Previous month', '\u2039', () => step(-1))}
        {roundButton('Next month', '\u203A', () => step(1))}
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
        {MODES.map((v) => {
          const sel = v.key === mode;
          return (
            <Pressable
              key={v.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: sel }}
              onPress={() => changeMode(v.key)}
              style={{
                flex: 1,
                minHeight: 44,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 10,
                backgroundColor: sel ? palette.surface : 'transparent',
              }}
            >
              <Text
                style={[
                  type.callout,
                  { color: sel ? palette.ink : palette.inkMuted },
                  sel ? { fontFamily: fontFamily.semibold } : null,
                ]}
              >
                {v.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {pickerOpen ? (
        <View
          testID="month-picker"
          style={{
            marginTop: 12,
            padding: 12,
            borderRadius: 12,
            backgroundColor: palette.surface,
          }}
        >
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
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', marginTop: 16 }}>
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
      <View testID="calendar-grid" style={{ borderTopWidth: 1, borderTopColor: palette.hairline }}>
        {weeks.map((week, wi) => (
          <View key={wi} style={{ flexDirection: 'row' }}>
            {week.map((cell) => {
              if (!cell.inMonth) return <View key={cell.date} style={{ flex: 1, height: 56 }} />;
              const occ = byDate.get(cell.date) ?? [];
              const big = mode === 'gregorian' ? cell.gDay : cell.hijri.day;
              const small = mode === 'gregorian' ? cell.hijri.day : cell.gDay;
              const isSel = selected === cell.date;
              return (
                <Pressable
                  key={cell.date}
                  testID={`cell-${cell.date}`}
                  accessibilityRole="button"
                  accessibilityLabel={cellA11yLabel(cell, occ.length)}
                  accessibilityState={{ selected: isSel }}
                  onPress={() => onCellPress(cell)}
                  style={{
                    flex: 1,
                    height: 56,
                    minWidth: 44,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: 10,
                    borderWidth: cell.isToday ? 2 : 0,
                    borderColor: palette.focusRing,
                    backgroundColor: isSel ? palette.surfaceMuted : 'transparent',
                  }}
                >
                  <Text
                    maxFontSizeMultiplier={maxFontSizeMultiplier}
                    style={[type.body, { color: palette.ink }]}
                  >
                    {big}
                  </Text>
                  <Text
                    maxFontSizeMultiplier={maxFontSizeMultiplier}
                    style={[type.caption, { color: palette.accent, fontSize: 11 }]}
                  >
                    {small}
                  </Text>
                  {occ.length > 0 ? (
                    <View
                      testID={`dot-${cell.date}`}
                      style={{
                        position: 'absolute',
                        top: 4,
                        right: 6,
                        width: 6,
                        height: 6,
                        borderRadius: 3,
                        backgroundColor: palette.accent,
                      }}
                    />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>

      {selectedCell ? (
        <View
          testID="day-panel"
          style={{
            marginTop: 16,
            padding: 12,
            borderRadius: 12,
            backgroundColor: palette.surface,
          }}
        >
          <Text style={[type.headline, { color: palette.ink }]}>
            {`${WEEKDAY_NAMES[new Date(`${selectedCell.date}T00:00:00Z`).getUTCDay()]}, ${occasionDate(selectedCell.date)}`}
          </Text>
          <Text style={[type.callout, { color: palette.accent }]}>
            {`${selectedCell.hijri.day} ${selectedCell.hijri.monthName} ${selectedCell.hijri.year}`}
          </Text>
          {selectedOccasions.length === 0 ? (
            <Text style={[type.caption, { color: palette.inkMuted, marginTop: 6 }]}>
              No occasions
            </Text>
          ) : (
            <View style={{ marginTop: 6 }}>
              {selectedOccasions.map((o) => occasionRow(o, false))}
            </View>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open day"
            onPress={() => openDay(selectedCell.date)}
            style={{
              marginTop: 10,
              minHeight: 44,
              borderRadius: 10,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: palette.accent,
            }}
          >
            <Text style={[type.callout, { color: palette.accentInk }]}>Open day</Text>
          </Pressable>
        </View>
      ) : null}

      <View testID="occasion-list" style={{ marginTop: 20 }}>
        <Text accessibilityRole="header" style={[type.headline, { color: palette.ink }]}>
          Upcoming in this month
        </Text>
        {occasions.length === 0 ? (
          <Text style={[type.caption, { color: palette.inkMuted, marginTop: 4 }]}>
            No occasions this month
          </Text>
        ) : (
          occasions.map((o) => occasionRow(o, true))
        )}
      </View>
    </ScrollView>
  );
}
