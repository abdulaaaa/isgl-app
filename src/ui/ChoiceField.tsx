import { useState, type Ref } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

import { fontFamily, tokens, useTheme } from './theme';

type KeyEvent = { key: string; repeat?: boolean; preventDefault: () => void };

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
  inputRef,
}: {
  label: string;
  options: readonly { key: T; label: string }[];
  value: T | null;
  onChange: (key: T) => void;
  /** For optional questions: tapping the chosen answer again takes it back. */
  onClear?: () => void;
  error?: string | null;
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
        style={{ flexDirection: 'row', gap: 8 }}
      >
        {options.map((o, i) => {
          const chosen = o.key === value;
          const press = () => (chosen && onClear ? onClear() : onChange(o.key));
          // react-native-web presses a radio on Enter but not on Space.
          const keyboard = {
            onKeyDown: (e: KeyEvent) => {
              if (e.key !== ' ') return;
              e.preventDefault();
              if (!e.repeat) press();
            },
          };
          return (
            <Pressable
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
                flex: 1,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                minHeight: 52,
                paddingHorizontal: 16,
                paddingVertical: 12,
                borderRadius: tokens.radii.md,
                borderWidth: 2,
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
            </Pressable>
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
