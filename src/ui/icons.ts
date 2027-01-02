import type { AndroidSymbol, SFSymbol } from 'expo-symbols';

export type IconName =
  | 'today'
  | 'month'
  | 'calendar'
  | 'settings'
  | 'chevron'
  | 'external'
  | 'mail'
  | 'phone'
  | 'chat'
  | 'group'
  | 'camera'
  | 'video'
  | 'globe'
  | 'code'
  | 'info'
  | 'clear'
  | 'clearNight'
  | 'partlyCloudy'
  | 'cloud'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'snow'
  | 'thunder'
  | 'moon'
  | 'key'
  | 'search'
  | 'check'
  | 'add'
  | 'warning'
  | 'services'
  | 'repair'
  | 'space'
  | 'volunteer'
  | 'feedback'
  | 'give'
  | 'school'
  | 'document'
  | 'magazine'
  | 'announce'
  | 'edit'
  | 'heart'
  | 'home'
  | 'money'
  | 'share'
  | 'print';

type SymbolNames = { ios: SFSymbol; android: AndroidSymbol; web: AndroidSymbol };

export const ICONS: Record<IconName, SymbolNames> = {
  heart: { ios: 'heart', android: 'favorite', web: 'favorite' },
  home: { ios: 'house', android: 'home', web: 'home' },
  money: { ios: 'dollarsign.circle', android: 'payments', web: 'payments' },
  today: { ios: 'sun.max', android: 'wb_sunny', web: 'wb_sunny' },
  month: { ios: 'tablecells', android: 'table_rows', web: 'table_rows' },
  calendar: { ios: 'calendar', android: 'calendar_month', web: 'calendar_month' },
  settings: { ios: 'gearshape', android: 'settings', web: 'settings' },
  chevron: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
  external: { ios: 'arrow.up.right', android: 'open_in_new', web: 'open_in_new' },
  mail: { ios: 'envelope', android: 'mail', web: 'mail' },
  phone: { ios: 'phone', android: 'call', web: 'call' },
  chat: { ios: 'bubble.left.and.bubble.right', android: 'forum', web: 'forum' },
  group: { ios: 'person.3', android: 'groups', web: 'groups' },
  camera: { ios: 'camera', android: 'photo_camera', web: 'photo_camera' },
  video: { ios: 'play.rectangle', android: 'smart_display', web: 'smart_display' },
  globe: { ios: 'globe', android: 'language', web: 'language' },
  code: {
    ios: 'chevron.left.forwardslash.chevron.right',
    android: 'code',
    web: 'code',
  },
  info: { ios: 'info.circle', android: 'info', web: 'info' },
  clear: { ios: 'sun.max.fill', android: 'clear_day', web: 'clear_day' },
  clearNight: { ios: 'moon.stars.fill', android: 'nights_stay', web: 'nights_stay' },
  partlyCloudy: {
    ios: 'cloud.sun.fill',
    android: 'partly_cloudy_day',
    web: 'partly_cloudy_day',
  },
  cloud: { ios: 'cloud.fill', android: 'cloud', web: 'cloud' },
  fog: { ios: 'cloud.fog.fill', android: 'foggy', web: 'foggy' },
  drizzle: { ios: 'cloud.drizzle.fill', android: 'rainy_light', web: 'rainy_light' },
  rain: { ios: 'cloud.rain.fill', android: 'rainy', web: 'rainy' },
  snow: { ios: 'cloud.snow.fill', android: 'weather_snowy', web: 'weather_snowy' },
  thunder: { ios: 'cloud.bolt.rain.fill', android: 'thunderstorm', web: 'thunderstorm' },
  moon: { ios: 'moon.fill', android: 'bedtime', web: 'bedtime' },
  key: { ios: 'key', android: 'key', web: 'key' },
  search: { ios: 'magnifyingglass', android: 'search', web: 'search' },
  check: { ios: 'checkmark', android: 'check', web: 'check' },
  add: { ios: 'plus', android: 'add', web: 'add' },
  services: { ios: 'square.grid.2x2', android: 'apps', web: 'apps' },
  repair: { ios: 'wrench', android: 'build', web: 'build' },
  space: { ios: 'calendar.badge.plus', android: 'event_available', web: 'event_available' },
  volunteer: { ios: 'heart', android: 'volunteer_activism', web: 'volunteer_activism' },
  feedback: { ios: 'text.bubble', android: 'rate_review', web: 'rate_review' },
  give: { ios: 'gift', android: 'redeem', web: 'redeem' },
  school: { ios: 'graduationcap', android: 'school', web: 'school' },
  document: { ios: 'doc.text', android: 'description', web: 'description' },
  magazine: { ios: 'book', android: 'menu_book', web: 'menu_book' },
  announce: { ios: 'megaphone', android: 'campaign', web: 'campaign' },
  edit: { ios: 'pencil', android: 'edit', web: 'edit' },
  share: { ios: 'square.and.arrow.up', android: 'share', web: 'share' },
  print: { ios: 'printer', android: 'print', web: 'print' },
  warning: { ios: 'exclamationmark.triangle', android: 'warning', web: 'warning' },
};
