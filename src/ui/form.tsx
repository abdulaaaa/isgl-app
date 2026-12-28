// Form parts shared by the key fob screens, in the app's glass style.
import { useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';

import { Glass } from './Glass';
import { Icon, type IconName } from './Icon';
import { fontFamily, tokens, useTheme } from './theme';

/** A labelled text box. The error is read out with the field and announced when it appears. */
export function TextField({
  label,
  hint,
  error,
  style,
  ...input
}: {
  label: string;
  hint?: string;
  error?: string | null;
  style?: StyleProp<ViewStyle>;
} & Omit<TextInputProps, 'style' | 'accessibilityLabel'>) {
  const { palette, type } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={[{ gap: 6 }, style]}>
      <Text style={[type.callout, { color: palette.ink }]}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={[error, hint].filter(Boolean).join('. ') || undefined}
        aria-invalid={error ? true : undefined}
        placeholderTextColor={palette.inkMuted}
        selectionColor={palette.accent}
        {...input}
        onFocus={(e) => {
          setFocused(true);
          input.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          input.onBlur?.(e);
        }}
        style={[
          type.body,
          {
            color: palette.ink,
            minHeight: input.multiline ? 96 : 52,
            paddingHorizontal: 16,
            paddingVertical: 12,
            borderRadius: tokens.radii.md,
            borderWidth: focused || error ? 2 : 1,
            borderColor: error ? palette.danger : focused ? palette.accent : palette.inkFaint,
            backgroundColor: palette.surface,
            textAlignVertical: input.multiline ? 'top' : 'center',
          },
          // The border above already shows focus, so browsers needn't add their own ring.
          Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null,
        ]}
      />
      {error ? (
        <Text accessibilityLiveRegion="polite" style={[type.caption, { color: palette.danger }]}>
          {error}
        </Text>
      ) : hint ? (
        <Text style={[type.caption, { color: palette.inkMuted }]}>{hint}</Text>
      ) : null}
    </View>
  );
}

/** Full-width button. While `busy` it shows a spinner and ignores taps, so nothing is sent twice. */
export function Button({
  label,
  onPress,
  kind = 'primary',
  busy = false,
  disabled = false,
  icon,
  hint,
  expanded,
  role = 'button',
  testID,
  style,
}: {
  label: string;
  onPress: () => void;
  /** `quiet` is for things people rarely want: underlined text, with a full-size touch area. */
  kind?: 'primary' | 'secondary' | 'danger' | 'quiet';
  busy?: boolean;
  disabled?: boolean;
  icon?: IconName;
  hint?: string;
  /** Given when it opens and closes something below it. */
  expanded?: boolean;
  /** `link` when it opens another page. */
  role?: 'button' | 'link';
  testID?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { palette, type } = useTheme();
  const off = busy || disabled;
  const quiet = kind === 'quiet';
  const fill = kind === 'primary' ? palette.accent : kind === 'danger' ? palette.danger : undefined;
  const color = fill ? palette.accentInk : quiet ? palette.ink : palette.accent;
  return (
    <Pressable
      testID={testID}
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: off, busy, expanded }}
      aria-expanded={expanded}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        {
          minHeight: quiet ? tokens.minTouchTarget : 52,
          paddingHorizontal: 20,
          paddingVertical: 12,
          borderRadius: tokens.radii.pill,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          backgroundColor: fill ?? (quiet ? 'transparent' : palette.surface),
          borderWidth: fill || quiet ? 0 : 1,
          borderColor: color,
          opacity: disabled ? 0.45 : pressed ? 0.8 : 1,
        },
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={color} />
      ) : icon ? (
        <Icon name={icon} size={20} color={color} />
      ) : null}
      <Text
        style={[
          quiet ? type.callout : type.body,
          { color, flexShrink: 1, textAlign: 'center' },
          quiet ? { textDecorationLine: 'underline' } : { fontFamily: fontFamily.semibold },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export type Tone = 'neutral' | 'waiting' | 'good' | 'bad';

/** A short status word. The word carries the meaning; colour and icon only support it. */
export function StatusPill({ label, tone }: { label: string; tone: Tone }) {
  const { palette, type } = useTheme();
  const color =
    tone === 'bad' ? palette.danger : tone === 'neutral' ? palette.inkMuted : palette.accent;
  const icon: IconName | null = tone === 'good' ? 'check' : tone === 'bad' ? 'warning' : null;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        gap: 4,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: tokens.radii.pill,
        borderWidth: 1,
        borderColor: color,
        backgroundColor: palette.surface,
      }}
    >
      {icon ? <Icon name={icon} size={14} color={color} /> : null}
      <Text style={[type.caption, { color, fontFamily: fontFamily.semibold }]}>{label}</Text>
    </View>
  );
}

/** A message in the page: an error with something to try, or a warning. */
export function Notice({
  title,
  body,
  tone = 'neutral',
  action,
  testID,
}: {
  title: string;
  body?: string;
  tone?: 'neutral' | 'bad';
  action?: { label: string; onPress: () => void; busy?: boolean };
  testID?: string;
}) {
  const { palette, type } = useTheme();
  const bad = tone === 'bad';
  return (
    <Glass testID={testID} strong style={{ marginHorizontal: 16, marginTop: 16, padding: 20 }}>
      <View
        accessibilityRole={bad ? 'alert' : undefined}
        accessibilityLiveRegion={bad ? 'polite' : undefined}
        style={{ flexDirection: 'row', gap: 12 }}
      >
        <Icon
          name={bad ? 'warning' : 'info'}
          size={22}
          color={bad ? palette.danger : palette.accent}
        />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={[type.body, { color: palette.ink, fontFamily: fontFamily.semibold }]}>
            {title}
          </Text>
          {body ? <Text style={[type.callout, { color: palette.inkMuted }]}>{body}</Text> : null}
        </View>
      </View>
      {action ? (
        <Button
          kind="secondary"
          label={action.label}
          onPress={action.onPress}
          busy={action.busy}
          style={{ marginTop: 16 }}
        />
      ) : null}
    </Glass>
  );
}
