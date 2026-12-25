// react-native-web's Switch paints its knob its own teal on a thin track, so the web draws one.
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { useTheme } from './theme';
import type { ToggleProps } from './Toggle';

const WIDTH = 44;
const HEIGHT = 26;
const HIT = 44;
const KNOB = 20;
const INSET = 3;
const BORDER = 1;
const TRAVEL = WIDTH - KNOB - INSET * 2;
const RING_GAP = 4;
const SLIDE_MS = 160;

type KeyEvent = { key: string; repeat?: boolean; preventDefault: () => void };
type FocusTarget = { matches?: (selector: string) => boolean };

export function Toggle({
  value,
  onValueChange,
  accessibilityLabel,
  testID,
  disabled = false,
}: ToggleProps) {
  const { palette, tokens } = useTheme();
  const reduceMotion = useReducedMotion();
  const [ring, setRing] = useState(false);
  const x = useSharedValue(value ? TRAVEL : 0);

  useEffect(() => {
    const target = value ? TRAVEL : 0;
    x.value = reduceMotion ? target : withTiming(target, { duration: SLIDE_MS });
    // x is a stable shared value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, reduceMotion]);

  const knobStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  // react-native-web presses on Enter for any element, but on Space only for buttons.
  const keyboard = {
    onKeyDown: (e: KeyEvent) => {
      if (e.key !== ' ') return;
      e.preventDefault();
      if (!disabled && !e.repeat) onValueChange(!value);
    },
  };

  return (
    <Pressable
      {...(keyboard as object)}
      role="switch"
      aria-checked={value}
      aria-label={accessibilityLabel}
      aria-disabled={disabled}
      testID={testID}
      disabled={disabled}
      onPress={() => onValueChange(!value)}
      // A ring for keyboard focus; a mouse click focuses too but shouldn't draw one.
      onFocus={(e) => {
        const target = (e as unknown as { target?: FocusTarget } | undefined)?.target;
        setRing(target?.matches?.(':focus-visible') ?? true);
      }}
      onBlur={() => setRing(false)}
      style={{
        width: WIDTH,
        height: HIT,
        justifyContent: 'center',
        opacity: disabled ? 0.45 : 1,
        // Our own ring replaces the browser's, which would box in the whole hit area.
        ...({ outlineStyle: 'none' } as object),
      }}
    >
      {ring ? (
        <View
          testID={testID ? `${testID}-focus` : undefined}
          style={{
            position: 'absolute',
            pointerEvents: 'none',
            top: (HIT - HEIGHT) / 2 - RING_GAP,
            left: -RING_GAP,
            width: WIDTH + RING_GAP * 2,
            height: HEIGHT + RING_GAP * 2,
            borderWidth: 2,
            borderColor: palette.focusRing,
            borderRadius: tokens.radii.pill,
          }}
        />
      ) : null}
      <View
        testID={testID ? `${testID}-track` : undefined}
        style={{
          width: WIDTH,
          height: HEIGHT,
          borderRadius: tokens.radii.pill,
          borderWidth: BORDER,
          borderColor: value ? palette.accent : palette.inkMuted,
          backgroundColor: value ? palette.accent : palette.inkFaint,
        }}
      >
        <Animated.View
          testID={testID ? `${testID}-knob` : undefined}
          style={[
            {
              position: 'absolute',
              top: INSET - BORDER,
              left: INSET - BORDER,
              width: KNOB,
              height: KNOB,
              borderRadius: tokens.radii.pill,
              // White in every palette.
              backgroundColor: palette.star,
            },
            tokens.elevation.soft,
            knobStyle,
          ]}
        />
      </View>
    </Pressable>
  );
}
