// The lists of links on the Services tab.
import { Link, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Linking, Pressable, Text, View, type ViewStyle } from 'react-native';

import type { ServiceKind } from '../../../shared/services';
import { MASJID } from '../../config/masjid';
import { Glass } from '../../ui/Glass';
import { Icon, type IconName } from '../../ui/Icon';
import { fontFamily, tokens, useTheme } from '../../ui/theme';

export function GroupTitle({ children }: { children: string }) {
  const { palette, type } = useTheme();
  return (
    <Text
      accessibilityRole="header"
      style={[type.overline, { color: palette.inkMuted, paddingHorizontal: 32, marginBottom: 8 }]}
    >
      {children}
    </Text>
  );
}

export function RowGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ marginTop: 16 }}>
      <GroupTitle>{title}</GroupTitle>
      <Glass style={{ marginHorizontal: 16 }}>
        {/* Negative margin clips the last row's hairline. */}
        <View style={{ marginBottom: -tokens.hairline }}>{children}</View>
      </Glass>
    </View>
  );
}

type RowWords = { icon: IconName; label: string; detail: string };

function useRowStyle(): ViewStyle {
  const { palette } = useTheme();
  return {
    minHeight: 68,
    paddingHorizontal: 20,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: tokens.hairline,
    borderBottomColor: palette.glassBorder,
  };
}

function RowContent({
  icon,
  label,
  detail,
  end,
  turn = '0deg',
}: RowWords & { end: IconName; turn?: string }) {
  const { palette, type } = useTheme();
  return (
    <>
      <Icon name={icon} size={22} color={palette.accent} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[type.body, { color: palette.ink, fontFamily: fontFamily.semibold }]}>
          {label}
        </Text>
        <Text style={[type.callout, { color: palette.inkMuted }]}>{detail}</Text>
      </View>
      <View style={{ transform: [{ rotate: turn }] }}>
        <Icon name={end} size={16} color={palette.inkMuted} />
      </View>
    </>
  );
}

export function NavRow({ href, ...words }: RowWords & { href: string }) {
  const style = useRowStyle();
  return (
    <Link href={href as Href} asChild>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={words.label}
        accessibilityHint={words.detail}
        style={style}
      >
        <RowContent {...words} end="chevron" />
      </Pressable>
    </Link>
  );
}

/** Looks like a `NavRow`, but opens in place: for things to read or tap, never for typing. */
export function DropRow({
  children,
  startOpen = false,
  ...words
}: RowWords & { children: ReactNode; startOpen?: boolean }) {
  const { palette } = useTheme();
  const [open, setOpen] = useState(startOpen);
  const style = useRowStyle();
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={words.label}
        accessibilityHint={words.detail}
        accessibilityState={{ expanded: open }}
        aria-expanded={open}
        onPress={() => setOpen(!open)}
        style={[style, open ? { borderBottomWidth: 0 } : null]}
      >
        <RowContent {...words} end="chevron" turn={open ? '-90deg' : '90deg'} />
      </Pressable>
      {open ? (
        <View
          style={{ borderBottomWidth: tokens.hairline, borderBottomColor: palette.glassBorder }}
        >
          {children}
        </View>
      ) : null}
    </>
  );
}

/** Looks like a `NavRow`, but opens the phone, the mail app or another site. */
export function OutsideRow({ url, ...words }: RowWords & { url: string }) {
  const style = useRowStyle();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={words.label}
      accessibilityHint={words.detail}
      onPress={() => void Linking.openURL(url).catch(() => undefined)}
      style={style}
    >
      <RowContent {...words} end="external" />
    </Pressable>
  );
}

/** Friday feedback is a choice inside the feedback form, so it has no row. */
export const SERVICES: Record<
  Exclude<ServiceKind, 'friday'>,
  { icon: IconName; label: string; detail: string }
> = {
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
  general: {
    icon: 'chat',
    label: 'Feedback',
    detail: 'Jumu\u2019ah, an idea, a concern or thanks',
  },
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

const CARE = 'Ceremonies and support';
const GROUPS: [title: string, kinds: (keyof typeof SERVICES)[]][] = [
  ['Ask, report or help', ['maintenance', 'space', 'volunteer', 'general']],
  [CARE, ['nikah', 'janazah', 'housing']],
  ['Email list and teams', ['emailList', 'reimbursement', 'media']],
];

export function ServiceRows() {
  return (
    <>
      {GROUPS.map(([title, kinds]) => (
        <RowGroup key={title} title={title}>
          {kinds.map((kind) => (
            <NavRow key={kind} {...SERVICES[kind]} href={`/access/service?kind=${kind}`} />
          ))}
          {title === CARE ? (
            <OutsideRow
              icon="volunteer"
              label="Welfare"
              detail="Zakat assistance for people in need"
              url={MASJID.pages.welfare}
            />
          ) : null}
        </RowGroup>
      ))}
    </>
  );
}
