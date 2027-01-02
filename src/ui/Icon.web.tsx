import { useFonts } from 'expo-font';
import { Text, View, type ColorValue } from 'react-native';

import { ICONS, type IconName } from './icons';

export { ICONS, type IconName };

/**
 * Code points in assets/fonts/icons-subset.ttf: Material Symbols (Apache-2.0) cut down to the
 * icons this app uses, because the full font is about 1 MB. After adding an icon to icons.ts, add
 * its code point here (from expo-symbols/build/android/symbols.json) and rebuild the subset:
 *   pyftsubset node_modules/@expo-google-fonts/material-symbols/400Regular/MaterialSymbols_400Regular.ttf \
 *     --unicodes=<all code points> --layout-features= --no-hinting \
 *     --output-file=assets/fonts/icons-subset.ttf
 */
export const WEB_GLYPHS = {
  add: 0xe145,
  apps: 0xe5c3,
  bedtime: 0xef44,
  build: 0xe869,
  calendar_month: 0xebcc,
  call: 0xe0b0,
  campaign: 0xef49,
  check: 0xe5ca,
  chevron_right: 0xe5cc,
  clear_day: 0xf157,
  cloud: 0xe2bd,
  code: 0xe86f,
  description: 0xe873,
  edit: 0xe3c9,
  event_available: 0xe614,
  favorite: 0xe87d,
  foggy: 0xe818,
  forum: 0xe0bf,
  groups: 0xf233,
  home: 0xe88a,
  info: 0xe88e,
  key: 0xe73c,
  language: 0xe894,
  mail: 0xe158,
  menu_book: 0xea19,
  nights_stay: 0xea46,
  open_in_new: 0xe89e,
  partly_cloudy_day: 0xf172,
  payments: 0xef63,
  photo_camera: 0xe412,
  print: 0xe8ad,
  rainy: 0xf176,
  rainy_light: 0xf61e,
  rate_review: 0xe560,
  redeem: 0xe8b1,
  school: 0xe80c,
  search: 0xe8b6,
  settings: 0xe8b8,
  share: 0xe80d,
  smart_display: 0xf06a,
  table_rows: 0xf101,
  thunderstorm: 0xebdb,
  volunteer_activism: 0xea70,
  warning: 0xe002,
  wb_sunny: 0xe430,
  weather_snowy: 0xe2cd,
} as const;

const FONT = 'ISGLIcons';
const FONT_MAP = { [FONT]: require('../../assets/fonts/icons-subset.ttf') };

/** Decorative icon, hidden from screen readers. The box keeps its size while the font loads. */
export function Icon({
  name,
  size = 22,
  color,
}: {
  name: IconName;
  size?: number;
  color: ColorValue;
}) {
  const [loaded] = useFonts(FONT_MAP);
  return (
    <View aria-hidden style={{ width: size, height: size }}>
      {loaded ? (
        <Text style={{ fontFamily: FONT, fontSize: size, lineHeight: size, color }}>
          {String.fromCodePoint(WEB_GLYPHS[ICONS[name].web as keyof typeof WEB_GLYPHS])}
        </Text>
      ) : null}
    </View>
  );
}
