import { createContext } from 'react';
import type { SharedValue } from 'react-native-reanimated';

import type { MoonGap } from './geometry';

/** Lets Today tell the shared sky where it left room for the moon, and how far it has scrolled. */
export type MoonGapLink = {
  setGap: (gap: MoonGap) => void;
  scroll: SharedValue<number>;
};

export const MoonGapContext = createContext<MoonGapLink | null>(null);
