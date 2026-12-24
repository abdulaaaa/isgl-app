import { Switch } from 'react-native';

import { useTheme } from './theme';

export type ToggleProps = {
  value: boolean;
  onValueChange: (value: boolean) => void;
  accessibilityLabel: string;
  testID?: string;
  disabled?: boolean;
};

/** An on/off switch: the platform's own on phones, drawn by Toggle.web.tsx in browsers. */
export function Toggle(props: ToggleProps) {
  const { palette } = useTheme();
  return <Switch {...props} trackColor={{ true: palette.accent, false: palette.glassStrong }} />;
}
