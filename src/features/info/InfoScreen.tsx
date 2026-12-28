// What the masjid tells people: giving, Sunday School, documents, magazine, team, announcements.
import type { ReactNode } from 'react';
import { Linking, Text, View } from 'react-native';

import { siteOf, currentAnnouncements, type PublishedContent } from '../../../shared/content';
import { MASJID } from '../../config/masjid';
import { MSA_LINKS } from '../../config/msa';
import { usePublicContent } from '../../data/content';
import { localDateOf } from '../../domain/time';
import { useNow } from '../../hooks/useNow';
import { Button, Notice } from '../../ui/form';
import { Glass } from '../../ui/Glass';
import { ScreenHeader } from '../../ui/ScreenHeader';
import { fontFamily, tokens, useTheme } from '../../ui/theme';
import { Loading, Page } from '../access-admin/parts';
import { RowGroup } from '../access/rows';
import { TextLink } from '../access/parts';
import { LinkRow } from '../settings/controls';
import {
  dayText,
  groupBy,
  hasPage,
  newestFirst,
  PAGES,
  teamGroups,
  termRows,
  type InfoPage,
  type OpenAnnouncement,
} from './words';

/** Opens a link from the published content, which is only ever an https one. */
const openSite = (url: string) =>
  siteOf(url) ? Linking.openURL(url).catch(() => undefined) : undefined;

const card = { marginHorizontal: 16, marginTop: 16, padding: 20, gap: 12 } as const;

function Give({ links }: { links: PublishedContent['links'] }) {
  const { palette, type } = useTheme();
  return links
    .filter((l) => l.group === 'give')
    .map((l) => (
      <Glass key={l.id} style={card}>
        <View style={{ gap: 4 }}>
          <Text accessibilityRole="header" style={[type.headline, { color: palette.ink }]}>
            {l.label}
          </Text>
          {l.detail ? (
            <Text style={[type.callout, { color: palette.inkMuted }]}>{l.detail}</Text>
          ) : null}
        </View>
        <Button
          icon="external"
          label={`Give on ${siteOf(l.url)}`}
          hint={l.label}
          onPress={() => void openSite(l.url)}
        />
      </Glass>
    ));
}

function School({ school: s }: { school: NonNullable<PublishedContent['school']> }) {
  const { palette, type } = useTheme();
  const terms = [
    { title: 'Fall', rows: termRows(s.fall) },
    { title: 'Spring', rows: termRows(s.spring) },
  ].filter((t) => t.rows.length > 0);
  return (
    <>
      {s.timing || s.year ? (
        <Glass style={[card, { gap: 4 }]}>
          {s.year ? (
            <Text style={[type.callout, { color: palette.inkMuted }]}>{s.year}</Text>
          ) : null}
          {s.timing ? (
            <Text style={[type.headline, { color: palette.ink }]}>{s.timing}</Text>
          ) : null}
        </Glass>
      ) : null}
      {terms.map((t) => (
        <RowGroup key={t.title} title={t.title}>
          {t.rows.map((r) => (
            <View
              key={r.label}
              style={{
                paddingHorizontal: 20,
                paddingVertical: 12,
                gap: 2,
                borderBottomWidth: tokens.hairline,
                borderBottomColor: palette.glassBorder,
              }}
            >
              <Text style={[type.callout, { color: palette.inkMuted }]}>{r.label}</Text>
              <Text style={[type.body, { color: palette.ink }]}>{r.value}</Text>
            </View>
          ))}
        </RowGroup>
      ))}
      <View style={{ paddingHorizontal: 16, paddingTop: 16, gap: 12 }}>
        {s.registerUrl ? (
          <Button
            icon="external"
            label="Dates, fees and registration"
            onPress={() => void openSite(s.registerUrl)}
          />
        ) : null}
        {s.email ? (
          <Button
            kind="secondary"
            icon="mail"
            label={`Email ${s.email}`}
            onPress={() => void Linking.openURL(`mailto:${s.email}`).catch(() => undefined)}
          />
        ) : null}
      </View>
    </>
  );
}

function Documents({ documents }: { documents: PublishedContent['documents'] }) {
  return groupBy(documents, (d) => d.category || 'General').map((g) => (
    <RowGroup key={g.title} title={g.title}>
      {g.items.map((d) => (
        <LinkRow
          key={d.id}
          icon="document"
          label={d.title}
          detail={d.detail || siteOf(d.url) || undefined}
          url={d.url}
          accessibilityLabel={d.title}
        />
      ))}
    </RowGroup>
  ));
}

