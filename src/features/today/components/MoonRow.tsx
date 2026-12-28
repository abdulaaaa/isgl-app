import { View } from 'react-native';

import { moonSummary } from '../../../domain/moonPhase';
import type { SkyState } from '../../../domain/sky';
import { useTheme } from '../../../ui/theme';
import { Chip } from './Chip';

/** Tonight's moon by name, at the end of Today so the timetable comes first. Night only. */
export function MoonRow({ sky }: { sky: SkyState }) {
  const { tokens } = useTheme();
  const moon = moonSummary(sky.moon.phase, sky.moon.illumination);
  return (
    <View
      style={{
        flexDirection: 'row',
        marginHorizontal: tokens.spacing[4],
        marginTop: tokens.spacing[3],
      }}
    >
      <Chip
        testID="moon-chip"
        icon="moon"
        text={`${moon.name} \u00b7 ${moon.percentLit}%`}
        label={moon.a11y}
      />
    </View>
  );
}
