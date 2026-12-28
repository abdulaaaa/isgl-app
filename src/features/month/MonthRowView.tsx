import { Pressable, Text, View } from 'react-native';

import { fontFamily, maxFontSizeMultiplier, timeText, useTheme } from '../../ui/theme';
import { DayOccasions, DayTimes } from '../day/DayTimes';
import {
  formatCellTime,
  rowA11yLabel,
  weekdayName,
  type AthanKey,
  type MonthRow,
  type MonthView,
} from './table';

export type Columns = readonly AthanKey[];

export function MonthRowView({
  row,
  view,
  columns,
  expanded,
  onToggle,
  now,
}: {
  row: MonthRow;
  view: MonthView;
  columns: Columns;
  expanded: boolean;
  onToggle: () => void;
  now: Date;
}) {
  const { palette, type, tokens } = useTheme();
  const muted = row.isPast ? palette.inkFaint : palette.inkMuted;
  const ink = row.isPast ? palette.inkMuted : palette.ink;

  const cell = (key: AthanKey) => {
    const athan = row.athan[key];
    const iqamah = key === 'sunrise' ? null : row.iqamah[key];
    const changed = view !== 'athan' && key !== 'sunrise' && row.iqamahChanged.includes(key);
    const showAthan = view !== 'iqamah';
    const showIqamah = view !== 'athan' && key !== 'sunrise';
    const stacked = view === 'both' && showIqamah;
    const base = [type.callout, timeText, { textAlign: 'right' as const }];
    return (
      <View key={key} style={{ flex: 1, alignItems: 'flex-end' }}>
        {showAthan ? (
          <Text
            testID={`cell-${row.date}-${key}-athan`}
            maxFontSizeMultiplier={maxFontSizeMultiplier}
            style={[
              ...base,
              stacked ? { fontSize: 11, lineHeight: 14, color: muted } : { color: ink },
            ]}
          >
            {formatCellTime(athan)}
          </Text>
        ) : null}
        {showIqamah ? (
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            {changed ? (
              <View
                testID={`iqamah-change-${row.date}-${key}`}
                style={{
                  width: 5,
                  height: 5,
                  borderRadius: 3,
                  backgroundColor: palette.accent,
                  marginRight: 3,
                }}
              />
            ) : null}
            <Text
              testID={`cell-${row.date}-${key}-iqamah`}
              maxFontSizeMultiplier={maxFontSizeMultiplier}
              style={[
                ...base,
                { color: ink },
                stacked ? { fontFamily: fontFamily.semibold } : null,
              ]}
            >
              {formatCellTime(iqamah)}
            </Text>
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <View
      testID={`row-${row.date}`}
      style={{
        backgroundColor: row.isToday ? `${palette.accent}22` : 'transparent',
        borderBottomWidth: tokens.hairline,
        borderBottomColor: palette.glassBorder,
      }}
    >
      {row.isToday ? (
        <View
          testID="today-row"
          accessibilityLabel="Today"
          style={{
            position: 'absolute',
            left: 6,
            top: 10,
            bottom: 10,
            width: 3,
            borderRadius: 2,
            backgroundColor: palette.accent,
          }}
        />
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={rowA11yLabel(row, view)}
        accessibilityState={{ expanded }}
        aria-expanded={expanded}
        onPress={onToggle}
        style={{
          justifyContent: 'center',
          paddingHorizontal: 16,
          minHeight: view === 'both' ? 56 : 48,
          paddingVertical: 6,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ width: 56 }}>
            <Text
              maxFontSizeMultiplier={maxFontSizeMultiplier}
              style={[type.callout, { color: ink, fontFamily: fontFamily.semibold }]}
            >
              {weekdayName(row.date).slice(0, 2)}
              <Text style={timeText}>{` ${row.dayOfMonth}`}</Text>
            </Text>
            <Text
              maxFontSizeMultiplier={maxFontSizeMultiplier}
              style={[
                type.caption,
                timeText,
                { fontSize: 11, lineHeight: 14, color: palette.accent },
              ]}
            >
              {row.hijri.day}
            </Text>
          </View>
          {columns.map(cell)}
        </View>
        {row.isFriday && row.jumuah.length > 0 ? (
          <Text
            testID={`jumuah-${row.date}`}
            style={[type.caption, timeText, { color: palette.accent, paddingLeft: 56 }]}
          >
            {['Jumu\u2019ah', ...row.jumuah.map((j) => formatCellTime(j.time))].join(' \u00b7 ')}
          </Text>
        ) : null}
      </Pressable>
      {expanded ? (
        <View testID={`day-${row.date}`} style={{ paddingBottom: 8 }}>
          <DayOccasions date={row.date} />
          <DayTimes date={row.date} now={now} bare />
        </View>
      ) : null}
    </View>
  );
}
