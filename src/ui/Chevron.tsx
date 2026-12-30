import { Icon } from './Icon';
import { Turn } from './motion/Turn';
import { useTheme } from './theme';

/** The arrow on something that opens in place: down when closed, turning up as it opens. */
export function Chevron({
  open,
  size = 22,
  testID,
}: {
  open: boolean;
  size?: number;
  testID?: string;
}) {
  const { palette } = useTheme();
  return (
    <Turn degrees={open ? -90 : 90} testID={testID}>
      <Icon name="chevron" size={size} color={palette.inkMuted} />
    </Turn>
  );
}
