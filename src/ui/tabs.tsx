import type { ColorValue } from 'react-native';

import { Icon, type IconName } from './Icon';

export const TABS = [
  { name: 'index', title: 'Today', icon: 'today' },
  { name: 'month', title: 'Month', icon: 'month' },
  { name: 'calendar', title: 'Calendar', icon: 'calendar' },
  { name: 'settings', title: 'Settings', icon: 'settings' },
] as const satisfies readonly { name: string; title: string; icon: IconName }[];

export const TAB_ICON_SIZE = 20;
// The tab bar is 49 px tall; its default 28 px icon slot plus the label overflowed it on phones.
export const TAB_ICON_SLOT = 22;

// The tab bar passes the active or inactive tint; the label below the icon names the tab, so the
// icon itself stays hidden from screen readers.
export function tabBarIcon(name: IconName) {
  return function TabBarIcon({ color }: { focused: boolean; color: ColorValue; size: number }) {
    return <Icon name={name} size={TAB_ICON_SIZE} color={color} />;
  };
}
