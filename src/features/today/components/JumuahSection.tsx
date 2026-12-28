import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Glass } from '../../../ui/Glass';
import { timeText, useTheme } from '../../../ui/theme';
import { spokenTalk, type Congregation, type JumuahInfo } from '../viewModel';
import { TalkLines } from './TalkLines';

function CongregationRow({ congregation: c }: { congregation: Congregation }) {
  const { palette, type } = useTheme();
  return (
    <View accessible accessibilityLabel={`${c.label} ${c.time}, ${spokenTalk(c)}`}>
      <View style={{ flexDirection: 'row' }}>
        <Text style={[type.body, { flex: 1, color: palette.ink }]}>{c.label}</Text>
        <Text style={[type.body, timeText, { color: palette.ink }]}>{c.time}</Text>
      </View>
      <TalkLines talk={c} style={type.caption} />
    </View>
  );
}

/** Open card on the Friday itself; on other days a row that drops down to the same details. */
export function JumuahSection({ info, prominent }: { info: JumuahInfo; prominent: boolean }) {
  const { palette, type, tokens } = useTheme();
  const [open, setOpen] = useState(false);
  if (info.status === 'loading') return null;

  if (info.status !== 'ready') {
    const note = {
      unpublished: 'times not published yet',
      error: 'couldn\u2019t load times \u2014 check your connection',
      none: 'no congregation listed by ISGL',
    }[info.status];
    return (
      <View style={{ paddingHorizontal: tokens.spacing[6], paddingVertical: tokens.spacing[3] }}>
        <Text style={[type.callout, { color: palette.inkMuted }]}>
          {`Jumu\u2019ah \u00b7 ${info.dateLabel} \u00b7 ${note}`}
        </Text>
      </View>
    );
  }

  const congregations = info.congregations.map((c) => (
    <CongregationRow key={c.label} congregation={c} />
  ));

  if (prominent) {
    return (
      <Glass
        strong
        style={{
          marginHorizontal: tokens.spacing[4],
          marginBottom: tokens.spacing[3],
          padding: tokens.spacing[5],
          gap: tokens.spacing[2],
        }}
      >
        <Text style={[type.overline, { color: palette.accent }]}>
          {`Jumu\u2019ah \u00b7 ${info.dateLabel}`}
        </Text>
        {congregations}
      </Glass>
    );
  }

  const times = info.congregations.map((c) => c.time);
  const heading = ['Jumu\u2019ah', info.dateLabel, ...(open ? [] : times)].join(' \u00b7 ');
  return (
    <Glass style={{ marginHorizontal: tokens.spacing[4], marginTop: tokens.spacing[3] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Jumu\u2019ah, ${info.dateLabel}, ${times.join(' and ')}`}
        accessibilityState={{ expanded: open }}
        aria-expanded={open}
        onPress={() => setOpen(!open)}
        style={{
          minHeight: tokens.minTouchTarget + 12,
          flexDirection: 'row',
          alignItems: 'center',
          gap: tokens.spacing[2],
          paddingHorizontal: tokens.spacing[5],
        }}
      >
        <Text style={[type.callout, timeText, { flex: 1, color: palette.ink }]}>{heading}</Text>
        <Text style={[type.headline, { color: palette.inkMuted }]}>
          {open ? '\u25B4' : '\u25BE'}
        </Text>
      </Pressable>
      {open ? (
        <View
          style={{
            gap: tokens.spacing[3],
            paddingHorizontal: tokens.spacing[5],
            paddingBottom: tokens.spacing[4],
          }}
        >
          {congregations}
        </View>
      ) : null}
    </Glass>
  );
}
