// A month of days to choose from: one day, or the start and end of a visit.
import { useState } from 'react';
import { Text, View } from 'react-native';

import { addLocalDays, addMonths, weekdayOf } from '../../domain/time';
import { Glass } from '../../ui/Glass';
import { fontFamily, tokens, useTheme } from '../../ui/theme';
import {
  buildGregorianMonth,
  GREGORIAN_MONTHS,
  gregorianMonthTitle,
  WEEKDAY_LETTERS,
  WEEKDAY_NAMES,
} from '../calendar/grid';
import { canPick, MAX_DAYS_AHEAD, MAX_VISIT_DAYS, pick, type Range } from './range';
import { Press } from '../../ui/motion/Press';

const longDate = (date: string) => {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return `${WEEKDAY_NAMES[weekdayOf(date)]}, ${GREGORIAN_MONTHS[m - 1]} ${d}, ${y}`;
};

export function RangeCalendar({
  today,
  range,
  onChange,
}: {
  today: string;
  range: Range;
  onChange: (range: Range) => void;
}) {
  return (
    <DayCalendar
      today={today}
      last={addLocalDays(today, MAX_DAYS_AHEAD + MAX_VISIT_DAYS - 1)}
      range={range}
      canPick={(date) => canPick(range, date, today)}
      onPick={(date) => onChange(pick(range, date, today))}
    />
  );
}

export function DayCalendar({
  today,
  from = today,
  last: lastDate,
  range,
  single = false,
  canPick,
  onPick,
  notesFor,
  onMonth,
}: {
  today: string;
  /** The earliest date worth showing: today, unless said. */
  from?: string;
  /** The latest date worth showing. */
  last: string;
  range: Range;
  /** One day is chosen, so it isn't called the first or last. */
  single?: boolean;
  canPick: (date: string) => boolean;
  onPick: (date: string) => void;
  /** What to read out for a day that has something on it, which also gets a dot. */
  notesFor?: (date: string) => string | null;
  onMonth?: (month: string) => void;
}) {
  const { palette, type } = useTheme();
  const first = from.slice(0, 7);
  const last = lastDate.slice(0, 7);
  const [month, setMonth] = useState((range.start ?? today).slice(0, 7));

  const arrow = (label: string, glyph: string, enabled: boolean, delta: number) => (
    <Press
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !enabled }}
      disabled={!enabled}
      onPress={() => {
        setMonth(addMonths(month, delta));
        onMonth?.(addMonths(month, delta));
      }}
      style={{
        width: tokens.minTouchTarget,
        height: tokens.minTouchTarget,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: enabled ? 1 : 0.35,
      }}
    >
      <Text style={{ fontSize: 28, lineHeight: 30, color: palette.accent }}>{glyph}</Text>
    </Press>
  );

  return (
    // Almost edge to edge, so that seven days of 44 px fit a 320 px screen.
    <Glass style={{ marginHorizontal: 4, paddingVertical: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {arrow('Previous month', '\u2039', month > first, -1)}
        <Text
          accessibilityRole="header"
          accessibilityLiveRegion="polite"
          style={[type.headline, { flex: 1, textAlign: 'center', color: palette.ink }]}
        >
          {gregorianMonthTitle(month)}
        </Text>
        {arrow('Next month', '\u203A', month < last, 1)}
      </View>
      <View style={{ flexDirection: 'row' }} aria-hidden>
        {WEEKDAY_LETTERS.map((letter, i) => (
          <Text
            key={i}
            style={[type.caption, { flex: 1, textAlign: 'center', color: palette.inkMuted }]}
          >
            {letter}
          </Text>
        ))}
      </View>
      {buildGregorianMonth(month, 0).map((week) => (
        <View key={week[0]!.date} style={{ flexDirection: 'row' }}>
          {week.map(({ date, gDay, inMonth }) => {
            if (!inMonth) return <View key={date} style={{ flex: 1 }} />;
            const isStart = date === range.start;
            const isEnd = date === range.end;
            const end = isStart || isEnd;
            const selected = end || (!!range.end && date > range.start! && date < range.end);
            const enabled = canPick(date);
            const note = notesFor?.(date);
            const notes = [
              longDate(date),
              ...(date === today ? ['today'] : []),
              ...(isStart && !single ? ['first day'] : []),
              ...(isEnd && !single ? ['last day'] : []),
              ...(note ? [note] : []),
            ];
            return (
              <Press
                key={date}
                accessibilityRole="button"
                accessibilityLabel={notes.join(', ')}
                accessibilityState={{ selected, disabled: !enabled }}
                aria-pressed={selected}
                disabled={!enabled}
                onPress={() => onPick(date)}
                style={{
                  flex: 1,
                  minHeight: tokens.minTouchTarget,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: tokens.radii.sm,
                  borderWidth: selected || date === today ? 2 : 0,
                  borderColor: selected ? palette.accent : palette.inkFaint,
                  backgroundColor: end ? palette.accent : 'transparent',
                  opacity: enabled || selected ? 1 : 0.35,
                }}
              >
                <Text
                  style={[
                    type.body,
                    { color: end ? palette.accentInk : palette.ink },
                    selected ? { fontFamily: fontFamily.semibold } : null,
                  ]}
                >
                  {gDay}
                </Text>
                {note ? (
                  <View
                    style={{
                      position: 'absolute',
                      bottom: 4,
                      width: 6,
                      height: 6,
                      borderRadius: 3,
                      backgroundColor: end ? palette.accentInk : palette.accent,
                    }}
                  />
                ) : null}
              </Press>
            );
          })}
        </View>
      ))}
    </Glass>
  );
}
