import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { appNow } from '../data/demoClock';

/**
 * Current time as a Date, ticking aligned to whole-interval boundaries. Recomputes immediately
 * when the app becomes active and pauses while backgrounded.
 */
export function useNow(intervalMs = 1000): Date {
  const [now, setNow] = useState(() => appNow());

  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout> | null = null;
    let interval: ReturnType<typeof setInterval> | null = null;

    const stop = () => {
      if (timeout) clearTimeout(timeout);
      if (interval) clearInterval(interval);
      timeout = null;
      interval = null;
    };
    const tick = () => setNow(appNow());
    const start = () => {
      stop();
      timeout = setTimeout(
        () => {
          tick();
          interval = setInterval(tick, intervalMs);
        },
        intervalMs - (Date.now() % intervalMs),
      );
    };

    start();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        tick();
        start();
      } else {
        stop();
      }
    });
    return () => {
      stop();
      sub.remove();
    };
  }, [intervalMs]);

  return now;
}
