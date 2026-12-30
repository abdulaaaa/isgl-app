import { useImperativeHandle, useRef, useState, type ComponentRef, type Ref } from 'react';
import { AccessibilityInfo, Platform, Text, View } from 'react-native';

import { fontFamily, tokens, useTheme } from './theme';
import { timeLabel, timeOptions } from './time';
import { Press } from './motion/Press';

type KeyEvent = {
  key: string;
  repeat?: boolean;
  preventDefault: () => void;
  currentTarget: { parentElement: { children: ArrayLike<{ focus: () => void }> } };
};
const STEPS: Partial<Record<string, number>> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
};
const noRing = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;

/** A time in half-hour steps. The choices open below the field and close once one is taken. */
export function TimeField({
  label,
  value,
  onChange,
  error,
  min,
  inputRef,
}: {
  label: string;
  /** "HH:mm", 24-hour. */
  value: string | null;
  onChange: (time: string) => void;
  error?: string | null;
  /** Only times later than this are offered. */
  min?: string;
  inputRef?: Ref<{ focus: () => void }>;
}) {
  const { palette, type } = useTheme();
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState<string | null>(null);
  const row = useRef<ComponentRef<typeof View>>(null);
  const options = timeOptions(min);
  const reachable = value !== null && options.includes(value) ? value : options[0];
  const shown = value ? timeLabel(value) : 'Choose a time';

  const focusRow = () => {
    const node = row.current;
    if (!node) return;
    if (Platform.OS === 'web') (node as unknown as { focus?: () => void }).focus?.();
    else AccessibilityInfo.sendAccessibilityEvent(node, 'focus');
  };
  useImperativeHandle(inputRef, () => ({ focus: focusRow }));

  const close = () => {
    setOpen(false);
    setFocused(null);
    focusRow();
  };
  const choose = (time: string) => {
    onChange(time);
    close();
  };

  return (
    <View style={{ gap: 6 }}>
      <Text style={[type.callout, { color: palette.ink }]}>{label}</Text>
      <Press
        ref={row}
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${shown}`}
        accessibilityHint={error ?? undefined}
        accessibilityState={{ expanded: open }}
        aria-expanded={open}
        onPress={() => setOpen(!open)}
        onFocus={() => setFocused('row')}
        onBlur={() => setFocused(null)}
        style={{
          justifyContent: 'center',
          minHeight: 52,
          paddingHorizontal: 16,
          paddingVertical: 12,
          borderRadius: tokens.radii.md,
          borderWidth: error || focused === 'row' ? 2 : 1,
          borderColor: error
            ? palette.danger
            : focused === 'row'
              ? palette.accent
              : palette.inkFaint,
          backgroundColor: palette.surface,
          ...noRing,
        }}
      >
        <Text style={[type.body, { color: value ? palette.ink : palette.inkMuted }]}>{shown}</Text>
      </Press>
      {open && options.length === 0 ? (
        <Text style={[type.caption, { color: palette.inkMuted }]}>No later times that day.</Text>
      ) : null}
      {open && options.length > 0 ? (
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel={label}
          style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}
        >
          {options.map((time, i) => {
            const chosen = time === value;
            // Tab reaches the group once and arrows move within it. Choosing closes the list, so
            // unlike ChoiceField the arrows only move. react-native-web itself handles Enter.
            const keyboard = {
              tabIndex: time === reachable ? 0 : -1,
              onKeyDown: (e: KeyEvent) => {
                const step = STEPS[e.key];
                if (step) {
                  e.preventDefault();
                  const next = (i + step + options.length) % options.length;
                  e.currentTarget.parentElement.children[next]?.focus();
                  return;
                }
                if (e.key !== ' ' && e.key !== 'Escape') return;
                e.preventDefault();
                if (e.key === 'Escape') close();
                else if (!e.repeat) choose(time);
              },
            };
            return (
              <Press
                key={time}
                {...((Platform.OS === 'web' ? keyboard : {}) as object)}
                role="radio"
                aria-checked={chosen}
                accessibilityLabel={timeLabel(time)}
                onPress={() => choose(time)}
                onFocus={() => setFocused(time)}
                onBlur={() => setFocused(null)}
                style={{
                  flexGrow: 1,
                  flexBasis: 88,
                  alignItems: 'center',
                  justifyContent: 'center',
                  minHeight: tokens.minTouchTarget,
                  paddingHorizontal: 8,
                  paddingVertical: 8,
                  borderRadius: tokens.radii.sm,
                  borderWidth: chosen || focused === time ? 2 : 1,
                  borderColor: chosen || focused === time ? palette.accent : palette.inkFaint,
                  backgroundColor: palette.surface,
                  ...noRing,
                }}
              >
                <Text
                  style={[
                    type.callout,
                    { color: palette.ink },
                    chosen ? { fontFamily: fontFamily.semibold } : null,
                  ]}
                >
                  {timeLabel(time)}
                </Text>
              </Press>
            );
          })}
        </View>
      ) : null}
      {error ? (
        <Text accessibilityLiveRegion="polite" style={[type.caption, { color: palette.danger }]}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}
