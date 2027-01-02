import type { SkyPhase } from '../theme';

/** How the light falls: the sky has eleven phases, the drawing three. */
export type Look = 'day' | 'golden' | 'night';

type Colors = {
  brick: string;
  brickShade: string;
  cream: string;
  trim: string;
  roof: string;
  dome: string;
  domeLight: string;
  crescent: string;
  wood: string;
  bark: string;
  window: string;
  door: string;
  lawn: string;
  lawnFar: string;
  far: string;
  tree: string;
  pine: string;
  sidewalk: string;
  road: string;
  lane: string;
  line: string;
  lamp: string;
  snow: string;
  sign: string;
  /** The shaded back of the porch. */
  porch: string;
  iron: string;
  notice: string;
  stop: string;
  parking: string;
  yellow: string;
  pink: string;
  /** Neighbours are paler and have no outlines, so the masjid stands out. */
  hall: string;
  hallRoof: string;
  stone: string;
  pane: string;
  house: string;
  houseRoof: string;
  leaves: string;
  blossom: string;
  /** Shadows, and how strong they are; sunlit edges. */
  shade: string;
  depth: number;
  light: string;
  /** 0 = lights off. */
  lights: number;
};

export const COLORS: Record<Look, Colors> = {
  day: {
    brick: '#B9593E',
    brickShade: '#A64C34',
    cream: '#E9CF9F',
    trim: '#F1E3C4',
    roof: '#5B6878',
    dome: '#2F6F5A',
    domeLight: '#4B8F77',
    crescent: '#2F6F5A',
    wood: '#A98256',
    bark: '#8F776C',
    window: '#40566F',
    door: '#8A5A33',
    lawn: '#8DB57C',
    lawnFar: '#A9C997',
    far: '#A9C3D6',
    tree: '#94B588',
    pine: '#3F6E55',
    sidewalk: '#E3E6E8',
    road: '#B3BCC6',
    lane: '#F0C04A',
    line: '#0B1B3A',
    lamp: '#FFFFFF',
    snow: '#FFFFFF',
    sign: '#F4F4F0',
    porch: '#C9A874',
    iron: '#1F2937',
    notice: '#BFDCEB',
    stop: '#C62F35',
    parking: '#3F9E57',
    yellow: '#E8B93A',
    pink: '#C45FA5',
    hall: '#C29A8C',
    hallRoof: '#95A1AF',
    stone: '#E4DCCD',
    pane: '#8090A3',
    house: '#EDF0F2',
    houseRoof: '#A3ADB9',
    leaves: '#9CBD90',
    blossom: '#E2BECD',
    shade: '#14183A',
    depth: 0.3,
    light: '#FFFFFF',
    lights: 0,
  },
  golden: {
    brick: '#9E4636',
    brickShade: '#8A3B2F',
    cream: '#E3B787',
    trim: '#F0CFA4',
    roof: '#4B4660',
    dome: '#2B5A50',
    domeLight: '#4C7C68',
    crescent: '#2B5A50',
    wood: '#8B6146',
    bark: '#8C6E6A',
    window: '#FFD27A',
    door: '#6E4330',
    lawn: '#8A8A62',
    lawnFar: '#A9A074',
    far: '#D49A92',
    tree: '#A98663',
    pine: '#3C5148',
    sidewalk: '#EBCDB9',
    road: '#B8979A',
    lane: '#F0C04A',
    line: '#2A1B3A',
    lamp: '#FFE2A0',
    snow: '#FFF3EA',
    sign: '#F6E3CF',
    porch: '#B98457',
    iron: '#2B2136',
    notice: '#D9C6BE',
    stop: '#B23A36',
    parking: '#568A4E',
    yellow: '#D99A35',
    pink: '#A84F7E',
    hall: '#B97C6B',
    hallRoof: '#85758A',
    stone: '#E6C4A6',
    pane: '#F0C389',
    house: '#EED2C0',
    houseRoof: '#9B828D',
    leaves: '#B08A62',
    blossom: '#D3A3A4',
    shade: '#2A0F33',
    depth: 0.34,
    light: '#FFE3B0',
    lights: 0.55,
  },
  night: {
    brick: '#553247',
    brickShade: '#472A40',
    cream: '#7C6A70',
    trim: '#93808A',
    roof: '#1E2847',
    dome: '#1F5150',
    domeLight: '#357070',
    crescent: '#FFE3A3',
    wood: '#4C3F52',
    bark: '#454A70',
    window: '#FFCF73',
    door: '#5A3B3C',
    lawn: '#16283F',
    lawnFar: '#1C3249',
    far: '#24315C',
    tree: '#1D3247',
    pine: '#142A38',
    sidewalk: '#3A4368',
    road: '#1B2346',
    lane: '#B9A46E',
    line: '#8FA3D6',
    lamp: '#FFE3A3',
    snow: '#A9B8DC',
    sign: '#C9C3CF',
    porch: '#5C4A50',
    iron: '#0A1022',
    notice: '#50648C',
    stop: '#8A3348',
    parking: '#2C6155',
    yellow: '#7D6A48',
    pink: '#5F4468',
    hall: '#2D2B4E',
    hallRoof: '#1B2347',
    stone: '#4B4C70',
    pane: '#1A2145',
    house: '#37426B',
    houseRoof: '#232D56',
    leaves: '#1D3049',
    blossom: '#473E60',
    shade: '#060A1E',
    depth: 0.42,
    light: '#9FB2EC',
    lights: 1,
  },
};

export const LOOKS: Record<SkyPhase, Look> = {
  preDawn: 'night',
  fajrTwilight: 'night',
  sunrise: 'golden',
  morning: 'day',
  midday: 'day',
  afternoon: 'day',
  goldenHour: 'golden',
  sunset: 'golden',
  eveningTwilight: 'night',
  night: 'night',
  lastThird: 'night',
};

export const BLACK_ROAD = { road: '#0B0A06', sidewalk: '#3A3320', lane: '#DAAA00' };

export const GLOW = '#FFCB6B';
