import type { ReactNode } from 'react';
import { Linking, Pressable, Switch, Text, View } from 'react-native';

import { Icon, type IconName } from '../../ui/Icon';
import { fontFamily, tokens, useTheme } from '../../ui/theme';

export function Section({
  title,
  name,
  footer,
  children,
}: {
  title: string;
  name: string;
  footer?: string;
  children: ReactNode;
}) {
  const { palette, type } = useTheme();
  return (
    <View style={{ marginTop: 28 }}>
      <Text
        accessibilityRole="header"
        style={[type.overline, { color: palette.inkMuted, paddingHorizontal: 16, marginBottom: 6 }]}
      >
        {title}
      </Text>
      <View
        testID={`settings-group-${name}`}
        style={{
          marginHorizontal: 16,
          backgroundColor: palette.surface,
          borderRadius: tokens.radii.md,
          overflow: 'hidden',
        }}
      >
        {/* Negative margin clips the last row's hairline inside the card. */}
        <View style={{ marginBottom: -1, paddingVertical: 4 }}>{children}</View>
      </View>
      {footer ? (
        <Text
          style={[type.caption, { color: palette.inkMuted, paddingHorizontal: 16, paddingTop: 8 }]}
        >
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

/** A list row with a bottom hairline. */
export function Row({ children, indent = 16 }: { children: ReactNode; indent?: number }) {
  const { palette } = useTheme();
  return (
    <View
      style={{
        minHeight: 52,
        paddingLeft: indent,
        paddingRight: 16,
        paddingVertical: 6,
        borderBottomWidth: 1,
        borderBottomColor: palette.hairline,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
      }}
    >
      {children}
    </View>
  );
}

export function SwitchRow({
  label,
  value,
  onValueChange,
  detail,
  testID,
  indent,
}: {
  label: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
  detail?: string;
  testID?: string;
  indent?: number;
}) {
  const { palette, type } = useTheme();
  return (
    <Row indent={indent}>
      <View style={{ flex: 1 }}>
        <Text style={[type.body, { color: palette.ink }]}>{label}</Text>
        {detail ? <Text style={[type.caption, { color: palette.inkMuted }]}>{detail}</Text> : null}
      </View>
      <Switch
        testID={testID}
        accessibilityLabel={label}
        value={value}
        onValueChange={onValueChange}
        trackColor={{ true: palette.accent, false: palette.surfaceMuted }}
      />
    </Row>
  );
}

/** Adjustable +/- control with 44pt buttons. */
export function Stepper({
  label,
  valueText,
  onIncrement,
  onDecrement,
  canIncrement,
  canDecrement,
  testID,
}: {
  label: string;
  valueText: string;
  onIncrement: () => void;
  onDecrement: () => void;
  canIncrement: boolean;
  canDecrement: boolean;
  testID: string;
}) {
  const { palette, type } = useTheme();
  const button = (name: 'inc' | 'dec', glyph: string, enabled: boolean, onPress: () => void) => (
    <Pressable
      testID={`${testID}-${name}`}
      accessibilityRole="button"
      accessibilityLabel={`${name === 'inc' ? 'Increase' : 'Decrease'} ${label}`}
      accessibilityState={{ disabled: !enabled }}
      disabled={!enabled}
      onPress={onPress}
      style={{
        width: 44,
        height: 44,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: enabled ? 1 : 0.35,
      }}
    >
      <Text style={{ fontSize: 24, color: palette.accent, lineHeight: 28 }}>{glyph}</Text>
    </Pressable>
  );
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: valueText }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'increment' && canIncrement) onIncrement();
        if (e.nativeEvent.actionName === 'decrement' && canDecrement) onDecrement();
      }}
      style={{ flexDirection: 'row', alignItems: 'center' }}
    >
      {button('dec', '\u2212', canDecrement, onDecrement)}
      <Text style={[type.callout, { color: palette.ink, minWidth: 84, textAlign: 'center' }]}>
        {valueText}
      </Text>
      {button('inc', '+', canIncrement, onIncrement)}
    </View>
  );
}

export function StepperRow({
  label,
  detail,
  indent,
  ...rest
}: { label: string; detail?: string; indent?: number } & Omit<
  React.ComponentProps<typeof Stepper>,
  'label'
>) {
  const { palette, type } = useTheme();
  return (
    <Row indent={indent}>
      <View style={{ flex: 1 }}>
        <Text style={[type.body, { color: palette.ink }]}>{label}</Text>
        {detail ? <Text style={[type.caption, { color: palette.inkMuted }]}>{detail}</Text> : null}
      </View>
      <Stepper label={label} {...rest} />
    </Row>
  );
}

export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  testIDPrefix,
}: {
  label: string;
  options: { key: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  testIDPrefix: string;
}) {
  const { palette, type } = useTheme();
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={label}
      style={{
        flexDirection: 'row',
        backgroundColor: palette.surfaceMuted,
        borderRadius: 12,
        padding: 2,
        marginHorizontal: 16,
        marginVertical: 8,
      }}
    >
      {options.map((o) => {
        const selected = o.key === value;
        return (
          <Pressable
            key={o.key}
            testID={`${testIDPrefix}-${o.key}`}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(o.key)}
            style={{
              flex: 1,
              minHeight: 44,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 10,
              paddingHorizontal: 4,
              backgroundColor: selected ? palette.surface : 'transparent',
            }}
          >
            <Text
              style={[
                type.callout,
                { color: selected ? palette.ink : palette.inkMuted, textAlign: 'center' },
                selected ? { fontFamily: fontFamily.semibold } : null,
              ]}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A row that opens a URL (mail, phone, web). Failures (no handler) are ignored. */
export function LinkRow({
  label,
  detail,
  url,
  accessibilityLabel,
  icon,
}: {
  icon: IconName;
  label: string;
  detail?: string;
  url: string;
  accessibilityLabel: string;
}) {
  const { palette, type } = useTheme();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={detail}
      onPress={() => {
        Linking.openURL(url).catch(() => undefined);
      }}
    >
      <Row>
        <Icon name={icon} size={20} color={palette.accent} />
        <View style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}>
          <Text style={[type.body, { color: palette.ink }]}>{label}</Text>
          {detail ? (
            <Text style={[type.caption, { color: palette.inkMuted }]}>{detail}</Text>
          ) : null}
        </View>
        <Icon name="external" size={16} color={palette.inkMuted} />
      </Row>
    </Pressable>
  );
}
