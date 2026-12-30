import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Glass } from '../../../ui/Glass';
import { maxFontSizeMultiplier, timeText, useTheme } from '../../../ui/theme';
import type { NightRow, TodayRow } from '../viewModel';
import { TalkLines } from './TalkLines';

const COL = 84;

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

function Badge({ text, tone }: { text: string; tone: 'accent' | 'ink' }) {
  const { palette, type, tokens } = useTheme();
  const color = tone === 'accent' ? palette.accent : palette.ink;
  return (
    <View
      style={{
        paddingHorizontal: tokens.spacing[2],
        paddingVertical: 1,
        borderRadius: tokens.radii.pill,
        borderWidth: 1,
        borderColor: color,
      }}
    >
      <Text style={[type.caption, { fontSize: 11, lineHeight: 15, color }]}>{text}</Text>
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
 * faint after, with a glowing dot in the current period (or above the first row before Fajr).
 * Returns null when the day isn't today (no row has a time state), so no rail is drawn.
 */
export function railPieces(rows: TodayRow[]): RailPiece[] | null {
  if (rows.every((r) => r.state === 'none')) return null;
  const anyCurrent = rows.some((r) => r.state === 'current');
  return rows.map((r, i) => {
    if (r.state === 'passed') return { above: 'solid', below: 'solid', dot: 'none' };
    if (r.state === 'current') return { above: 'solid', below: 'faint', dot: 'middle' };
    return { above: 'faint', below: 'faint', dot: !anyCurrent && i === 0 ? 'top' : 'none' };
  });
}

const RAIL_X = 14;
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
  hideCongregations,
  rail,
}: {
  row: TodayRow;
  hideCongregations: boolean;
  rail: RailPiece | null;
}) {
  const { palette, type, tokens } = useTheme();
  const { state } = row;
  // Past prayers are only dimmed, and stay fully readable. No tick: a tick reads as "prayed",
  // not "time has passed".
  const muted = state === 'passed';
  const current = state === 'current';
  const ink = muted ? palette.inkMuted : palette.ink;
  const timeColor = state === 'next' ? palette.accent : ink;
  return (
    <View
      accessible
      accessibilityLabel={row.a11yLabel}
      style={{
        paddingVertical: tokens.spacing[3],
        paddingLeft: rail ? RAIL_X * 2 + tokens.spacing[1] : tokens.spacing[5],
        paddingRight: tokens.spacing[5],
      }}
    >
      {rail ? <Rail piece={rail} /> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1, gap: 1 }}>
          {/* On the narrowest phones the badge drops below the name instead of over the times. */}
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              alignItems: 'center',
              columnGap: tokens.spacing[2],
            }}
          >
            <Text style={[current ? type.headline : type.body, { color: ink }]}>{row.label}</Text>
            {current ? <Badge text="Now" tone="ink" /> : null}
            {state === 'next' ? <Badge text="Next" tone="accent" /> : null}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: tokens.spacing[2] }}>
            {/* Separate runs: mixing Arabic and Latin in one Text lets the bidi algorithm reorder them. */}
            <Text
              importantForAccessibility="no"
              style={[type.arabic, { fontSize: 13, lineHeight: 18, color: palette.inkMuted }]}
            >
              {ARABIC_NAMES[row.id]}
            </Text>
            {row.calculated ? (
              <Text style={[type.caption, { color: palette.inkMuted }]}>
                {'\u00b7  calculated'}
              </Text>
            ) : null}
          </View>
        </View>
        <Text
          maxFontSizeMultiplier={maxFontSizeMultiplier}
          style={[type.body, timeText, { width: COL, textAlign: 'right', color: timeColor }]}
        >
          {row.athan ?? '\u2014'}
        </Text>
        <Text
          maxFontSizeMultiplier={maxFontSizeMultiplier}
          style={[type.body, timeText, { width: COL, textAlign: 'right', color: ink }]}
        >
          {row.iqamah ?? ''}
        </Text>
      </View>
      {!hideCongregations && row.congregations
        ? row.congregations.map((c) => (
            <View key={c.label} style={{ paddingTop: tokens.spacing[2] }}>
              <View style={{ flexDirection: 'row' }}>
                <Text style={[type.callout, { flex: 1, color: palette.inkMuted }]}>{c.label}</Text>
                <Text style={[type.callout, timeText, { color: ink }]}>{c.time}</Text>
              </View>
              <TalkLines talk={c} style={type.caption} />
            </View>
          ))
        : null}
    </View>
  );
}

