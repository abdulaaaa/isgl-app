import { Canvas, LinearGradient, Rect, vec } from '@shopify/react-native-skia';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { MAX_CONTENT_WIDTH } from './tabs';
import { useTheme } from './theme';

/**
 * Sky-tinted page backdrop for every screen but Today (which draws the full live sky): a plain
 * vertical gradient from the palette's sky colours down to the background.
 */
export function ScreenBackground({ children }: { children?: ReactNode }) {
  const { palette } = useTheme();
  const [size, setSize] = useState({ width: 0, height: 0 });
  return (
    <View
      style={{ flex: 1, backgroundColor: palette.background }}
      onLayout={(e) => setSize(e.nativeEvent.layout)}
    >
      <View
        testID="screen-background"
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={StyleSheet.absoluteFill}
      >
        <Canvas style={StyleSheet.absoluteFill}>
          <Rect x={0} y={0} width={size.width} height={size.height}>
            <LinearGradient
              start={vec(0, 0)}
              end={vec(0, size.height)}
              colors={[palette.skyTop, palette.skyBottom, palette.background]}
              positions={[0, 0.55, 1]}
            />
          </Rect>
        </Canvas>
      </View>
      {/* Wide screens (web, tablets) get a centred phone-width column. */}
      <View style={{ flex: 1, width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center' }}>
        {children}
      </View>
    </View>
  );
}
