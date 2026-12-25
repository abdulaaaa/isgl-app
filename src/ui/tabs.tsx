import { Platform, View, type ColorValue, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from './Icon';
import { fontFamily, type Palette, type Tokens } from './theme';

export const TABS = [
  { name: 'index', title: 'Today', icon: 'today' },
  { name: 'month', title: 'Month', icon: 'month' },
  { name: 'calendar', title: 'Calendar', icon: 'calendar' },
  { name: 'access', title: 'Services', icon: 'services' },
  { name: 'settings', title: 'Settings', icon: 'settings' },
] as const satisfies readonly { name: string; title: string; icon: IconName }[];

export const TAB_ICON_SIZE = 20;
// The icon slot is trimmed so icon plus label fit inside the pill.
export const TAB_ICON_SLOT = 22;

export const TAB_BAR_HEIGHT = 64;
export const TAB_BAR_MARGIN = 16;
const TAB_BAR_GAP = 16;
const MIN_BOTTOM_INSET = 12;

function bottomOffset(inset: number) {
  return Math.max(inset, MIN_BOTTOM_INSET);
}

/** Space a screen must leave at the bottom so content clears the floating tab bar. */
export function tabBarClearance(bottomInset: number) {
  return TAB_BAR_HEIGHT + bottomOffset(bottomInset) + TAB_BAR_GAP;
}

export function useTabBarClearance() {
  return tabBarClearance(useSafeAreaInsets().bottom);
}

const webBlur =
  Platform.OS === 'web' ? ({ backdropFilter: 'blur(24px) saturate(160%)' } as ViewStyle) : null;

/** Below this width five labels only fit with the bar pulled out towards the edges. */
const NARROW_WIDTH = 360;

/** Content and the tab bar never grow wider than a large phone; wide screens centre them. */
export const MAX_CONTENT_WIDTH = 560;

/** Side inset that keeps a bar of at most MAX_CONTENT_WIDTH centred on wide screens. */
export function barSideInset(windowWidth: number): number {
  return Math.max(TAB_BAR_MARGIN, (windowWidth - MAX_CONTENT_WIDTH) / 2);
}

/** Floating glass pill, lifted above the home indicator. */
export function tabBarScreenOptions(
  palette: Palette,
  tokens: Tokens,
  bottomInset: number,
  windowWidth = 0,
) {
  const pill = tokens.radii.pill;
  const narrow = windowWidth > 0 && windowWidth < NARROW_WIDTH;
  const side = narrow ? TAB_BAR_MARGIN / 2 : barSideInset(windowWidth);
  return {
    headerShown: false,
    tabBarActiveTintColor: palette.accent,
    tabBarInactiveTintColor: palette.inkMuted,
    tabBarActiveBackgroundColor: `${palette.accent}26`,
    tabBarStyle: {
      position: 'absolute',
      left: side,
      right: side,
      bottom: bottomOffset(bottomInset),
      height: TAB_BAR_HEIGHT,
      paddingTop: 0,
      paddingBottom: 0,
      paddingHorizontal: narrow ? 2 : 4,
      borderRadius: pill,
      borderTopWidth: 0,
      borderWidth: tokens.hairline,
      borderColor: palette.glassBorder,
      backgroundColor: palette.glass,
      elevation: 0,
      ...tokens.elevation.glow,
      ...webBlur,
    } as ViewStyle,
    // Fill and blur come from the bar style; this keeps the pill clipped when the system adds one.
    tabBarBackground: () => (
      <View
        testID="tab-bar-glass"
        style={{ flex: 1, borderRadius: pill, backgroundColor: palette.glass }}
      />
    ),
    // 64 px bar - 2 x 5 px margins leaves 54 px: icon slot (22) + gap + 16 px label fit unclipped.
    tabBarItemStyle: {
      borderRadius: pill,
      overflow: 'hidden',
      marginVertical: 5,
      marginHorizontal: narrow ? 0 : 1,
      paddingVertical: 0,
      justifyContent: 'center',
    } as ViewStyle,
    tabBarIconStyle: { height: TAB_ICON_SLOT },
    // The bar has a fixed height: scaled labels would be cut off. Each tab keeps its icon and
    // accessible name.
    tabBarAllowFontScaling: false,
    tabBarLabelStyle: {
      fontFamily: fontFamily.semibold,
      fontSize: 11,
      lineHeight: 14,
      marginTop: 2,
    },
  } as const;
}

// The tab bar passes the active or inactive tint; the label below the icon names the tab, so the
// icon itself stays hidden from screen readers.
export function tabBarIcon(name: IconName) {
  return function TabBarIcon({ color }: { focused: boolean; color: ColorValue; size: number }) {
    return <Icon name={name} size={TAB_ICON_SIZE} color={color} />;
  };
}
