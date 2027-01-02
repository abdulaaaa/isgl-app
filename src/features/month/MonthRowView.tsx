import { Text, View } from 'react-native';

import { DUE_TO_SCHOOL } from '../../../shared/school';
import { Expand } from '../../ui/motion/Expand';
import { Press } from '../../ui/motion/Press';
import { fontFamily, maxFontSizeMultiplier, timeText, useTheme } from '../../ui/theme';
import { DayOccasions, DayTimes } from '../day/DayTimes';
import {
  formatCellTime,
  PRAYER_LABEL,
  rowA11yLabel,
  weekdayName,
  type AthanKey,
  type MonthRow,
  type MonthView,
} from './table';

export type Columns = readonly AthanKey[];

/**
 * Column shares. Dhuhr has the widest times (12:49) and Maghrib the widest heading, so an even
 * split runs them into their neighbours on a phone.
 */
export const COLUMN_FLEX: Record<AthanKey, number> = {
  fajr: 0.85,
  sunrise: 1,
  dhuhr: 1.15,
  asr: 0.95,
  maghrib: 1.1,
  isha: 0.95,
};

/**
 * Rows are inset from the sheet, so that a highlighted one is a soft rounded block, as in the
 * calendar. The headings are padded by the sum of both, so the columns line up.
 */
export type RowSpace = { inset: number; padding: number };

export function MonthRowView({
  row,
  view,
  columns,
  expanded,
  onToggle,
  now,
  cellSize = 16,
  space = { inset: 6, padding: 8 },
  divided = false,
  stacked: large = false,
}: {
  row: MonthRow;
  view: MonthView;
  columns: Columns;
  expanded: boolean;
  onToggle: () => void;
  now: Date;
  /** Font size of the times, by how much room the window has. */
  cellSize?: number;
  space?: RowSpace;
  /** A faint line above, which a row next to a highlighted one does without. */
  divided?: boolean;
  /** For large text: the times under the date, three across and each with its name. */
  stacked?: boolean;
}) {
  const { palette, type, tokens } = useTheme();
  const muted = palette.inkMuted;
  const ink = row.isPast ? palette.inkMuted : palette.ink;

  const cell = (key: AthanKey) => {
    const athan = row.athan[key];
    const iqamah = key === 'sunrise' ? null : row.iqamah[key];
    const changed = view !== 'athan' && key !== 'sunrise' && row.iqamahChanged.includes(key);
    const showAthan = view !== 'iqamah';
    const showIqamah = view !== 'athan' && key !== 'sunrise';
    const stacked = view === 'both' && showIqamah;
    const base = [
      type.callout,
      timeText,
      { textAlign: large ? ('left' as const) : ('right' as const) },
      { fontSize: cellSize, lineHeight: cellSize + 5 },
      row.isToday ? { fontFamily: fontFamily.semibold } : null,
    ];
    return (
      <View
        key={key}
        style={large ? { width: '33.33%' } : { flex: COLUMN_FLEX[key], alignItems: 'flex-end' }}
      >
        {large ? (
          <Text
            maxFontSizeMultiplier={maxFontSizeMultiplier}
            style={[type.caption, { fontSize: 13, lineHeight: 18, color: muted }]}
          >
            {PRAYER_LABEL[key]}
          </Text>
        ) : null}
        {showAthan ? (
          <Text
            testID={`cell-${row.date}-${key}-athan`}
            maxFontSizeMultiplier={maxFontSizeMultiplier}
            style={[
              ...base,
              stacked ? { fontSize: cellSize - 3, lineHeight: cellSize } : null,
              // Sunrise is not a prayer, so it sits back from the ones that are.
              { color: stacked || key === 'sunrise' ? muted : ink },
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
        // Fridays are banded, which marks off the weeks when running down a column.
        backgroundColor: row.isToday
          ? `${palette.accent}22`
          : row.isFriday
            ? palette.surfaceMuted
            : 'transparent',
        marginHorizontal: space.inset,
        marginVertical: 1,
        borderRadius: tokens.radii.md,
      }}
    >
      {divided ? (
        <View
          testID={`divider-${row.date}`}
          style={{
            position: 'absolute',
            top: -1,
            left: space.padding,
            right: space.padding,
            height: tokens.hairline,
            backgroundColor: palette.hairline,
          }}
        />
      ) : null}
      <Press
        sink={0.98}
        accessibilityRole="button"
        accessibilityLabel={rowA11yLabel(row, view)}
        accessibilityState={{ expanded }}
        aria-expanded={expanded}
        onPress={onToggle}
        style={{
          justifyContent: 'center',
          paddingHorizontal: space.padding,
          minHeight: view === 'both' ? 62 : 56,
          paddingVertical: 9,
        }}
      >
        <View style={large ? { gap: 8 } : { flexDirection: 'row', alignItems: 'center' }}>
          <View
            style={large ? { flexDirection: 'row', alignItems: 'baseline', gap: 8 } : { width: 56 }}
          >
            <Text
              testID={row.isToday ? 'today-date' : undefined}
              maxFontSizeMultiplier={maxFontSizeMultiplier}
              style={[
                type.callout,
                { fontSize: 16, lineHeight: 21, fontFamily: fontFamily.semibold },
                { color: row.isToday ? palette.accent : ink },
              ]}
            >
              {large ? weekdayName(row.date) : weekdayName(row.date).slice(0, 2)}
              <Text style={timeText}>{` ${row.dayOfMonth}`}</Text>
            </Text>
            <Text
              maxFontSizeMultiplier={maxFontSizeMultiplier}
              style={[type.caption, timeText, { fontSize: 13, lineHeight: 16, color: muted }]}
            >
              {row.hijri.day}
            </Text>
          </View>
          {large ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 8 }}>
              {columns.map(cell)}
            </View>
          ) : (
            columns.map(cell)
          )}
        </View>
        {row.isFriday && row.jumuah.length > 0 ? (
          <Text
            testID={`jumuah-${row.date}`}
            maxFontSizeMultiplier={maxFontSizeMultiplier}
            style={[
              type.caption,
              timeText,
              {
                color: row.isPast ? muted : palette.accent,
                paddingLeft: large ? 0 : 56,
                paddingTop: large ? 8 : 0,
              },
            ]}
          >
            {['Jumu\u2019ah', ...row.jumuah.map((j) => formatCellTime(j.time))].join(' \u00b7 ')}
          </Text>
        ) : null}
        {row.dhuhrForSchool ? (
          <Text
            testID={`school-${row.date}`}
            maxFontSizeMultiplier={maxFontSizeMultiplier}
            style={[
              type.caption,
              timeText,
              {
                color: row.isPast ? muted : palette.accent,
                paddingLeft: large ? 0 : 56,
                paddingTop: large ? 8 : 0,
              },
            ]}
          >
            {`Dhuhr iqamah ${formatCellTime(row.iqamah.dhuhr)} ${DUE_TO_SCHOOL}`}
          </Text>
        ) : null}
      </Press>
      <Expand open={expanded} testID={`day-${row.date}`}>
        <View style={{ paddingBottom: 8 }}>
          <DayOccasions date={row.date} />
          <DayTimes date={row.date} now={now} bare />
        </View>
      </Expand>
    </View>
  );
}
