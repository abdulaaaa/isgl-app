// Small pieces shared by the Access screens.
import { onlineManager } from '@tanstack/react-query';
import { useRef, useState, useSyncExternalStore } from 'react';
import { Linking, Text, View } from 'react-native';

import { Button } from '../../ui/form';
import { tokens, useTheme } from '../../ui/theme';
import { Press } from '../../ui/motion/Press';

/** Runs one call at a time, so a double tap sends once. */
export function useOnce() {
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const run = async (call: () => Promise<unknown>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      await call();
    } finally {
      running.current = false;
      setBusy(false);
    }
  };
  return [busy, run] as const;
}

const subscribeOnline = (changed: () => void) => onlineManager.subscribe(changed);
const isOnline = () => onlineManager.isOnline();

export const useOnline = () => useSyncExternalStore(subscribeOnline, isOnline, isOnline);

export function TextLink({ label, url }: { label: string; url: string }) {
  const { palette, type } = useTheme();
  return (
    <Press
      accessibilityRole="link"
      accessibilityLabel={label}
      onPress={() => void Linking.openURL(url).catch(() => undefined)}
      style={{ minHeight: tokens.minTouchTarget, justifyContent: 'center' }}
    >
      <Text style={[type.callout, { color: palette.accent, textDecorationLine: 'underline' }]}>
        {label}
      </Text>
    </Press>
  );
}

/** A button that asks "are you sure" in the page before doing anything. */
export function ConfirmButton({
  label,
  question,
  detail,
  confirmLabel = label,
  keepLabel = 'Keep it',
  busy = false,
  kind = 'quiet',
  onConfirm,
}: {
  label: string;
  question: string;
  detail?: string;
  confirmLabel?: string;
  keepLabel?: string;
  busy?: boolean;
  kind?: 'secondary' | 'quiet';
  onConfirm: () => void;
}) {
  const { palette, type } = useTheme();
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return <Button kind={kind} label={label} onPress={() => setAsking(true)} />;
  }
  return (
    <View style={{ gap: 8 }}>
      <View accessibilityLiveRegion="polite" style={{ gap: 4 }}>
        <Text style={[type.body, { color: palette.ink }]}>{question}</Text>
        {detail ? <Text style={[type.callout, { color: palette.inkMuted }]}>{detail}</Text> : null}
      </View>
      <Button kind="danger" label={confirmLabel} onPress={onConfirm} busy={busy} />
      <Button kind="secondary" label={keepLabel} onPress={() => setAsking(false)} disabled={busy} />
    </View>
  );
}
