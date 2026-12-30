import { useIsFocused } from 'expo-router';
import { useLayoutEffect, useRef, type ReactNode, type ComponentRef } from 'react';
import { Platform, View } from 'react-native';

import { useScreenFocusRefetch } from '../hooks/useScreenFocusRefetch';

/**
 * A tab page. The pages next to the current one are drawn too, ready to be swiped in, but they
 * are out of sight, so screen readers and the keyboard must not wander into them.
 */
export function FocusedOnly({ children }: { children: ReactNode }) {
  const focused = useIsFocused();
  useScreenFocusRefetch(focused);
  const box = useRef<ComponentRef<typeof View>>(null);
  useLayoutEffect(() => {
    // react-native-web has no prop for it.
    if (Platform.OS === 'web') (box.current as unknown as HTMLElement).inert = !focused;
  }, [focused]);
  return (
    <View ref={box} testID="focus-gate" aria-hidden={!focused} style={{ flex: 1 }}>
      {children}
    </View>
  );
}
