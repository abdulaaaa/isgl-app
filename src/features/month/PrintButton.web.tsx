import { useEffect } from 'react';

import { Icon } from '../../ui/Icon';
import { Press } from '../../ui/motion/Press';
import { tokens, useTheme } from '../../ui/theme';
import { PRINT_CSS, PRINT_ID, printSheet } from './printSheet';
import { monthTitle, type MonthRow } from './table';

const SIZE = 48;

/**
 * Prints the month on one page. The page is added next to the app, hidden on screen, and the app is
 * hidden on paper. It stays until this button goes, because iPhones read it after print() returns.
 */
export function PrintButton({
  month,
  rows,
  today,
}: {
  month: string;
  rows: MonthRow[];
  today: string;
}) {
  const { palette } = useTheme();
  useEffect(() => () => document.getElementById(PRINT_ID)?.remove(), [month]);

  // Browsers inside other apps often can't print.
  if (typeof window.print !== 'function') return null;

  const onPress = () => {
    document.getElementById(PRINT_ID)?.remove();
    const page = document.createElement('div');
    page.id = PRINT_ID;
    page.innerHTML = `<style>${PRINT_CSS}</style>${printSheet(month, rows, today)}`;
    document.body.appendChild(page);
    window.print();
  };

  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={`Print ${monthTitle(month)}`}
      onPress={onPress}
      sink={0.88}
      style={{
        width: SIZE,
        height: SIZE,
        borderRadius: SIZE / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: palette.glassStrong,
        borderWidth: tokens.hairline,
        borderColor: palette.glassBorder,
      }}
    >
      <Icon name="print" size={24} color={palette.ink} />
    </Press>
  );
}
