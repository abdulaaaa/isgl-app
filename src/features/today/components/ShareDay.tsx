import { useEffect, useState } from 'react';
import { Platform, Text, View } from 'react-native';

import type { HijriDate } from '../../../domain/hijri';
import { Button } from '../../../ui/form';
import { shareText } from '../../../ui/shareText';
import { dayMessage } from '../shareDay';
import type { TodayRow } from '../viewModel';

const NOTICE_MS = 2000;

/** Sends the shown day's times to someone. */
export function ShareDay({
  date,
  hijri,
  rows,
}: {
  date: string;
  hijri: HijriDate | null;
  rows: TodayRow[];
}) {
  // A new object each time, so copying again restarts the 2 seconds.
  const [notice, setNotice] = useState<{ text: string } | null>(null);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  const onPress = () => {
    shareText(dayMessage(date, hijri, rows)).then(
      (how) => {
        if (how === 'copied') setNotice({ text: 'Copied, ready to paste' });
      },
      () => {
        // On phones the share menu says itself what went wrong.
        if (Platform.OS === 'web') setNotice({ text: 'Couldn\u2019t copy the times' });
      },
    );
  };

  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
      <Button
        kind="secondary"
        icon="share"
        label={notice?.text ?? 'Share these times'}
        onPress={onPress}
        testID="share-day"
      />
      {/* Read out from here: a button's changed label is not announced. */}
      <Text
        aria-live="polite"
        style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 }}
      >
        {notice?.text ?? ''}
      </Text>
    </View>
  );
}
