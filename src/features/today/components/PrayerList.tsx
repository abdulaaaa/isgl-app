import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { maxFontSizeMultiplier, timeText, useTheme } from '../../../ui/theme';
import type { NightRow, TodayRow } from '../viewModel';

const COL = 88;

function PrayerRow({ row, hideCongregations }: { row: TodayRow; hideCongregations: boolean }) {
  const { palette, type, tokens } = useTheme();
  const { state } = row;
  // Past prayers are only dimmed. No tick: a tick reads as "prayed", not "time has passed".
  const muted = state === 'passed';
  const ink = muted ? palette.inkFaint : palette.ink;
  const timeColor = state === 'next' ? palette.accent : ink;
  const marker = state === 'current' ? 'Now' : state === 'next' ? 'Next' : null;
  return (
    <View
      accessible
      accessibilityLabel={row.a11yLabel}
      style={{
        paddingVertical: tokens.spacing[3],
        paddingHorizontal: tokens.spacing[4],
        borderRadius: tokens.radii.md,
        borderWidth: state === 'current' ? 2 : 0,
        borderColor: palette.focusRing,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View
          style={{ flex: 1, flexDirection: 'row', alignItems: 'baseline', gap: tokens.spacing[2] }}
        >
          <Text style={[state === 'current' ? type.headline : type.body, { color: ink }]}>
            {row.label}
          </Text>
          {marker ? (
            <Text
              style={[
                type.caption,
                { color: state === 'next' ? palette.accent : palette.inkMuted },
              ]}
            >
              {marker}
            </Text>
          ) : null}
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
      {row.calculated ? (
        <Text style={[type.caption, { color: palette.inkMuted }]}>calculated</Text>
      ) : null}
      {!hideCongregations && row.congregations
        ? row.congregations.map((c) => (
            <View key={c.label} style={{ paddingTop: tokens.spacing[1] }}>
              <View style={{ flexDirection: 'row' }}>
                <Text style={[type.callout, { flex: 1, color: palette.inkMuted }]}>{c.label}</Text>
                <Text style={[type.callout, timeText, { color: ink }]}>{c.time}</Text>
              </View>
              <Text style={[type.caption, { color: palette.inkMuted }]}>
                {`Khateeb: ${c.khateeb}`}
              </Text>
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

export function PrayerList({ rows, night, hideCongregations = false }: Props) {
  const { palette, type, tokens } = useTheme();
  const [showNight, setShowNight] = useState(false);
  const divider = (
    <View
      style={{
        height: tokens.hairline,
        backgroundColor: palette.hairline,
        marginHorizontal: tokens.spacing[4],
      }}
    />
  );
  return (
    <View style={{ paddingHorizontal: tokens.spacing[2] }}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{
          flexDirection: 'row',
          paddingHorizontal: tokens.spacing[4],
          paddingBottom: tokens.spacing[1],
        }}
      >
        <View style={{ flex: 1 }} />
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
        <View style={{ paddingTop: tokens.spacing[2] }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={showNight ? 'Hide night times' : 'Show night times'}
            accessibilityState={{ expanded: showNight }}
            onPress={() => setShowNight((v) => !v)}
            style={{
              minHeight: tokens.minTouchTarget,
              justifyContent: 'center',
              paddingHorizontal: tokens.spacing[4],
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
                    paddingHorizontal: tokens.spacing[4],
                  }}
                >
                  <View style={{ flexDirection: 'row' }}>
                    <Text style={[type.body, { flex: 1, color: palette.ink }]}>{n.label}</Text>
                    <Text style={[type.body, timeText, { color: palette.ink }]}>{n.time}</Text>
                  </View>
                  <Text style={[type.caption, { color: palette.inkMuted }]}>calculated</Text>
                </View>
              ))
            : null}
        </View>
      ) : null}
    </View>
  );
}
