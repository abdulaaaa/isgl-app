import type { ReactNode } from 'react';

/** Phones animate pushed pages themselves; PageIn.web.tsx does it for browsers. */
export function PageIn({ children }: { children: ReactNode; first?: boolean }) {
  return children;
}
