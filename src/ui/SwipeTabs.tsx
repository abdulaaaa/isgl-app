import {
  createStandardRouterNavigator,
  TabRouter,
  unstable_useReconcileTabHistory as useReconcileTabHistory,
  type NavigatorContentProps,
} from 'expo-router';
import { useEffect } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { Pager, usePagerPosition } from './pager/Pager';
import { TabBar, TABS } from './tabs';

/** How long a page is in view before the pages next to it are made ready for a swipe. */
export const NEIGHBOUR_DELAY_MS = 1000;

type Content = NavigatorContentProps<
  { title?: string },
  Record<string, never>,
  object,
  { preload: (name: string) => void }
>;

/**
 * The tabs, side by side: swipe between them or tap one in the bar. Only the page in view is
 * made at first, so opening the app stays quick; its neighbours follow once it has settled.
 */
function SwipeTabsContent({ state, descriptors, actions, preload }: Content) {
  useReconcileTabHistory();
  const { width } = useWindowDimensions();
  // The router lists only the tabs made so far, in the order they were made.
  const focused = state.routes[state.index]?.name;
  const index = Math.max(
    0,
    TABS.findIndex((t) => t.name === focused),
  );
  const position = usePagerPosition(index);

  useEffect(() => {
    const timer = setTimeout(() => {
      for (const tab of [TABS[index + 1], TABS[index - 1]]) {
        if (tab && !state.routes.some((r) => r.name === tab.name)) preload(tab.name);
      }
    }, NEIGHBOUR_DELAY_MS);
    return () => clearTimeout(timer);
  }, [index, state.routes, preload]);

  const show = (i: number) => {
    const tab = TABS[i];
    if (tab && i !== index) actions.navigate(tab.name);
  };
  return (
    <View style={{ flex: 1 }}>
      <Pager index={index} onIndexChange={show} position={position} width={width}>
        {TABS.map((tab) => {
          const route = state.routes.find((r) => r.name === tab.name);
          return route ? descriptors[route.key]?.render() : null;
        })}
      </Pager>
      <TabBar index={index} position={position} onPress={show} />
    </View>
  );
}

export const SwipeTabs = createStandardRouterNavigator(SwipeTabsContent, TabRouter, {
  createProps: ({ dispatch }) => ({
    preload: (name: string) => dispatch({ type: 'PRELOAD', payload: { name } }),
  }),
});
