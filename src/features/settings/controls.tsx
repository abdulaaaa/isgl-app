import { useState, type ReactNode } from 'react';
import { Linking, Text, View } from 'react-native';

import { Chevron } from '../../ui/Chevron';
import { Glass } from '../../ui/Glass';
import { Icon, type IconName } from '../../ui/Icon';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { timeText, tokens, useTheme } from '../../ui/theme';
import { Toggle } from '../../ui/Toggle';
import { Expand } from '../../ui/motion/Expand';
import { Press } from '../../ui/motion/Press';

export function Section({
  title,
  name,
  footer,
  children,
}: {
  /** Left out when its one row says it. */
  title?: string;
  name: string;
  footer?: string;
  children: ReactNode;
}) {
  const { palette, type } = useTheme();
  return (
    <View style={{ marginTop: title ? 24 : 16 }}>
      {title ? (
        <Text
          accessibilityRole="header"
          style={[
            type.overline,
            { color: palette.inkMuted, paddingHorizontal: 32, marginBottom: 8 },
          ]}
        >
          {title}
        </Text>
      ) : null}
      <Glass testID={`settings-group-${name}`} style={{ marginHorizontal: 16 }}>
        {/* Negative margin clips the last row's hairline, so nothing may sit below it. */}
        <View style={{ marginBottom: -tokens.hairline }}>{children}</View>
      </Glass>
      {footer ? (
        <Text
          style={[type.caption, { color: palette.inkMuted, paddingHorizontal: 32, paddingTop: 8 }]}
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
        minHeight: 60,
        paddingLeft: indent,
        paddingRight: 16,
        paddingVertical: 6,
        borderBottomWidth: tokens.hairline,
        borderBottomColor: palette.glassBorder,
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
  disabled,
}: {
  label: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
  detail?: string;
  testID?: string;
  indent?: number;
  disabled?: boolean;
}) {
  const { palette, type } = useTheme();
  return (
    <Row indent={indent}>
      <View style={{ flex: 1 }}>
        <Text style={[type.body, { color: palette.ink }]}>{label}</Text>
        {detail ? <Text style={[type.caption, { color: palette.inkMuted }]}>{detail}</Text> : null}
      </View>
      <Toggle
        testID={testID}
        accessibilityLabel={label}
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
      />
    </Row>
  );
}

/** A row that opens in place, for choices that most people never need. */
export function FoldRow({
  label,
  detail,
  icon,
  testID,
  children,
}: {
  label: string;
  /** What is chosen, or what is inside. */
  detail?: string;
  icon?: IconName;
  testID?: string;
  children: ReactNode;
}) {
  const { palette, type } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Press
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={detail}
        accessibilityState={{ expanded: open }}
        aria-expanded={open}
        testID={testID}
        onPress={() => setOpen(!open)}
      >
        <Row>
          {icon ? <Icon name={icon} size={24} color={palette.accent} /> : null}
          <View style={{ flex: 1, minHeight: 48, justifyContent: 'center' }}>
            <Text style={[type.body, { color: palette.ink }]}>{label}</Text>
            {detail ? (
              <Text style={[type.caption, { color: palette.inkMuted }]}>{detail}</Text>
            ) : null}
          </View>
          <Chevron open={open} testID={testID ? `${testID}-chevron` : undefined} />
        </Row>
      </Press>
      <Expand open={open}>
        <View style={{ backgroundColor: palette.glass }}>{children}</View>
      </Expand>
    </>
  );
}

/** Adjustable +/- control. */
function Stepper({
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
    <Press
      testID={`${testID}-${name}`}
      accessibilityRole="button"
      accessibilityLabel={`${name === 'inc' ? 'Increase' : 'Decrease'} ${label}`}
      accessibilityState={{ disabled: !enabled }}
      disabled={!enabled}
      onPress={onPress}
      style={{
        width: 48,
        height: 48,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 24,
        backgroundColor: palette.glassStrong,
        // Without an edge these vanish on the light sky.
        borderWidth: 1,
        borderColor: palette.inkFaint,
        opacity: enabled ? 1 : 0.35,
      }}
    >
      <Text style={{ fontSize: 24, color: palette.accent, lineHeight: 28 }}>{glyph}</Text>
    </Press>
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
      <Text
        style={[type.callout, timeText, { color: palette.ink, minWidth: 84, textAlign: 'center' }]}
      >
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
  return (
    <SegmentedControl
      accessibilityLabel={label}
      options={options}
      value={value}
      onChange={onChange}
      testIDPrefix={testIDPrefix}
      style={{ marginHorizontal: 16, marginVertical: 8 }}
    />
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
    <Press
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
    </Press>
  );
}