function Magazine({ issues }: { issues: PublishedContent['issues'] }) {
  return (
    <RowGroup title="Issues">
      {newestFirst(issues).map((i) => (
        <LinkRow
          key={i.id}
          icon="magazine"
          label={i.title}
          detail={dayText(i.date)}
          url={i.url}
          accessibilityLabel={i.title}
        />
      ))}
    </RowGroup>
  );
}

function Team({ team }: { team: PublishedContent['team'] }) {
  const { palette, type } = useTheme();
  return teamGroups(team).map((g) => (
    <RowGroup key={g.title} title={g.title}>
      {g.items.map((p) => (
        <View
          key={p.id}
          style={{
            paddingHorizontal: 20,
            paddingVertical: 12,
            borderBottomWidth: tokens.hairline,
            borderBottomColor: palette.glassBorder,
          }}
        >
          <Text style={[type.body, { color: palette.ink, fontFamily: fontFamily.semibold }]}>
            {p.name}
          </Text>
          {p.role ? (
            <Text style={[type.callout, { color: palette.inkMuted }]}>{p.role}</Text>
          ) : null}
          {p.email ? <TextLink label={p.email} url={`mailto:${p.email}`} /> : null}
        </View>
      ))}
    </RowGroup>
  ));
}

function Msa() {
  return (
    <RowGroup title="Links">
      {MSA_LINKS.map((l) => (
        <LinkRow key={l.url} {...l} accessibilityLabel={`Purdue MSA: ${l.label}`} />
      ))}
    </RowGroup>
  );
}

export function AnnouncementCard({
  announcement: a,
  lines,
}: {
  announcement: OpenAnnouncement;
  /** Shows only this many lines of the message. */
  lines?: number;
}) {
  const { palette, type } = useTheme();
  return (
    <Glass style={card} testID="announcement">
      <View style={{ gap: 4 }}>
        <Text
          style={[type.overline, { color: a.important ? palette.danger : palette.inkMuted }]}
        >{`${a.important ? 'Important' : 'Announcement'} \u00B7 ${dayText(a.from)}`}</Text>
        <Text accessibilityRole="header" style={[type.headline, { color: palette.ink }]}>
          {a.title}
        </Text>
        {a.body ? (
          <Text numberOfLines={lines} style={[type.body, { color: palette.ink }]}>
            {a.body}
          </Text>
        ) : null}
      </View>
      {a.linkUrl ? (
        <Button
          kind="secondary"
          icon="external"
          label={a.linkLabel || 'Learn more'}
          hint={siteOf(a.linkUrl) ?? undefined}
          onPress={() => void openSite(a.linkUrl)}
        />
      ) : null}
    </Glass>
  );
}

export function InfoScreen({ page }: { page: InfoPage }) {
  const { content: c, status, retry } = usePublicContent();
  const today = localDateOf(useNow(60_000), MASJID.timeZone);
  let body: ReactNode;
  if (page === 'msa') body = <Msa />;
  // Wait for the current links: money should never go to one that has since been replaced.
  else if (status === 'starting') body = <Loading label="Loading" />;
  else if (status === 'failed') {
    body = (
      <Notice
        tone="bad"
        title={'This couldn\u2019t be loaded'}
        body="Check your connection and try again."
        action={{ label: 'Try again', onPress: retry }}
      />
    );
  } else if (!hasPage(c, page, today)) body = <Notice title="Nothing here right now" />;
  else if (page === 'give') body = <Give links={c.links} />;
  else if (page === 'school') body = <School school={c.school!} />;
  else if (page === 'documents') body = <Documents documents={c.documents} />;
  else if (page === 'magazine') body = <Magazine issues={c.issues} />;
  else if (page === 'team') body = <Team team={c.team} />;
  else {
    body = currentAnnouncements(c.announcements, today).map((a) => (
      <AnnouncementCard key={a.id} announcement={a} />
    ));
  }
  return (
    <Page>
      <ScreenHeader title={PAGES[page].label} overline={PAGES[page].detail} inset={false} />
      {body}
    </Page>
  );
}
