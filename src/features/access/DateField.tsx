// A day, shown as a field. The month opens below it and closes once a day is taken.
import { useState, type ComponentProps, type Ref } from 'react';
import { Text, View } from 'react-native';

import { Button } from '../../ui/form';
import { tokens, useTheme } from '../../ui/theme';
import { dateWords } from './items';
import { DayCalendar } from './RangeCalendar';
import { Press } from '../../ui/motion/Press';
import { Expand } from '../../ui/motion/Expand';

export function DateField({
  label,
  value,
  onChange,
  today,
  from,
  to,
  error,
  inputRef,
  onClear,
}: {
  label: string;
  value: string | null;
  onChange: (date: string | null) => void;
  today: string;
  /** The first and last days that can be chosen. */
  from: string;
  to: string;
  error?: string | null;
  inputRef?: Ref<{ focus: () => void }>;
  /** For days that needn't be chosen. */
  onClear?: () => void;
}) {
  const { palette, type } = useTheme();
  const [open, setOpen] = useState(false);
  const shown = value ? dateWords(value, true) : 'Choose a day';
  return (
    <View style={{ gap: 6 }}>
      <Text style={[type.callout, { color: palette.ink }]}>{label}</Text>
      <Press
        ref={inputRef as ComponentProps<typeof Press>['ref']}
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${shown}`}
        accessibilityHint={error ?? undefined}
        accessibilityState={{ expanded: open }}
        aria-expanded={open}
        onPress={() => setOpen(!open)}
        style={{
          minHeight: 52,
          justifyContent: 'center',
          paddingHorizontal: 16,
          borderRadius: tokens.radii.md,
          borderWidth: error || open ? 2 : 1,
          borderColor: error ? palette.danger : open ? palette.accent : palette.inkFaint,
          backgroundColor: palette.surface,
        }}
      >
        <Text style={[type.body, { color: value ? palette.ink : palette.inkMuted }]}>{shown}</Text>
      </Press>
      {error ? (
        <Text accessibilityLiveRegion="polite" style={[type.caption, { color: palette.danger }]}>
          {error}
        </Text>
      ) : null}
      {/* Wider than the form, so that seven days of 44 px fit a 320 px screen. */}
      <Expand open={open} style={{ marginHorizontal: -16 }}>
        <View>
          <DayCalendar
            single
            today={today}
            from={from}
            last={to}
            range={{ start: value, end: null }}
            canPick={(d) => d >= from && d <= to}
            onPick={(d) => {
              onChange(d);
              setOpen(false);
            }}
          />
          {value && onClear ? (
            <Button
              kind="quiet"
              label="Clear this day"
              onPress={() => {
                onClear();
                setOpen(false);
              }}
            />
          ) : null}
        </View>
      </Expand>
    </View>
  );
}
