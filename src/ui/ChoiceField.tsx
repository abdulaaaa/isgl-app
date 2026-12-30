import { useState, type Ref } from 'react';
import { Platform, Text, View } from 'react-native';

import { fontFamily, tokens, useTheme } from './theme';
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

/**
 * A question with a few short answers side by side. Unlike SegmentedControl it can start with none
 * chosen. `inputRef` is the first answer, so a form can send the cursor there.
 */
export function ChoiceField<T extends string>({
  label,
  options,
  value,
  onChange,
  onClear,
  error,
  wrap = false,
  inputRef,
}: {
  label: string;
  options: readonly { key: T; label: string }[];
  value: T | null;
  onChange: (key: T) => void;
  /** For optional questions: tapping the chosen answer again takes it back. */
  onClear?: () => void;
  error?: string | null;
  /** For more answers than fit in one row: each takes the width it needs. */
  wrap?: boolean;
  inputRef?: Ref<{ focus: () => void }>;
}) {
  const { palette, type } = useTheme();
  const [focused, setFocused] = useState<T | null>(null);
  return (
    <View style={{ gap: 6 }}>
      <Text style={[type.callout, { color: palette.ink }]}>{label}</Text>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={label}
        style={{ flexDirection: 'row', gap: 8, flexWrap: wrap ? 'wrap' : 'nowrap' }}
      >
        {options.map((o, i) => {
          const chosen = o.key === value;
          const press = () => (chosen && onClear ? onClear() : onChange(o.key));
          // As in any web radio group: Tab reaches it once, arrows move the choice, Space chooses.
          // react-native-web itself only handles Enter.
          const keyboard = {
            tabIndex: chosen || (value === null && i === 0) ? 0 : -1,
            onKeyDown: (e: KeyEvent) => {
              const step = STEPS[e.key];
              if (step) {
                e.preventDefault();
                const next = (i + step + options.length) % options.length;
                onChange(options[next]!.key);
                e.currentTarget.parentElement.children[next]?.focus();
                return;
              }
              if (e.key !== ' ') return;
              e.preventDefault();
              if (!e.repeat) press();
            },
          };
          return (
            <Press
              key={o.key}
              {...((Platform.OS === 'web' ? keyboard : {}) as object)}
              {...((i === 0 ? { ref: inputRef } : {}) as object)}
              role="radio"
              aria-checked={chosen}
              accessibilityLabel={o.label}
              accessibilityHint={error ?? undefined}
              onPress={press}
              onFocus={() => setFocused(o.key)}
              onBlur={() => setFocused(null)}
              style={{
                ...(wrap ? { flexGrow: 1, maxWidth: '100%' } : { flex: 1 }),
                flexDirection: 'row',
                alignItems: 'center',
                gap: wrap ? 8 : 10,
                minHeight: wrap ? tokens.minTouchTarget : 52,
                paddingHorizontal: wrap ? 12 : 16,
                paddingVertical: wrap ? 8 : 12,
                borderRadius: tokens.radii.md,
                borderWidth: error || chosen || focused === o.key ? 2 : 1,
                borderColor: error
                  ? palette.danger
                  : chosen || focused === o.key
                    ? palette.accent
                    : palette.inkFaint,
                backgroundColor: palette.surface,
                ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null),
              }}
            >
              <View
                style={{
                  width: 20,
                  height: 20,
                  borderRadius: tokens.radii.pill,
                  borderWidth: 2,
                  borderColor: chosen ? palette.accent : palette.inkMuted,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {chosen ? (
                  <View
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: tokens.radii.pill,
                      backgroundColor: palette.accent,
                    }}
                  />
                ) : null}
              </View>
              <Text
                style={[
                  type.body,
                  { flexShrink: 1, color: palette.ink },
                  chosen ? { fontFamily: fontFamily.semibold } : null,
                ]}
              >
                {o.label}
              </Text>
            </Press>
          );
        })}
      </View>
      {error ? (
        <Text accessibilityLiveRegion="polite" style={[type.caption, { color: palette.danger }]}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}
