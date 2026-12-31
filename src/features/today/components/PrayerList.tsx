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

/** Whether a name and two times fit next to each other at this text size. */
export function fitsInColumns(windowWidth: number, nameSize: number, timeSize: number): boolean {
  const room = Math.min(windowWidth, MAX_CONTENT_WIDTH) - 2 * 16 - 2 * 16;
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

/** Filled in on the highlighted row, an outline elsewhere. */
function Badge({ text, strong }: { text: string; strong: boolean }) {
  const { palette, type, tokens } = useTheme();
  return (
    <View
      style={{
        paddingHorizontal: tokens.spacing[2],
        borderRadius: tokens.radii.pill,
        borderWidth: 1,
        borderColor: strong ? palette.accent : palette.ink,
        backgroundColor: strong ? palette.accent : undefined,
      }}
    >
      <Text
        style={[
          type.caption,
          { fontFamily: fontFamily.semibold, color: strong ? palette.accentInk : palette.ink },
        ]}
      >
        {text}
      </Text>
    </View>
  );
}

function PrayerRow({
  row,
  highlight,
  hideCongregations,
}: {
  row: TodayRow;
  highlight: boolean;
  hideCongregations: boolean;
}) {
  const { palette, type, tokens } = useTheme();
  const { columns, column } = useLayout();
  const { state } = row;
  // Past prayers are only dimmed, and stay fully readable. No tick: a tick reads as "prayed",
  // not "time has passed".
  const ink = state === 'passed' ? palette.inkMuted : palette.ink;
  // The muted ink is too faint on the highlight at twilight.
  const quiet = highlight ? palette.ink : palette.inkMuted;
  const badge = state === 'current' ? 'Now' : state === 'next' ? 'Next' : null;
  const time = (label: string, value: string | null) =>
    columns ? (
      <Text
        maxFontSizeMultiplier={maxFontSizeMultiplier}
        style={[
          type.body,
          timeText,
          { width: column, textAlign: 'right', color: ink, fontFamily: fontFamily.semibold },
        ]}
      >
        {value}
      </Text>
    ) : value ? (
      <View style={{ flexDirection: 'row', gap: tokens.spacing[2] }}>
        <Text
          maxFontSizeMultiplier={maxFontSizeMultiplier}
          style={[type.body, { flex: 1, color: quiet }]}
        >
          {label}
        </Text>
        <Text
          maxFontSizeMultiplier={maxFontSizeMultiplier}
          style={[type.body, timeText, { color: ink, fontFamily: fontFamily.semibold }]}
        >
          {value}
        </Text>
      </View>
    ) : null;
  return (
    <View
      accessible
      accessibilityLabel={row.a11yLabel}
      testID={highlight ? 'row-highlight' : undefined}
      style={{
        marginHorizontal: tokens.spacing[1],
        paddingVertical: tokens.spacing[2],
        paddingHorizontal: tokens.spacing[3],
        borderRadius: tokens.radii.md,
        backgroundColor: highlight ? palette.glassStrong : undefined,
      }}
    >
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
            {badge ? <Badge text={badge} strong={highlight} /> : null}
          </View>
          <Text
            importantForAccessibility="no"
            style={[type.arabic, { color: quiet, textAlign: 'left' }]}
          >
            {ARABIC_NAMES[row.id]}
          </Text>
        </View>
        {time('Athan', row.athan ?? formatTime(null))}
        {time('Iqamah', row.iqamah ?? '')}
      </View>
      {row.note ? (
        <Text style={[type.caption, { color: quiet, textAlign: 'right' }]}>{row.note}</Text>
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
  a11yLabel: string;
};

/** A time that isn't one of the five prayers. */
function ExtraRow({ id, label, time, calculated, a11yLabel }: ExtraTime) {
  const { palette, type, tokens } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={a11yLabel}
      style={{ paddingVertical: tokens.spacing[2], paddingHorizontal: tokens.spacing[4] }}
    >
      <View style={{ flexDirection: 'row', gap: tokens.spacing[3] }}>
        <Text style={[type.body, { flex: 1, color: palette.ink }]}>{label}</Text>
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

type Props = {
  rows: TodayRow[];
  night: NightRow[];
  /** The prayer that is being counted down to. */
  highlight?: TodayRow['id'] | null;
  /** Tonight's moon, for the end of the other times. */
  moon?: { text: string; a11y: string } | null;
  hideCongregations?: boolean;
  /** Without the card, for inside another one. */
  bare?: boolean;
};

/**
 * The day's five prayers on one card. Sunrise, Duha and the night times are for fewer people, so
 * they open below.
 */
export function PrayerList({
  rows,
  night,
  highlight = null,
  moon = null,
  hideCongregations = false,
  bare = false,
}: Props) {
  const { palette, type, tokens } = useTheme();
  const { columns, column } = useLayout();
  const [open, setOpen] = useState(false);
  const noIqamah = rows.length > 0 && rows.every((r) => !r.iqamah && !r.congregations);
  const Card = bare ? View : Glass;
  const prayers = rows.filter((r) => r.id !== 'sunrise' && r.id !== 'duha');
  const extras: ExtraTime[] = [
    ...rows
      .filter((r) => r.id === 'sunrise' || r.id === 'duha')
      .map((r) => ({
        id: r.id,
        label: r.label,
        time: r.athan ?? formatTime(null),
        calculated: r.calculated === true,
        a11yLabel: r.a11yLabel,
      })),
    ...night.map((n) => ({ ...n, calculated: true })),
  ];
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
            justifyContent: 'flex-end',
            paddingHorizontal: tokens.spacing[4],
            paddingTop: tokens.spacing[1],
          }}
        >
          {heading('Athan')}
          {heading('Iqamah')}
        </View>
      ) : null}
      {prayers.map((row) => (
        <PrayerRow
          key={row.id}
          row={row}
          highlight={row.id === highlight || (row.id === 'jumuah' && highlight === 'dhuhr')}
          hideCongregations={hideCongregations}
        />
      ))}
      {noIqamah ? (
        <Text
          style={[
            type.caption,
            {
              color: palette.inkMuted,
              paddingHorizontal: tokens.spacing[4],
              paddingVertical: tokens.spacing[2],
            },
          ]}
        >
          {'Iqamah times aren\u2019t out yet'}
        </Text>
      ) : null}
      {extras.length > 0 ? (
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
          </Expand>
        </>
      ) : null}
    </Card>
  );
}
