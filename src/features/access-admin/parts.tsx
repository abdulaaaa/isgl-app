// Pieces shared by the three manager screens.
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { AuthState } from '../../auth';
import { fobErrorReason } from '../../data/fobs';
import { BackBar } from '../../ui/BackBar';
import { Notice, TextField } from '../../ui/form';
import { Glass } from '../../ui/Glass';
import { Icon } from '../../ui/Icon';
import { ScreenBackground } from '../../ui/ScreenBackground';
import { Bone, Skeleton } from '../../ui/Skeleton';
import { fontFamily, useTheme } from '../../ui/theme';
import { END_CHOICES, type EndDateInput } from './endDate';
import { Press } from '../../ui/motion/Press';

/** A pushed page: the sky, a back button and scrolling content. */
export function Page({ title, children }: { title?: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <ScreenBackground sky>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
      >
        <BackBar title={title} />
        {children}
      </ScrollView>
    </ScreenBackground>
  );
}

export function Loading({ label }: { label: string }) {
  const { palette, tokens } = useTheme();
  return (
    <Skeleton label={label}>
      <Glass style={{ marginHorizontal: 16, marginTop: 16, paddingHorizontal: 16 }}>
        {[0, 1, 2, 3, 4].map((i) => (
          <View
            key={i}
            style={{
              paddingVertical: 16,
              gap: 8,
              borderTopWidth: i === 0 ? 0 : tokens.hairline,
              borderTopColor: palette.glassBorder,
            }}
          >
            <Bone width="50%" />
            <Bone width="30%" />
          </View>
        ))}
      </Glass>
    </Skeleton>
  );
}

/**
 * The page to show instead, or null to carry on. Who is a manager is never decided here: only the
 * server's answer says so, and after a refusal nothing else is shown.
 */
export function gate(auth: AuthState, error: unknown): ReactNode {
  if (auth.status === 'loading') {
    return (
      <Page>
        <Loading label="Checking your sign-in" />
      </Page>
    );
  }
  if (auth.status === 'signedOut') {
    return (
      <Page>
        <Notice
          title="Sign in to manage key fobs"
          action={{ label: 'Go to Services', onPress: () => router.push('/access') }}
        />
      </Page>
    );
  }
  if (fobErrorReason(error) === 'not-manager') {
    return (
      <Page>
        <Notice title="Only key fob managers can open this page." />
      </Page>
    );
  }
  return null;
}

/** Toggle buttons in a wrapping row. The chosen one has a tick and heavier text. */
export function Chips<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { key: T; label: string; count?: number }[];
  value: T | null;
  onChange: (key: T) => void;
}) {
  const { palette, type, tokens } = useTheme();
  return (
    <View
      role="group"
      aria-label={label}
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}
    >
      {options.map((o) => {
        const selected = o.key === value;
        const color = selected ? palette.accent : palette.ink;
        return (
          <Press
            key={o.key}
            accessibilityRole="button"
            accessibilityLabel={o.count === undefined ? o.label : `${o.label}, ${o.count}`}
            accessibilityState={{ selected }}
            aria-selected={selected}
            onPress={() => onChange(o.key)}
            style={{
              minHeight: tokens.minTouchTarget,
              paddingHorizontal: 14,
              paddingVertical: 8,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              borderRadius: tokens.radii.pill,
              borderWidth: 1,
              borderColor: selected ? palette.accent : palette.inkFaint,
              backgroundColor: palette.surface,
            }}
          >
            {selected ? <Icon name="check" size={14} color={color} /> : null}
            <Text
              style={[type.callout, { color }, selected && { fontFamily: fontFamily.semibold }]}
            >
              {o.count === undefined ? o.label : `${o.label} ${o.count}`}
            </Text>
          </Press>
        );
      })}
    </View>
  );
}

export function EndDateField({
  value,
  onChange,
  error,
}: {
  value: EndDateInput;
  onChange: (next: EndDateInput) => void;
  error?: string;
}) {
  const { palette, type } = useTheme();
  const box = (field: 'month' | 'day' | 'year', label: string, length: number) => (
    <TextField
      label={label}
      value={value[field]}
      onChangeText={(text) => onChange({ ...value, [field]: text })}
      keyboardType="number-pad"
      maxLength={length}
      style={{ flex: 1, minWidth: 80 }}
    />
  );
  return (
    <View style={{ gap: 8 }}>
      <Text style={[type.callout, { color: palette.ink }]}>End date</Text>
      <Chips
        label="End date"
        options={END_CHOICES}
        value={value.choice}
        onChange={(choice) => onChange({ ...value, choice })}
      />
      {value.choice === 'other' ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {box('month', 'Month', 2)}
          {box('day', 'Day', 2)}
          {box('year', 'Year', 4)}
        </View>
      ) : null}
      {error ? (
        <Text aria-live="polite" style={[type.caption, { color: palette.danger }]}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

export function TestLabel() {
  const { palette, type } = useTheme();
  return (
    <Text
      style={[
        type.caption,
        {
          color: palette.inkMuted,
          borderWidth: 1,
          borderColor: palette.inkFaint,
          borderRadius: 8,
          paddingHorizontal: 8,
          paddingVertical: 2,
          alignSelf: 'flex-start',
        },
      ]}
    >
      Test
    </Text>
  );
}