type Props = {
  rows: TodayRow[];
  night: NightRow[];
  hideCongregations?: boolean;
  /** Without the card, for inside another one. */
  bare?: boolean;
};

/** The day's prayers on one glass card. */
export function PrayerList({ rows, night, hideCongregations = false, bare = false }: Props) {
  const { palette, type, tokens } = useTheme();
  const [showNight, setShowNight] = useState(false);
  const rail = railPieces(rows);
  const noIqamah = rows.length > 0 && rows.every((r) => !r.iqamah && !r.congregations);
  const Card = bare ? View : Glass;
  const divider = (
    <View
      style={{
        height: tokens.hairline,
        backgroundColor: palette.glassBorder,
        marginLeft: rail ? RAIL_X * 2 + tokens.spacing[1] : tokens.spacing[5],
        marginRight: tokens.spacing[5],
      }}
    />
  );
  return (
    <Card
      testID="prayer-list"
      style={{
        marginHorizontal: bare ? 0 : tokens.spacing[4],
        paddingVertical: tokens.spacing[2],
      }}
    >
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{
          flexDirection: 'row',
          paddingLeft: rail ? RAIL_X * 2 + tokens.spacing[1] : tokens.spacing[5],
          paddingRight: tokens.spacing[5],
          paddingTop: tokens.spacing[2],
          paddingBottom: tokens.spacing[1],
        }}
      >
        <Text style={[type.overline, { flex: 1, color: palette.inkMuted }]}>Prayer</Text>
        <Text style={[type.overline, { width: COL, textAlign: 'right', color: palette.inkMuted }]}>
          Athan
        </Text>
        <Text style={[type.overline, { width: COL, textAlign: 'right', color: palette.inkMuted }]}>
          Iqamah
        </Text>
      </View>
      {rows.map((row, i) => (
        <View key={row.id}>
          {i > 0 ? divider : null}
          <PrayerRow row={row} hideCongregations={hideCongregations} rail={rail?.[i] ?? null} />
        </View>
      ))}
      {noIqamah ? (
        <Text
          style={[
            type.caption,
            {
              color: palette.inkMuted,
              paddingHorizontal: tokens.spacing[5],
              paddingVertical: tokens.spacing[2],
            },
          ]}
        >
          {'Iqamah times aren\u2019t out yet'}
        </Text>
      ) : null}
      {night.length > 0 ? (
        <View>
          {divider}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={showNight ? 'Hide night times' : 'Show night times'}
            accessibilityState={{ expanded: showNight }}
            onPress={() => setShowNight((v) => !v)}
            style={{
              minHeight: tokens.minTouchTarget,
              justifyContent: 'center',
              paddingHorizontal: tokens.spacing[5],
            }}
          >
            <Text style={[type.callout, { color: palette.accent }]}>
              {showNight ? 'Hide night times' : 'Show night times'}
            </Text>
          </Pressable>
          {showNight
            ? night.map((n) => (
                <View
                  key={n.id}
                  accessible
                  accessibilityLabel={n.a11yLabel}
                  style={{
                    paddingVertical: tokens.spacing[3],
                    paddingHorizontal: tokens.spacing[5],
                  }}
                >
                  <View style={{ flexDirection: 'row' }}>
                    <Text style={[type.body, { flex: 1, color: palette.ink }]}>{n.label}</Text>
                    <Text style={[type.body, timeText, { color: palette.ink }]}>{n.time}</Text>
                  </View>
                  <View
                    style={{ flexDirection: 'row', alignItems: 'center', gap: tokens.spacing[2] }}
                  >
                    <Text
                      importantForAccessibility="no"
                      style={[
                        type.arabic,
                        { fontSize: 13, lineHeight: 18, color: palette.inkMuted },
                      ]}
                    >
                      {ARABIC_NAMES[n.id]}
                    </Text>
                    <Text style={[type.caption, { color: palette.inkMuted }]}>
                      {'\u00b7  calculated'}
                    </Text>
                  </View>
                </View>
              ))
            : null}
        </View>
      ) : null}
    </Card>
  );
}
