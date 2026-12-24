import type { QueryClient } from '@tanstack/react-query';
import { createContext, useContext, useEffect } from 'react';

/** What to do when a screen comes into view. A no-op outside <QueryProvider>. */
export const ScreenFocusContext = createContext<() => void>(() => {});

/** Re-reads whatever is on screen and past its stale time, joining reads already under way. */
export function refetchStaleActive(client: QueryClient): void {
  void client.refetchQueries({ type: 'active', stale: true }, { cancelRefetch: false });
}

/** Tabs stay mounted, so mounting alone never re-reads when you switch back to one. */
export function useScreenFocusRefetch(focused: boolean): void {
  const onFocus = useContext(ScreenFocusContext);
  useEffect(() => {
    if (focused) onFocus();
  }, [focused, onFocus]);
}
