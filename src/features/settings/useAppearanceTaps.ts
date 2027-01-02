import { useRef } from 'react';

import { useSettings, type SettingsData } from '../../state/settings';

const TAPS = 5;
const WITHIN_MS = 2000;
/** Taps just after the switch are the end of the same burst, not someone leaving again. */
const SETTLE_MS = 1000;

/** Chooses the appearance. Five quick taps on Dark turn on the Purdue colours instead. */
export function useAppearanceTaps() {
  const setAppearance = useSettings((s) => s.setAppearance);
  const setPurdue = useSettings((s) => s.setPurdue);
  const taps = useRef<number[]>([]);
  const switchedAt = useRef(-Infinity);

  return (choice: SettingsData['appearance']) => {
    const now = Date.now();
    if (choice === 'dark' && now - switchedAt.current < SETTLE_MS) return;
    taps.current = choice === 'dark' ? [...taps.current, now].slice(-TAPS) : [];
    setAppearance(choice);
    if (taps.current.length === TAPS && now - taps.current[0]! <= WITHIN_MS) {
      taps.current = [];
      switchedAt.current = now;
      setPurdue(true);
    }
  };
}
