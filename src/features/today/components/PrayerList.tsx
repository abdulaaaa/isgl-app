import { useState } from 'react';
import { PixelRatio, Text, useWindowDimensions, View } from 'react-native';

import { Chevron } from '../../../ui/Chevron';
import { Glass } from '../../../ui/Glass';
import { Expand } from '../../../ui/motion/Expand';
import { Press } from '../../../ui/motion/Press';
import { MAX_CONTENT_WIDTH } from '../../../ui/tabs';
import { fontFamily, maxFontSizeMultiplier, timeText, useTheme } from '../../../ui/theme';
import { formatTime, type NightRow, type TodayRow } from '../viewModel';
import { TalkLines } from './TalkLines';

/** Arabic names, shown under the English ones. */
const ARABIC_NAMES: Record<TodayRow['id'] | NightRow['id'], string> = {
  fajr: '\u0627\u0644\u0641\u062c\u0631',
  sunrise: '\u0627\u0644\u0634\u0631\u0648\u0642',
  duha: '\u0627\u0644\u0636\u062d\u0649',
  dhuhr: '\u0627\u0644\u0638\u0647\u0631',
  jumuah: '\u0627\u0644\u062c\u0645\u0639\u0629',
  asr: '\u0627\u0644\u0639\u0635\u0631',
  maghrib: '\u0627\u0644\u0645\u063a\u0631\u0628',
  isha: '\u0627\u0644\u0639\u0634\u0627\u0621',
  midnight: '\u0645\u0646\u062a\u0635\u0641 \u0627\u0644\u0644\u064a\u0644',
  lastThird: '\u0627\u0644\u062b\u0644\u062b \u0627\u0644\u0623\u062e\u064a\u0631',
};

/** Room at the widest time, "12:47 PM", in widths of the font size. */
const TIME_EMS = 4.6;
/** Room for the longest name, "Maghrib", likewise. */
const NAME_EMS = 4.3;

/** The time rail's distance from the card's edge, and the room that it takes up. */
const RAIL_X = 14;
const RAIL_ROOM = 32;

/** Whether a name and two times fit next to each other at this text size. */
export function fitsInColumns(windowWidth: number, nameSize: number, timeSize: number): boolean {
  const room = Math.min(windowWidth, MAX_CONTENT_WIDTH) - 2 * 16 - RAIL_ROOM - 16;
  return room >= NAME_EMS * nameSize + 2 * TIME_EMS * timeSize;
}

function useLayout() {
  const { type } = useTheme();
  const { width } = useWindowDimensions();
  const scale = Math.min(PixelRatio.getFontScale(), maxFontSizeMultiplier);
  const timeSize = type.body.fontSize * scale;
  return {
    columns: fitsInColumns(width, type.headline.fontSize * scale, timeSize),
    column: Math.ceil(TIME_EMS * timeSize),
  };
}

function Badge({ text, accent }: { text: string; accent: boolean }) {
  const { palette, type, tokens } = useTheme();
  const color = accent ? palette.accent : palette.ink;
  return (
    <View
      style={{
        paddingHorizontal: tokens.spacing[2],
        borderRadius: tokens.radii.pill,
        borderWidth: 1,
        borderColor: color,
      }}
    >
      <Text style={[type.caption, { fontFamily: fontFamily.semibold, color }]}>{text}</Text>
    </View>
  );
}

/** How a row's piece of the time rail looks: line above and below its centre, and the "now" dot. */
export type RailPiece = {
  above: 'solid' | 'faint';
  below: 'solid' | 'faint';
  dot: 'none' | 'middle' | 'top';
};

/**
 * The rail down the card's left edge fills to now: solid through every period that has begun,
 * faint after, with a glowing dot in the current prayer. Between two prayers, as before Fajr or
 * during Duha, the dot is above the one to come.
 * Returns null when the day isn't today (no row has a time state), so no rail is drawn.
 */
