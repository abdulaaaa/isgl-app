export type SkyPhase =
  | 'preDawn'
  | 'fajrTwilight'
  | 'sunrise'
  | 'morning'
  | 'midday'
  | 'afternoon'
  | 'goldenHour'
  | 'sunset'
  | 'eveningTwilight'
  | 'night'
  | 'lastThird';

export type Palette = {
  name: string;
  scheme: 'light' | 'dark';
  background: string;
  surface: string;
  surfaceMuted: string;
  ink: string;
  inkMuted: string;
  inkFaint: string;
  accent: string;
  accentInk: string;
  hairline: string;
  focusRing: string;
  danger: string;
  skyTop: string;
  skyBottom: string;
  sun: string;
  moon: string;
  star: string;
  /** Translucent card fill over the sky (#RRGGBBAA). */
  glass: string;
  /** Stronger fill for the highlighted card (the current prayer). */
  glassStrong: string;
  /** Hairline edge that catches the light on glass. */
  glassBorder: string;
  /** Keeps the sky black and its clouds gold, whatever the weather. */
  blackAndGold?: true;
};

export const light: Palette = {
  name: 'light',
  scheme: 'light',
  background: '#F7FAFD',
  surface: '#FFFFFF',
  surfaceMuted: '#EDF2F8',
  ink: '#0B1B3A',
  inkMuted: '#3D4A5E',
  inkFaint: '#78859A',
  accent: '#B04A28',
  accentInk: '#FFFFFF',
  hairline: '#D9E1EC',
  focusRing: '#B04A28',
  danger: '#B42318',
  skyTop: '#CFE4F7',
  skyBottom: '#F7FAFD',
  sun: '#E9C77B',
  moon: '#E8ECF4',
  star: '#FFFFFF',
  glass: '#FFFFFF8C',
  glassStrong: '#FFFFFFD9',
  glassBorder: '#FFFFFFB3',
};

export const dark: Palette = {
  name: 'dark',
  scheme: 'dark',
  background: '#0A1428',
  surface: '#111E38',
  surfaceMuted: '#18284A',
  ink: '#F2F5FA',
  inkMuted: '#BCC6DB',
  inkFaint: '#7482A0',
  accent: '#F0956F',
  accentInk: '#1A0D06',
  hairline: '#243455',
  focusRing: '#F0956F',
  danger: '#FF8A7A',
  skyTop: '#0A1428',
  skyBottom: '#0A1428',
  sun: '#E9C77B',
  moon: '#F1F3F9',
  star: '#FFFFFF',
  glass: '#FFFFFF12',
  glassStrong: '#FFFFFF24',
  glassBorder: '#FFFFFF1F',
};

/** Purdue's black and gold: the hidden theme behind five quick taps on Dark in Settings. */
export const purdue: Palette = {
  ...dark,
  name: 'purdue',
  background: '#000000',
  surface: '#0B0A06',
  surfaceMuted: '#221C0A',
  ink: '#FFFFFF',
  inkMuted: '#E6CF86',
  inkFaint: '#A98F45',
  accent: '#DAAA00',
  accentInk: '#000000',
  hairline: '#4A3C10',
  focusRing: '#DAAA00',
  skyTop: '#000000',
  skyBottom: '#000000',
  sun: '#DAAA00',
  moon: '#F2DA8A',
  star: '#F2DA8A',
  glass: '#E09A0014',
  glassStrong: '#E09A0033',
  glassBorder: '#DAAA0073',
  blackAndGold: true,
};

type DayOverrides = Pick<Palette, 'skyTop' | 'skyBottom' | 'sun'> & Partial<Palette>;

const day = (name: string, o: DayOverrides): Palette => ({
  ...light,
  name,
  background: o.skyBottom,
  ...o,
});

const night = (name: string, o: DayOverrides): Palette => ({
  ...dark,
  name,
  background: o.skyBottom,
  ...o,
});

export const skyPalettes: Record<SkyPhase, Palette> = {
  preDawn: night('preDawn', { skyTop: '#060A1F', skyBottom: '#151B44', sun: '#E9C77B' }),
  fajrTwilight: night('fajrTwilight', {
    skyTop: '#0E1640',
    skyBottom: '#2A2556',
    sun: '#F2C38A',
    surface: '#1B2150',
    surfaceMuted: '#262C5E',
  }),
  sunrise: day('sunrise', {
    skyTop: '#F7C6A3',
    skyBottom: '#FCEFE6',
    sun: '#F5A960',
    surfaceMuted: '#F7E4D6',
  }),
  morning: day('morning', { skyTop: '#A9D3F5', skyBottom: '#EFF6FC', sun: '#F6D58A' }),
  midday: day('midday', { skyTop: '#9CCBF3', skyBottom: '#F2F8FD', sun: '#FBE3A0' }),
  afternoon: day('afternoon', { skyTop: '#B5D6F1', skyBottom: '#F5F7FA', sun: '#F3CF80' }),
  goldenHour: day('goldenHour', {
    skyTop: '#F4CF9C',
    skyBottom: '#FCF2E3',
    sun: '#F0A648',
    surfaceMuted: '#F7E7CF',
  }),
  sunset: day('sunset', {
    skyTop: '#EDB49F',
    skyBottom: '#FAEDE7',
    sun: '#EB8A55',
    surfaceMuted: '#F5E0D6',
  }),
  eveningTwilight: night('eveningTwilight', {
    skyTop: '#1E1A4A',
    skyBottom: '#30265A',
    sun: '#E9C77B',
    surface: '#2A2456',
    surfaceMuted: '#352D62',
  }),
  night: night('night', { skyTop: '#070C24', skyBottom: '#121B3F', sun: '#E9C77B' }),
  lastThird: night('lastThird', { skyTop: '#03051A', skyBottom: '#0E1434', sun: '#E9C77B' }),
};
