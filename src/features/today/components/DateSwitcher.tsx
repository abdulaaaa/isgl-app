import { formatHijri, type HijriDate } from '../../../domain/hijri';
import { Switcher } from '../../../ui/Switcher';
import { formatDateHeading } from '../viewModel';

/** "14 Rajab 1448 · calculated" */
export const hijriLine = (hijri: HijriDate) =>
  `${formatHijri(hijri)}${hijri.source === 'calculated' ? ' \u00b7 calculated' : ''}`;

/** The day whose times are below, with an arrow to the day before and after. */
export function DateSwitcher({
  date,
  hijri,
  isToday,
  onPrev,
  onNext,
  onToday,
}: {
  date: string;
  hijri: HijriDate | null;
  isToday: boolean;
  onPrev: () => void;
  onNext: () => void;
  /** Left out while today is shown. */
  onToday?: () => void;
}) {
  return (
    <Switcher
      title={isToday ? 'Today' : formatDateHeading(date)}
      details={[isToday ? formatDateHeading(date) : null, hijri ? hijriLine(hijri) : null]}
      previous={{ label: 'Previous day', onPress: onPrev }}
      next={{ label: 'Next day', onPress: onNext }}
      back={onToday ? { label: 'Back to today', onPress: onToday } : null}
    />
  );
}
