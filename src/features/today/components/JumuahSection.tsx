import { useState } from 'react';
import { Text, View } from 'react-native';

import { Chevron } from '../../../ui/Chevron';
import { Glass } from '../../../ui/Glass';
import { Expand } from '../../../ui/motion/Expand';
import { Press } from '../../../ui/motion/Press';
import { fontFamily, timeText, useTheme } from '../../../ui/theme';
import { spokenTalk, type Congregation, type JumuahInfo } from '../viewModel';
import { TalkLines } from './TalkLines';

function CongregationRow({ congregation: c }: { congregation: Congregation }) {
  const { palette, type } = useTheme();
  return (
    <View accessible accessibilityLabel={`${c.label} ${c.time}, ${spokenTalk(c)}`}>
      <View style={{ flexDirection: 'row' }}>
        <Text style={[type.body, { flex: 1, color: palette.ink }]}>{c.label}</Text>
        <Text
          style={[type.body, timeText, { color: palette.ink, fontFamily: fontFamily.semibold }]}
        >
          {c.time}
        </Text>
      </View>
      <TalkLines talk={c} style={type.callout} />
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
        <Text accessibilityRole="header" style={[type.headline, { color: palette.ink }]}>
          {`Jumu\u2019ah \u00b7 ${info.dateLabel}`}
        </Text>
        {congregations}
      </Glass>
    );
  }

  const times = info.congregations.map((c) => c.time);
  return (
    <Glass style={{ marginHorizontal: tokens.spacing[4], marginTop: tokens.spacing[3] }}>
      <Press
        accessibilityRole="button"
        accessibilityLabel={`Jumu\u2019ah, ${info.dateLabel}, ${times.join(' and ')}`}
        accessibilityState={{ expanded: open }}
        aria-expanded={open}
        onPress={() => setOpen(!open)}
        sink={0.98}
        style={{
          minHeight: 72,
          flexDirection: 'row',
          alignItems: 'center',
          gap: tokens.spacing[2],
          paddingVertical: tokens.spacing[3],
          paddingHorizontal: tokens.spacing[4],
        }}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[type.headline, { color: palette.ink }]}>{'Jumu\u2019ah'}</Text>
          <Text style={[type.callout, timeText, { color: palette.inkMuted }]}>
            {/* Once open, the times are listed below. */}
            {[info.dateLabel, ...(open ? [] : times)].join(' \u00b7 ')}
          </Text>
        </View>
        <Chevron open={open} />
      </Press>
      <Expand open={open}>
        <View
          style={{
            gap: tokens.spacing[3],
            paddingHorizontal: tokens.spacing[4],
            paddingBottom: tokens.spacing[4],
          }}
        >
          {congregations}
        </View>
      </Expand>
    </Glass>
  );
}
