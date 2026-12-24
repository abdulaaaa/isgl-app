import type { ReactNode } from 'react';
import { View } from 'react-native';

import { LogoLink } from './Logo';

/**
 * The row at the very top of every page: the masjid logo on the left and the page's actions
 * (weather on Today, month arrows elsewhere) on the right. One component so every tab lines up.
 */
export function TopBar({ right }: { right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 8 }}>
      <View style={{ flex: 1, alignItems: 'flex-start' }}>
        <LogoLink height={34} testID="top-logo" />
      </View>
      {right}
    </View>
  );
}
