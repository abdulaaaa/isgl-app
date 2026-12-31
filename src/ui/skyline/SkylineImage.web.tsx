import { Image, StyleSheet, View, type ImageStyle } from 'react-native';

import type { SkylineLayer } from './drawing';
import { FAR_RISE } from './motion';

/**
 * Web: ordinary images, so they show at once and need no Skia. CSS moves them, so nothing is
 * redrawn and no script runs: the trees sway, and the far campus rises into place as it
 * scrolls into view. Safari, and browsers without scroll-driven animations, show it in place.
 */
export function SkylineImage({
  layers,
  width,
  height,
}: {
  layers: SkylineLayer[];
  width: number;
  height: number;
}) {
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  // Safari on iPhone drew the rising campus in front of the masjid. Only Safari's engine, which
  // every browser on an iPhone uses, has GestureEvent.
  const rises = !('GestureEvent' in window);
  return (
    <View style={{ width, height }}>
      {layers.map(({ key, svg, top, height: tall, ground }) => (
        <Image
          key={key}
          testID={`skyline-${key}`}
          source={{ uri: `data:image/svg+xml,${encodeURIComponent(svg)}` }}
          style={[
            { position: 'absolute', left: 0, top, width, height: tall },
            ground === undefined ? null : { transformOrigin: `50% ${ground}px` },
            still
              ? null
              : key === 'far'
                ? rises && [styles.rise, scrolled]
                : key === 'treesBehind'
                  ? styles.swayBehind
                  : key === 'treesFront'
                    ? styles.swayFront
                    : null,
          ]}
        />
      ))}
    </View>
  );
}

// CSS that react-native-web passes through; React Native's types don't list it.
const scrolled = {
  animationTimeline: 'view()',
  animationRange: 'entry 0% entry 100%',
} as ImageStyle;

// Leaning mostly one way, with uneven gusts. Keyframes have to be plain CSS strings.
const sway = {
  '0%': { transform: 'skewX(0.6deg)' },
  '22%': { transform: 'skewX(-3deg)' },
  '38%': { transform: 'skewX(-1.3deg)' },
  '60%': { transform: 'skewX(-4deg)' },
  '80%': { transform: 'skewX(-0.5deg)' },
  '100%': { transform: 'skewX(0.6deg)' },
};
const swaying = (seconds: number, delay: number) =>
  ({
    animationKeyframes: sway,
    animationDuration: `${seconds}s`,
    animationDelay: `${delay}s`,
    animationIterationCount: 'infinite',
    animationTimingFunction: 'ease-in-out',
  }) as ImageStyle;

const styles = StyleSheet.create({
  swayBehind: swaying(8, -3),
  swayFront: swaying(6.5, 0),
  rise: {
    animationKeyframes: {
      from: { transform: `translateY(${FAR_RISE}px)` },
      to: { transform: 'translateY(0px)' },
    },
    animationTimingFunction: 'linear',
    animationFillMode: 'both',
  } as ImageStyle,
});
