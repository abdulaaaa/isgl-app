import { useMemo } from 'react';
import { useWindowDimensions, View } from 'react-native';

import type { Crowd } from '../../domain/crowd';
import type { SkyState } from '../../domain/sky';
import type { Weather } from '../../domain/weather';
import { moonTerminator, placeMoon, skyMoonRadius } from '../sky/geometry';
import { lookForWeather } from '../sky/weatherLook';
import { MAX_CONTENT_WIDTH, useTabBarClearance } from '../tabs';
import { useTheme } from '../theme';
import { LOOKS } from './colors';
import { MOON_RADIUS, skylineHeight, skylineLayers } from './drawing';
import { SkylineImage } from './SkylineImage';

/** Clouds thicker than this hide the moon over the masjid. */
const CLOUDED = 0.85;
/** Cars park elsewhere every time the app is opened, and stay put for as long as it is open. */
const CARS = Math.floor(Math.random() * 2 ** 32);

/** ISGL's building at the end of a page, with the street running under the tab bar. */
export function Skyline({
  sky,
  weather,
  crowd,
}: {
  sky: SkyState;
  weather: Weather | null;
  crowd: Crowd;
}) {
  const { palette } = useTheme();
  const { width, height: windowHeight } = useWindowDimensions();
  const below = useTabBarClearance();
  const { phase, moon, sun } = sky;
  // On phones the sky leaves its moon out, because text would scroll over it, so it is drawn here.
  // A wide window already shows it beside the page.
  const beside =
    placeMoon(
      moon.altitudeDeg,
      skyMoonRadius(width, windowHeight),
      width,
      windowHeight,
      MAX_CONTENT_WIDTH,
    ).where === 'beside';
  const clouded = lookForWeather(weather, phase).cloudCover > CLOUDED;
  const lit =
    moon.aboveHorizon && !sun.aboveHorizon && !beside && !clouded
      ? moonTerminator(moon.illumination, moon.waxing, MOON_RADIUS).path
      : '';
  const snow = weather?.condition === 'snow';
  // The tab bar is see-through and floats over the road, so the dark
  // appearance needs the dark road, even by day.
  const drawnPhase = palette.scheme === 'dark' && LOOKS[phase] !== 'night' ? 'night' : phase;
  const layers = useMemo(
    () =>
      skylineLayers({
        phase: drawnPhase,
        snow,
        moon: lit ? { path: lit, color: palette.moon } : null,
        width,
        below,
        cars: CARS,
        crowd,
        blackRoad: palette.blackAndGold,
      }),
    [drawnPhase, snow, lit, palette.moon, palette.blackAndGold, width, below, crowd],
  );
  const height = skylineHeight(width, below);
  return (
    <View
      testID="skyline"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
      style={{ width, height, marginTop: 'auto' }}
    >
      <SkylineImage layers={layers} width={width} height={height} />
    </View>
  );
}
