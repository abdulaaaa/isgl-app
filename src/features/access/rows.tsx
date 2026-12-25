// The lists of links on the Services tab.
import { Link, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import type { ServiceKind } from '../../../shared/services';
import { Glass } from '../../ui/Glass';
import { Icon, type IconName } from '../../ui/Icon';
import { fontFamily, tokens, useTheme } from '../../ui/theme';

export function RowGroup({ title, children }: { title: string; children: ReactNode }) {
  const { palette, type } = useTheme();
  return (
    <View style={{ marginTop: 16 }}>
      <Text
        accessibilityRole="header"
        style={[type.overline, { color: palette.inkMuted, paddingHorizontal: 32, marginBottom: 8 }]}
      >
        {title}
      </Text>
      <Glass style={{ marginHorizontal: 16 }}>
        {/* Negative margin clips the last row's hairline. */}
        <View style={{ marginBottom: -tokens.hairline }}>{children}</View>
      </Glass>
    </View>
  );
}

export function NavRow({
  icon,
  label,
  detail,
  href,
}: {
  icon: IconName;
  label: string;
  detail: string;
  href: string;
}) {
  const { palette, type } = useTheme();
  return (
    <Link href={href as Href} asChild>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={label}
        accessibilityHint={detail}
        style={{
          minHeight: 68,
          paddingHorizontal: 20,
          paddingVertical: 12,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          borderBottomWidth: tokens.hairline,
          borderBottomColor: palette.glassBorder,
        }}
      >
        <Icon name={icon} size={22} color={palette.accent} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[type.body, { color: palette.ink, fontFamily: fontFamily.semibold }]}>
            {label}
          </Text>
          <Text style={[type.callout, { color: palette.inkMuted }]}>{detail}</Text>
        </View>
        <Icon name="chevron" size={16} color={palette.inkMuted} />
      </Pressable>
    </Link>
  );
}

export const SERVICES: Record<ServiceKind, { icon: IconName; label: string; detail: string }> = {
  maintenance: {
    icon: 'repair',
    label: 'Report a maintenance issue',
    detail: 'Something broken, dirty or unsafe',
  },
  space: {
    icon: 'space',
    label: 'Request a space or event',
    detail: 'A room, the kitchen or the lawn',
  },
  volunteer: { icon: 'volunteer', label: 'Volunteer', detail: 'Offer your time or skills' },
  friday: {
    icon: 'feedback',
    label: 'Friday feedback',
    detail: 'The khutbah and Jumu\u2019ah',
  },
  general: { icon: 'chat', label: 'General feedback', detail: 'An idea, a concern or thanks' },
  nikah: { icon: 'heart', label: 'Nikah', detail: 'Ask ISGL to perform a marriage' },
  janazah: { icon: 'moon', label: 'Janazah', detail: 'A kafan, or an Imam for the prayer' },
  housing: { icon: 'home', label: 'Temporary housing', detail: 'Ask for a short stay' },
  emailList: { icon: 'mail', label: 'Community email list', detail: 'Join, change or leave' },
  reimbursement: {
    icon: 'money',
    label: 'Ask for a reimbursement',
    detail: 'If you paid for something for ISGL',
  },
  media: { icon: 'announce', label: 'Ask for an announcement', detail: 'For ISGL\u2019s teams' },
};

const GROUPS: [title: string, kinds: ServiceKind[]][] = [
  ['Ask, report or help', ['maintenance', 'space', 'volunteer', 'friday', 'general']],
  ['Marriage, funerals and housing', ['nikah', 'janazah', 'housing']],
  ['Stay in touch, and for our teams', ['emailList', 'reimbursement', 'media']],
];

export function ServiceRows() {
  return (
    <>
      {GROUPS.map(([title, kinds]) => (
        <RowGroup key={title} title={title}>
          {kinds.map((kind) => (
            <NavRow key={kind} {...SERVICES[kind]} href={`/access/service?kind=${kind}`} />
          ))}
        </RowGroup>
      ))}
    </>
  );
}
