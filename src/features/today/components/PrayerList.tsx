import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Glass } from '../../../ui/Glass';
import { maxFontSizeMultiplier, timeText, useTheme } from '../../../ui/theme';
import type { NightRow, TodayRow } from '../viewModel';

const COL = 84;

/** Arabic names, shown under the English ones. */
export const ARABIC_NAMES: Record<TodayRow['id'] | NightRow['id'], string> = {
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

function PrayerRow({ row, hideCongregations }: { row: TodayRow; hideCongregations: boolean }) {
  const { palette, type, tokens } = useTheme();
  const { state } = row;
  // Past prayers are only dimmed. No tick: a tick reads as "prayed", not "time has passed".
  const muted = state === 'passed';
  const current = state === 'current';
  const ink = muted ? palette.inkFaint : palette.ink;
  const timeColor = state === 'next' ? palette.accent : ink;
  return (
    <View
      accessible
      accessibilityLabel={row.a11yLabel}
      style={{
        marginHorizontal: tokens.spacing[2],
        paddingVertical: tokens.spacing[3],
        paddingHorizontal: tokens.spacing[3],
        borderRadius: tokens.radii.md,
        backgroundColor: current ? palette.glassStrong : 'transparent',
        borderWidth: current ? 1 : 0,
        borderColor: palette.glassBorder,
      }}
    >
      {current ? (
        <View
          style={{
            position: 'absolute',
            left: 0,
            top: tokens.spacing[3],
            bottom: tokens.spacing[3],
            width: 3,
            borderRadius: 2,
            backgroundColor: palette.accent,
          }}
        />
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1, gap: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: tokens.spacing[2] }}>
            <Text style={[current ? type.headline : type.body, { color: ink }]}>{row.label}</Text>
            {current ? <Badge text="Now" tone="ink" /> : null}
            {state === 'next' ? <Badge text="Next" tone="accent" /> : null}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: tokens.spacing[2] }}>
            {/* Separate runs: mixing Arabic and Latin in one Text lets the bidi algorithm reorder them. */}
            <Text
              importantForAccessibility="no"
              style={[
                type.arabic,
                {
                  fontSize: 13,
                  lineHeight: 18,
                  color: muted ? palette.inkFaint : palette.inkMuted,
                },
              ]}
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
              <Text
                style={[type.caption, { color: palette.inkMuted }]}
              >{`Khateeb: ${c.khateeb}`}</Text>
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
};

/** The day's prayers on one glass card. */
export function PrayerList({ rows, night, hideCongregations = false }: Props) {
  const { palette, type, tokens } = useTheme();
  const [showNight, setShowNight] = useState(false);
  const divider = (
    <View
      style={{
        height: tokens.hairline,
        backgroundColor: palette.glassBorder,
        marginHorizontal: tokens.spacing[5],
      }}
    />
  );
  return (
    <Glass
      testID="prayer-list"
      style={{ marginHorizontal: tokens.spacing[4], paddingVertical: tokens.spacing[2] }}
    >
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{
          flexDirection: 'row',
          paddingHorizontal: tokens.spacing[5],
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
          {i > 0 && row.state !== 'current' && rows[i - 1]!.state !== 'current' ? divider : null}
          <PrayerRow row={row} hideCongregations={hideCongregations} />
        </View>
      ))}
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
    </Glass>
  );
}
