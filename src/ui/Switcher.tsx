import { Text, View } from 'react-native';

import { ArrowButton } from './ArrowButton';
import { Chevron } from './Chevron';
import { Press } from './motion/Press';
import { fontFamily, maxFontSizeMultiplier, tokens, useTheme } from './theme';

type Step = { label: string; onPress: () => void };

/** A day or month by name, with an arrow to the one before and after it on either side. */
export function Switcher({
  title,
  details = [],
  previous,
  next,
  back,
  choose,
}: {
  title: string;
  /** Lines under it; empty ones are left out. */
  details?: readonly (string | null | undefined)[];
  previous: Step;
  next: Step;
  /** The way back to today, once somewhere else. */
  back?: Step | null;
  /** Makes the title a button that opens something to choose from. */
  choose?: Step & { open: boolean };
}) {
  const { palette, type } = useTheme();
  const name = (
    <Text
      accessibilityRole={choose ? undefined : 'header'}
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      style={[type.headline, { color: palette.ink, textAlign: 'center', flexShrink: 1 }]}
    >
      {title}
    </Text>
  );
  return (
    <View style={{ gap: tokens.spacing[2] }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: tokens.spacing[2] }}>
        <ArrowButton to="left" {...previous} />
        <View accessibilityLiveRegion="polite" style={{ flex: 1, alignItems: 'center' }}>
          {choose ? (
            <Press
              accessibilityRole="button"
              accessibilityLabel={choose.label}
              accessibilityState={{ expanded: choose.open }}
              aria-expanded={choose.open}
              onPress={choose.onPress}
              style={{
                minHeight: tokens.minTouchTarget,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: tokens.spacing[1],
              }}
            >
              {name}
              <Chevron open={choose.open} />
            </Press>
          ) : (
            name
          )}
          {details.filter(Boolean).map((line) => (
            <Text
              key={line}
              maxFontSizeMultiplier={maxFontSizeMultiplier}
              style={[type.callout, { color: palette.ink, textAlign: 'center' }]}
            >
              {line}
            </Text>
          ))}
        </View>
        <ArrowButton to="right" {...next} />
      </View>
      {back ? (
        <Press
          accessibilityRole="button"
          accessibilityLabel={back.label}
          onPress={back.onPress}
          style={{
            alignSelf: 'center',
            minHeight: tokens.minTouchTarget,
            justifyContent: 'center',
            paddingHorizontal: tokens.spacing[5],
            borderRadius: tokens.radii.pill,
            backgroundColor: palette.accent,
          }}
        >
          <Text
            maxFontSizeMultiplier={maxFontSizeMultiplier}
            style={[type.callout, { fontFamily: fontFamily.semibold, color: palette.accentInk }]}
          >
            {back.label}
          </Text>
        </Press>
      ) : null}
    </View>
  );
}
