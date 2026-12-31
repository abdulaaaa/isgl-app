// The lists of links on the Services tab.
import { Link, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Linking, Text, View, type ViewStyle } from 'react-native';

import type { ServiceKind } from '../../../shared/services';
import { MASJID } from '../../config/masjid';
import { Glass } from '../../ui/Glass';
import { Chevron } from '../../ui/Chevron';
import { Icon, type IconName } from '../../ui/Icon';
import { Expand } from '../../ui/motion/Expand';
import { fontFamily, tokens, useTheme } from '../../ui/theme';
import { Press } from '../../ui/motion/Press';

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
    minHeight: 72,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: tokens.hairline,
    borderBottomColor: palette.glassBorder,
  };
}

function End({ name }: { name: IconName }) {
  const { palette } = useTheme();
  return <Icon name={name} size={20} color={palette.inkMuted} />;
}

function RowContent({ icon, label, detail, end }: RowWords & { end: ReactNode }) {
  const { palette, type } = useTheme();
  return (
    <>
      <Icon name={icon} size={26} color={palette.accent} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[type.body, { color: palette.ink, fontFamily: fontFamily.semibold }]}>
          {label}
        </Text>
        <Text style={[type.callout, { color: palette.inkMuted }]}>{detail}</Text>
      </View>
      {end}
    </>
  );
}

export function NavRow({ href, ...words }: RowWords & { href: string }) {
  const style = useRowStyle();
  return (
    <Link href={href as Href} asChild>
      <Press
        accessibilityRole="link"
        accessibilityLabel={words.label}
        accessibilityHint={words.detail}
        style={style}
      >
        <RowContent {...words} end={<End name="chevron" />} />
      </Press>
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
      <Press
        accessibilityRole="button"
        accessibilityLabel={words.label}
        accessibilityHint={words.detail}
        accessibilityState={{ expanded: open }}
        aria-expanded={open}
        onPress={() => setOpen(!open)}
        style={[style, open ? { borderBottomWidth: 0 } : null]}
      >
        <RowContent {...words} end={<Chevron open={open} />} />
      </Press>
      <Expand open={open}>
        <View
          style={{ borderBottomWidth: tokens.hairline, borderBottomColor: palette.glassBorder }}
        >
          {children}
        </View>
      </Expand>
    </>
  );
}

/** Looks like a `NavRow`, but opens the phone, the mail app or another site. */
export function OutsideRow({ url, ...words }: RowWords & { url: string }) {
  const style = useRowStyle();
  return (
    <Press
      accessibilityRole="link"
      accessibilityLabel={words.label}
      accessibilityHint={words.detail}
      onPress={() => void Linking.openURL(url).catch(() => undefined)}
      style={style}
    >
      <RowContent {...words} end={<End name="external" />} />
    </Press>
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

type Group = {
  icon: IconName;
  label: string;
  detail: string;
  kinds: (keyof typeof SERVICES)[];
  welfare?: boolean;
};

const GROUPS: Group[] = [
  {
    icon: 'repair',
    label: 'Ask, report or help',
    detail: 'Repairs, rooms, volunteering, feedback',
    kinds: ['maintenance', 'space', 'volunteer', 'general'],
  },
  {
    icon: 'heart',
    label: 'Ceremonies and support',
    detail: 'Nikah, Janazah, housing, welfare',
    kinds: ['nikah', 'janazah', 'housing'],
    welfare: true,
  },
  {
    icon: 'mail',
    label: 'Email list and teams',
    detail: 'Join the list, reimbursements, announcements',
    kinds: ['emailList', 'reimbursement', 'media'],
  },
];

/** Three plain choices, each opening to its own forms, so that nobody faces all ten at once. */
export function ServiceRows() {
  const { palette } = useTheme();
  return (
    <RowGroup title="What do you need?">
      {GROUPS.map(({ kinds, welfare, ...words }) => (
        <DropRow key={words.label} {...words}>
          <View style={{ backgroundColor: palette.glass }}>
            {kinds.map((kind) => (
              <NavRow key={kind} {...SERVICES[kind]} href={`/access/service?kind=${kind}`} />
            ))}
            {welfare ? (
              <OutsideRow
                icon="volunteer"
                label="Welfare"
                detail="Zakat assistance for people in need"
                url={MASJID.pages.welfare}
              />
            ) : null}
          </View>
        </DropRow>
      ))}
    </RowGroup>
  );
}

/** The quickest help there is, at the top of the page. */
export function ContactButtons() {
  const { palette, type } = useTheme();
  const { phoneDisplay, phoneE164, email } = MASJID.contact;
  const button = (icon: IconName, label: string, short: string, detail: string, url: string) => (
    <Press
      accessibilityRole="link"
      accessibilityLabel={label}
      accessibilityHint={detail}
      onPress={() => void Linking.openURL(url).catch(() => undefined)}
      style={{
        flex: 1,
        minHeight: 64,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        paddingHorizontal: 12,
        borderRadius: tokens.radii.lg,
        backgroundColor: palette.accent,
      }}
    >
      <Icon name={icon} size={24} color={palette.accentInk} />
      <Text style={[type.headline, { color: palette.accentInk }]}>{short}</Text>
    </Press>
  );
  return (
    <View style={{ paddingHorizontal: 16, gap: 10 }}>
      <Text style={[type.body, { color: palette.ink, paddingHorizontal: 4 }]}>
        Need help? Call or write to the office.
      </Text>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        {button('phone', 'Call the office', 'Call', phoneDisplay, `tel:${phoneE164}`)}
        {button('mail', 'Email the office', 'Email', email, `mailto:${email}`)}
      </View>
    </View>
  );
}
