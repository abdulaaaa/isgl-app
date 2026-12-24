import { Pressable, Text, View } from 'react-native';

import { fontFamily, maxFontSizeMultiplier, timeText, useTheme } from '../../ui/theme';
import {
  a11yTime,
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
  onToggleJumuah,
  onOpen,
}: {
  row: MonthRow;
  view: MonthView;
  columns: Columns;
  expanded: boolean;
  onToggleJumuah: () => void;
  onOpen: () => void;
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
        accessibilityHint="Opens day details"
        onPress={onOpen}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 16,
          minHeight: view === 'both' ? 56 : 48,
          paddingVertical: 6,
        }}
      >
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
      </Pressable>
      {row.isFriday && row.jumuah.length > 0 ? (
        <View style={{ paddingLeft: 72, paddingRight: 16 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Jumu\u2019ah congregations`}
            accessibilityState={{ expanded }}
            onPress={onToggleJumuah}
            style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}
          >
            <Text style={[type.caption, { color: palette.accent }]}>
              {`Jumu\u2019ah ${expanded ? '\u25B4' : '\u25BE'}`}
            </Text>
          </Pressable>
          {expanded ? (
            <View testID={`jumuah-${row.date}`} style={{ paddingBottom: 10, gap: 4 }}>
              {row.jumuah.map((j) => (
                <View
                  key={`${j.label}-${j.time}`}
                  accessible
                  accessibilityLabel={`${j.label} ${a11yTime(j.time)}`}
                  style={{ flexDirection: 'row', justifyContent: 'space-between' }}
                >
                  <Text style={[type.caption, { color: palette.ink }]}>{j.label}</Text>
                  <Text style={[type.caption, timeText, { color: palette.ink }]}>
                    {formatCellTime(j.time)}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
