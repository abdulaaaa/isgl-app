import { Image, Platform, View, type ViewProps } from 'react-native';

import { MASJID } from '../config/masjid';
import { useTheme } from './theme';

const SOURCES = {
  full: {
    light: require('../../assets/brand/logo.png'),
    dark: require('../../assets/brand/logo-white.png'),
  },
  mark: {
    light: require('../../assets/brand/logo-mark.png'),
    dark: require('../../assets/brand/logo-mark-white.png'),
  },
} as const;

/** Width / height of each artwork, so callers only pick a height. */
export const LOGO_ASPECT = { full: 736 / 294, mark: 736 / 216 } as const;

/**
 * The masjid's logo. Its navy and green vanish on a night sky, so dark palettes get a white
 * version of the same artwork.
 */
export function Logo({
  variant = 'mark',
  height,
  testID,
}: {
  variant?: 'full' | 'mark';
  height: number;
  testID?: string;
}) {
  const { palette } = useTheme();
  return (
    <Image
      testID={testID}
      source={SOURCES[variant][palette.scheme]}
      accessibilityRole="image"
      accessibilityLabel={`${MASJID.name} logo`}
      resizeMode="contain"
      style={{ height, width: height * LOGO_ASPECT[variant] }}
    />
  );
}

/**
 * The logo; on the web it is also a link to ISGL's website. The phone apps show a plain image,
 * where a tap that leaves the app would be a surprise.
 */
export function LogoLink(props: Parameters<typeof Logo>[0]) {
  if (Platform.OS !== 'web') return <Logo {...props} />;
  // react-native-web turns a View with href into a real <a>; React Native's types don't list it.
  const link = {
    href: MASJID.contact.website,
    hrefAttrs: { target: '_blank', rel: 'noopener noreferrer' },
  } as ViewProps;
  return (
    <View
      {...link}
      accessibilityLabel={`${MASJID.name} website`}
      style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}
    >
      <Logo {...props} />
    </View>
  );
}
