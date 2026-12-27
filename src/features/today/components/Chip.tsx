import { Text, View } from 'react-native';

import { Glass } from '../../../ui/Glass';
import { Icon, type IconName } from '../../../ui/Icon';
import { useTheme } from '../../../ui/theme';

/** A small glass label with an icon, for the weather and the moon. */
export function Chip({
  icon,
  text,
  label,
  testID,
}: {
  icon: IconName;
  text: string;
  label: string;
  testID?: string;
}) {
  const { palette, type, tokens } = useTheme();
  return (
    <Glass radius={tokens.radii.pill} testID={testID}>
      <View
        accessible
        accessibilityLabel={label}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: tokens.spacing[2],
          paddingHorizontal: tokens.spacing[3],
          minHeight: 36,
        }}
      >
        <Icon name={icon} size={16} color={palette.ink} />
        <Text style={[type.caption, { color: palette.ink }]}>{text}</Text>
      </View>
    </Glass>
  );
}
