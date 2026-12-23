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
};

export const light: Palette = {
  name: 'light',
  scheme: 'light',
  background: '#F7FAFD',
  surface: '#FFFFFF',
  surfaceMuted: '#EDF2F8',
  ink: '#0B1B3A',
  inkMuted: '#475569',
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
};

export const dark: Palette = {
  name: 'dark',
  scheme: 'dark',
  background: '#0A1428',
  surface: '#111E38',
  surfaceMuted: '#18284A',
  ink: '#F2F5FA',
  inkMuted: '#A9B6CC',
  inkFaint: '#7482A0',
  accent: '#F0956F',
  accentInk: '#1A0D06',
  hairline: '#243455',
  focusRing: '#F0956F',
  danger: '#FF8A7A',
  skyTop: '#0A1428',
  skyBottom: '#0A1428',
  sun: '#E9C77B',
  moon: '#E8ECF4',
  star: '#FFFFFF',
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
  preDawn: night('preDawn', { skyTop: '#070E20', skyBottom: '#0E1A36', sun: '#E9C77B' }),
  fajrTwilight: night('fajrTwilight', { skyTop: '#101C3E', skyBottom: '#1B2B52', sun: '#E9C77B' }),
  sunrise: day('sunrise', {
    skyTop: '#F6D9C4',
    skyBottom: '#FBF3EC',
    sun: '#F2B96B',
    surfaceMuted: '#F5E9DF',
  }),
  morning: day('morning', { skyTop: '#C9E2F6', skyBottom: '#F4F9FD', sun: '#F0CF86' }),
  midday: day('midday', { skyTop: '#BCDCF5', skyBottom: '#F7FAFD', sun: '#F4D98F' }),
  afternoon: day('afternoon', { skyTop: '#CBE0F2', skyBottom: '#F8F9FB', sun: '#EFCB7C' }),
  goldenHour: day('goldenHour', {
    skyTop: '#F3DCB8',
    skyBottom: '#FCF5EA',
    sun: '#EDB760',
    surfaceMuted: '#F6EBDA',
  }),
  sunset: day('sunset', {
    skyTop: '#EBC3B0',
    skyBottom: '#FAF0EA',
    sun: '#E99A63',
    surfaceMuted: '#F4E4DB',
  }),
  eveningTwilight: night('eveningTwilight', {
    skyTop: '#2A2A57',
    skyBottom: '#1A2347',
    sun: '#E9C77B',
  }),
  night: night('night', { skyTop: '#0A1428', skyBottom: '#0F1B38', sun: '#E9C77B' }),
  lastThird: night('lastThird', { skyTop: '#050B1A', skyBottom: '#0B1630', sun: '#E9C77B' }),
};
