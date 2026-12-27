import { Text, type TextStyle } from 'react-native';

import { useTheme } from '../../../ui/theme';
import type { Congregation } from '../viewModel';

/** Under a Jumu'ah time: who speaks, and the topic when the masjid gives one. */
export function TalkLines({ talk, style }: { talk: Congregation; style: TextStyle }) {
  const { palette } = useTheme();
  const line = [style, { color: palette.inkMuted }];
  return (
    <>
      <Text style={line}>{`Khateeb: ${talk.khateeb}`}</Text>
      {talk.topic ? <Text style={line}>{`Topic: ${talk.topic}`}</Text> : null}
    </>
  );
}
