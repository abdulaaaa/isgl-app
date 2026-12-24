import type { ColorValue } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { ICONS, type IconName } from './icons';

export { ICONS, type IconName };

// Decorative icon: hidden from screen readers; the fixed size box keeps layout
// stable while the web font loads.
export function Icon({
  name,
  size = 22,
  color,
}: {
  name: IconName;
  size?: number;
  color: ColorValue;
}) {
  return (
    <SymbolView
      name={ICONS[name]}
      size={size}
      tintColor={color}
      style={{ width: size, height: size }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}