export function railPieces(rows: TodayRow[]): RailPiece[] | null {
  if (rows.every((r) => r.state === 'none')) return null;
  const anyCurrent = rows.some((r) => r.state === 'current');
  const coming = rows.findIndex((r) => r.state !== 'passed');
  return rows.map((r, i) => {
    if (r.state === 'passed') return { above: 'solid', below: 'solid', dot: 'none' };
    if (r.state === 'current') return { above: 'solid', below: 'faint', dot: 'middle' };
    return { above: 'faint', below: 'faint', dot: !anyCurrent && i === coming ? 'top' : 'none' };
  });
}

const DOT = 10;

function Rail({ piece }: { piece: RailPiece }) {
  const { palette } = useTheme();
  // The faint part uses the muted ink at low opacity so it shows on light and dark glass alike.
  const color = (k: 'solid' | 'faint') => (k === 'solid' ? palette.ink : palette.inkMuted);
  const line = { position: 'absolute' as const, left: RAIL_X, width: 2, borderRadius: 1 };
  return (
    <View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: RAIL_X * 2 }}
    >
      <View
        testID={`rail-${piece.above}`}
        style={[
          line,
          {
            top: 0,
            height: '50%',
            backgroundColor: color(piece.above),
            opacity: piece.above === 'solid' ? 0.7 : 0.25,
          },
        ]}
      />
      <View
        style={[
          line,
          {
            top: '50%',
            bottom: 0,
            backgroundColor: color(piece.below),
            opacity: piece.below === 'solid' ? 0.7 : 0.25,
          },
        ]}
      />
      {piece.dot !== 'none' ? (
        <View
          testID="rail-now"
          style={{
            position: 'absolute',
            left: RAIL_X + 1 - DOT / 2,
            top: piece.dot === 'top' ? -DOT / 2 : '50%',
            marginTop: piece.dot === 'top' ? 0 : -DOT / 2,
            width: DOT,
            height: DOT,
            borderRadius: DOT / 2,
            backgroundColor: palette.accent,
            shadowColor: palette.accent,
            shadowOpacity: 0.9,
            shadowRadius: 8,
            shadowOffset: { width: 0, height: 0 },
          }}
        />
      ) : null}
    </View>
  );
}

function PrayerRow({
  row,
  rail,
  hideCongregations,
}: {
  row: TodayRow;
  rail: RailPiece | null;
  hideCongregations: boolean;
}) {
  const { palette, type, tokens } = useTheme();
  const { columns, column } = useLayout();
  const { state } = row;
  // Past prayers are only dimmed, and stay fully readable. No tick: a tick reads as "prayed",
  // not "time has passed".
  const ink = state === 'passed' ? palette.inkMuted : palette.ink;
  const badge = state === 'current' ? 'Now' : state === 'next' ? 'Next' : null;
  const time = (label: string, value: string | null, color: string) =>
    columns ? (
      <Text
        maxFontSizeMultiplier={maxFontSizeMultiplier}
        style={[
          type.body,
          timeText,
          { width: column, textAlign: 'right', color, fontFamily: fontFamily.semibold },
        ]}
      >
        {value}
      </Text>
    ) : value ? (
      <View style={{ flexDirection: 'row', gap: tokens.spacing[2] }}>
        <Text
          maxFontSizeMultiplier={maxFontSizeMultiplier}
          style={[type.body, { flex: 1, color: palette.inkMuted }]}
        >
          {label}
        </Text>
        <Text
          maxFontSizeMultiplier={maxFontSizeMultiplier}
          style={[type.body, timeText, { color, fontFamily: fontFamily.semibold }]}
        >
          {value}
        </Text>
      </View>
    ) : null;
  return (
    <View
      accessible
      accessibilityLabel={row.a11yLabel}
      style={{
        paddingVertical: tokens.spacing[2],
        paddingLeft: rail ? RAIL_ROOM : tokens.spacing[4],
        paddingRight: tokens.spacing[4],
      }}
    >
      {rail ? <Rail piece={rail} /> : null}
      <View style={columns ? { flexDirection: 'row', alignItems: 'center' } : { gap: 2 }}>
        <View style={columns ? { flex: 1 } : null}>
          {/* On narrow phones the badge drops below the name instead of over the times. */}
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              alignItems: 'center',
              columnGap: tokens.spacing[2],
            }}
          >
            <Text
              maxFontSizeMultiplier={maxFontSizeMultiplier}
              style={[type.headline, { color: ink }]}
            >
              {row.label}
            </Text>
            {badge ? <Badge text={badge} accent={state === 'next'} /> : null}
          </View>
          <Text
            importantForAccessibility="no"
            style={[type.arabic, { color: palette.inkMuted, textAlign: 'left' }]}
          >
            {ARABIC_NAMES[row.id]}
          </Text>
        </View>
        {time('Athan', row.athan ?? formatTime(null), state === 'next' ? palette.accent : ink)}
        {time('Iqamah', row.iqamah ?? '', ink)}
      </View>
      {row.note ? (
        <Text style={[type.caption, { color: palette.inkMuted, textAlign: 'right' }]}>
          {row.note}
        </Text>
      ) : null}
      {!hideCongregations && row.congregations
        ? row.congregations.map((c) => (
            <View key={c.label} style={{ paddingTop: tokens.spacing[2] }}>
              <View style={{ flexDirection: 'row' }}>
                <Text style={[type.body, { flex: 1, color: ink }]}>{c.label}</Text>
                <Text style={[type.body, timeText, { color: ink }]}>{c.time}</Text>
              </View>
              <TalkLines talk={c} style={type.callout} />
            </View>
          ))
        : null}
    </View>
  );
}

