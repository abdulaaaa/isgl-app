// Today's door PIN. It lives only in this component's state: never cached, logged or put in a URL.
import { formatInTimeZone } from 'date-fns-tz';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, Platform, Text, View } from 'react-native';

import type { ViewPinReply } from '../../../shared/fobReplies';
import { FOB_TIME_ZONE } from '../../../shared/fobs';
import { fobErrorMessage, viewVisitorPin } from '../../data/fobs';
import { Button, Notice } from '../../ui/form';
import { timeText, useTheme } from '../../ui/theme';
import { useOnce } from './parts';

const describe = ({ pin, validUntil }: ViewPinReply) =>
  `Door PIN ${pin.split('').join(' ')}, valid until ${until(validUntil)}`;
/** Midnight is written as the minute before, so it isn't taken for the night before. */
function until(validUntil: number) {
  const time = formatInTimeZone(validUntil, FOB_TIME_ZONE, 'h:mm a');
  return time === '12:00 AM' ? '11:59 PM' : time;
}

export function VisitPin({ requestId }: { requestId: string }) {
  const { palette, type } = useTheme();
  const [shown, setShown] = useState<ViewPinReply | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, once] = useOnce();
  // Raised each time the PIN is cleared, so a reply still on its way is thrown away.
  const generation = useRef(0);

  const clear = useCallback(() => {
    generation.current += 1;
    setShown(null);
  }, []);

  useFocusEffect(useCallback(() => clear, [clear]));

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') clear();
    });
    return () => sub.remove();
  }, [clear]);

  useEffect(() => {
    if (!shown) return;
    const timer = setTimeout(clear, Math.max(0, shown.validUntil - Date.now()));
    return () => clearTimeout(timer);
  }, [shown, clear]);

  const show = () =>
    once(async () => {
      const asked = generation.current;
      setError(null);
      try {
        const reply = await viewVisitorPin(requestId);
        if (asked !== generation.current || reply.validUntil <= Date.now()) return;
        setShown(reply);
        AccessibilityInfo.announceForAccessibility(describe(reply));
      } catch (e) {
        setError(fobErrorMessage(e));
      }
    });

  return (
    <View accessibilityLiveRegion="polite" style={{ gap: 12 }}>
      {shown ? (
        <>
          <View
            accessible
            accessibilityLabel={describe(shown)}
            // Browsers only read a label on an element with a role.
            role={Platform.OS === 'web' ? 'img' : undefined}
            style={{ alignItems: 'center' }}
          >
            <Text style={[type.numeral, timeText, { color: palette.ink }]}>{shown.pin}</Text>
            <Text style={[type.callout, { color: palette.inkMuted }]}>
              {`Valid until ${until(shown.validUntil)}`}
            </Text>
          </View>
          <Button kind="secondary" label="Hide" onPress={clear} />
        </>
      ) : (
        <Button label={'Show today\u2019s door PIN'} onPress={() => void show()} busy={busy} />
      )}
      {error ? <Notice tone="bad" title={error} /> : null}
    </View>
  );
}
