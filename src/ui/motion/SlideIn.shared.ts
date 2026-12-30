import type { ReactNode } from 'react';

/** How far it travels: enough to show the direction without crossing the screen. */
export const SLIDE_IN_PX = 48;

export type SlideInProps = {
  /** What is shown. A change slides the new content in. */
  id: string;
  /** Which way we moved: 1 comes in from the right, -1 from the left, 0 not at all. */
  direction: -1 | 0 | 1;
  /** Takes all the height there is, for a list that scrolls by itself. */
  fill?: boolean;
  children: ReactNode;
};