type ExtraTime = {
  id: TodayRow['id'] | NightRow['id'];
  label: string;
  time: string;
  calculated: boolean;
  now: boolean;
  a11yLabel: string;
};

/** A time that isn't one of the five prayers. */
function ExtraRow({ id, label, time, calculated, now, a11yLabel }: ExtraTime) {
  const { palette, type, tokens } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={a11yLabel}
      style={{ paddingVertical: tokens.spacing[2], paddingHorizontal: tokens.spacing[4] }}
    >
      <View style={{ flexDirection: 'row', gap: tokens.spacing[3] }}>
        <View
          style={{
            flex: 1,
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            columnGap: tokens.spacing[2],
          }}
        >
          <Text style={[type.body, { color: palette.ink }]}>{label}</Text>
          {now ? <Badge text="Now" accent={false} /> : null}
        </View>
        <Text style={[type.body, timeText, { color: palette.ink }]}>{time}</Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: tokens.spacing[2] }}>
        {/* Separate runs: mixing Arabic and Latin in one Text lets the bidi algorithm reorder them. */}
        <Text importantForAccessibility="no" style={[type.arabic, { color: palette.inkMuted }]}>
          {ARABIC_NAMES[id]}
        </Text>
        {calculated ? (
          <Text style={[type.caption, { color: palette.inkMuted }]}>{'\u00b7  calculated'}</Text>
        ) : null}
      </View>
    </View>
  );
}

const isExtra = (r: TodayRow) => r.id === 'sunrise' || r.id === 'duha';

type Extras = {
  rows: TodayRow[];
  night: NightRow[];
  /** Tonight's moon, after the other times. */
  moon?: { text: string; a11y: string } | null;
};

/** Sunrise, Duha, the night times and the moon. */
function ExtraRows({ rows, night, moon = null }: Extras) {
  const { palette, type, tokens } = useTheme();
  const extras: ExtraTime[] = [
    ...rows.filter(isExtra).map((r) => ({
      id: r.id,
      label: r.label,
      time: r.athan ?? formatTime(null),
      calculated: r.calculated === true,
      now: r.state === 'current',
      a11yLabel: r.a11yLabel,
    })),
    ...night.map((n) => ({ ...n, calculated: true, now: false })),
  ];
  return (
    <>
      {extras.map((e) => (
        <ExtraRow key={e.id} {...e} />
      ))}
      {moon ? (
        <View
          accessible
          accessibilityLabel={moon.a11y}
          testID="moon-row"
          style={{
            flexDirection: 'row',
            gap: tokens.spacing[3],
            paddingVertical: tokens.spacing[2],
            paddingHorizontal: tokens.spacing[4],
          }}
        >
          <Text style={[type.body, { color: palette.ink }]}>Moon</Text>
          <Text style={[type.body, { flex: 1, textAlign: 'right', color: palette.ink }]}>
            {moon.text}
          </Text>
        </View>
      ) : null}
    </>
  );
}

