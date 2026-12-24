import { useIsFocused } from 'expo-router';
import type { ReactNode } from 'react';
import { View } from 'react-native';

/**
 * Tab pages are transparent so they all sit on the one shared sky. That means a tab you have
 * left would show through the current one, so only the focused tab is displayed.
 */
export function FocusedOnly({ children }: { children: ReactNode }) {
  const focused = useIsFocused();
  return (
    <View testID="focus-gate" style={{ flex: 1, display: focused ? 'flex' : 'none' }}>
      {children}
    </View>
  );
}
