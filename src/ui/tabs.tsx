import { Platform, Text, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from './Icon';
import { Press } from './motion/Press';
import { PagerIndicator, type PagerPosition } from './pager/Pager';
import { fontFamily, useTheme } from './theme';

/** Left to right, which is also the order of swiping. */
export const TABS = [
  { name: 'index', title: 'Today', icon: 'today' },
  { name: 'calendar', title: 'Calendar', icon: 'calendar' },
  { name: 'access', title: 'Services', icon: 'services' },
  { name: 'settings', title: 'Settings', icon: 'settings' },
] as const satisfies readonly { name: string; title: string; icon: IconName }[];

export const TAB_ICON_SIZE = 26;
export const TAB_BAR_HEIGHT = 72;
const TAB_BAR_MARGIN = 16;
const TAB_BAR_GAP = 16;
const TAB_BAR_PADDING = 5;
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

/** Below this width the labels only fit with the bar pulled out towards the edges. */
const NARROW_WIDTH = 360;

/** Content and the tab bar never grow wider than a large phone; wide screens centre them. */
export const MAX_CONTENT_WIDTH = 560;

/** Side inset that keeps a bar of at most MAX_CONTENT_WIDTH centred on wide screens. */
export function barSideInset(windowWidth: number): number {
  if (windowWidth < NARROW_WIDTH) return TAB_BAR_MARGIN / 2;
  return Math.max(TAB_BAR_MARGIN, (windowWidth - MAX_CONTENT_WIDTH) / 2);
}

/** Width of one tab. */
export function tabWidth(windowWidth: number, hairline: number): number {
  const bar = windowWidth - 2 * barSideInset(windowWidth);
  return (bar - 2 * (TAB_BAR_PADDING + hairline)) / TABS.length;
}

/**
 * Floating glass pill, lifted above the home indicator. The highlight slides along with the
 * pages, so it follows a swipe and runs across to a tab that is tapped.
 */
export function TabBar({
  index,
  position,
  onPress,
}: {
  index: number;
  position: PagerPosition;
  onPress: (index: number) => void;
}) {
  const { palette, tokens } = useTheme();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const side = barSideInset(width);
  const step = tabWidth(width, tokens.hairline);
  return (
    <View
      testID="tab-bar"
      role="tablist"
      style={[
        {
          position: 'absolute',
          left: side,
          right: side,
          bottom: bottomOffset(insets.bottom),
          height: TAB_BAR_HEIGHT,
          padding: TAB_BAR_PADDING,
          flexDirection: 'row',
          borderRadius: tokens.radii.pill,
          borderWidth: tokens.hairline,
          borderColor: palette.glassBorder,
          // Opaque enough that what scrolls underneath never mixes with the labels.
          backgroundColor: palette.glassStrong,
        },
        tokens.elevation.glow,
        webBlur,
      ]}
    >
      <PagerIndicator
        position={position}
        step={step}
        style={{
          position: 'absolute',
          left: TAB_BAR_PADDING,
          top: TAB_BAR_PADDING,
          bottom: TAB_BAR_PADDING,
          width: step,
          borderRadius: tokens.radii.pill,
          backgroundColor: `${palette.accent}2B`,
        }}
      />
      {TABS.map((tab, i) => {
        const selected = i === index;
        return (
          <Press
            key={tab.name}
            role="tab"
            aria-selected={selected}
            accessibilityLabel={tab.title}
            // A browser reports a tap only after the finger is up. Nothing scrolls under the bar,
            // so the page can turn on touch. The tap itself still counts, for keyboards and
            // screen readers; by then it is the tab in view and does nothing more.
            onPressIn={Platform.OS === 'web' ? () => onPress(i) : undefined}
            onPress={() => onPress(i)}
            sink={0.9}
            style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 }}
          >
            <Icon
              name={tab.icon}
              size={TAB_ICON_SIZE}
              color={selected ? palette.accent : palette.inkMuted}
            />
            {/* The bar has a fixed height: scaled labels would be cut off. */}
            <Text
              allowFontScaling={false}
              numberOfLines={1}
              style={{
                fontFamily: fontFamily.semibold,
                fontSize: 14,
                lineHeight: 18,
                color: selected ? palette.ink : palette.inkMuted,
              }}
            >
              {tab.title}
            </Text>
          </Press>
        );
      })}
    </View>
  );
}