/** The times that aren't one of the five prayers, on a card of their own. */
export function OtherTimes(props: Extras) {
  const { palette, type, tokens } = useTheme();
  if (!props.rows.some(isExtra) && props.night.length === 0) return null;
  return (
    <Glass
      testID="other-times"
      style={{
        marginHorizontal: tokens.spacing[4],
        marginTop: tokens.spacing[3],
        paddingVertical: tokens.spacing[2],
      }}
    >
      <Text
        accessibilityRole="header"
        style={[
          type.overline,
          {
            color: palette.inkMuted,
            paddingHorizontal: tokens.spacing[4],
            paddingVertical: tokens.spacing[1],
          },
        ]}
      >
        Other times
      </Text>
      <ExtraRows {...props} />
    </Glass>
  );
}

type Props = {
  rows: TodayRow[];
  /** Folds sunrise, Duha and these away at the end. Without it they are left out. */
  night?: NightRow[];
  hideCongregations?: boolean;
  /** Without the card, for inside another one. */
  bare?: boolean;
};

/** The day's five prayers on one card, with a rail down the side that fills up to now. */
export function PrayerList({ rows, night, hideCongregations = false, bare = false }: Props) {
  const { palette, type, tokens } = useTheme();
  const { columns, column } = useLayout();
  const [open, setOpen] = useState(false);
  const noIqamah = rows.length > 0 && rows.every((r) => !r.iqamah && !r.congregations);
  const Card = bare ? View : Glass;
  const prayers = rows.filter((r) => !isExtra(r));
  const rail = railPieces(prayers);
  const left = rail ? RAIL_ROOM : tokens.spacing[4];
  const heading = (text: string) => (
    <Text
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      style={[type.callout, { width: column, textAlign: 'right', color: palette.inkMuted }]}
    >
      {text}
    </Text>
  );
  return (
    <Card
      testID="prayer-list"
      style={{
        marginHorizontal: bare ? 0 : tokens.spacing[4],
        paddingVertical: tokens.spacing[2],
      }}
    >
      {columns ? (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{
            flexDirection: 'row',
            paddingLeft: left,
            paddingRight: tokens.spacing[4],
            paddingVertical: tokens.spacing[1],
          }}
        >
          <Text
            maxFontSizeMultiplier={maxFontSizeMultiplier}
            style={[type.callout, { flex: 1, color: palette.inkMuted }]}
          >
            Prayer
          </Text>
          {heading('Athan')}
          {heading('Iqamah')}
        </View>
      ) : null}
      {prayers.map((row, i) => (
        <View key={row.id}>
          {i > 0 ? (
            <View
              style={{
                height: tokens.hairline,
                backgroundColor: palette.glassBorder,
                marginLeft: left,
                marginRight: tokens.spacing[4],
              }}
            />
          ) : null}
          <PrayerRow row={row} rail={rail?.[i] ?? null} hideCongregations={hideCongregations} />
        </View>
      ))}
      {noIqamah ? (
        <Text
          style={[
            type.caption,
            {
              color: palette.inkMuted,
              paddingLeft: left,
              paddingRight: tokens.spacing[4],
              paddingVertical: tokens.spacing[2],
            },
          ]}
        >
          {'Iqamah times aren\u2019t out yet'}
        </Text>
      ) : null}
      {night && (night.length > 0 || rows.some(isExtra)) ? (
        <>
          <Press
            accessibilityRole="button"
            accessibilityLabel="More times"
            accessibilityHint="Sunrise, Duha and the night"
            accessibilityState={{ expanded: open }}
            aria-expanded={open}
            onPress={() => setOpen((v) => !v)}
            sink={0.98}
            style={{
              minHeight: 56,
              flexDirection: 'row',
              alignItems: 'center',
              gap: tokens.spacing[2],
              marginHorizontal: tokens.spacing[4],
              borderTopWidth: tokens.hairline,
              borderTopColor: palette.inkFaint,
            }}
          >
            <Text style={[type.body, { flex: 1, color: palette.ink }]}>More times</Text>
            <Chevron open={open} />
          </Press>
          <Expand open={open}>
            <ExtraRows rows={rows} night={night} />
          </Expand>
        </>
      ) : null}
    </Card>
  );
}
