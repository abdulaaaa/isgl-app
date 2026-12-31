// What opens under each information row on Services: directions, giving, Sunday School, documents, magazine,
// team, announcements and the student association.
import { Fragment, type ReactNode } from 'react';
import { Linking, Text, View } from 'react-native';

import { siteOf, currentAnnouncements, type PublishedContent } from '../../../shared/content';
import { MASJID } from '../../config/masjid';
import { MSA_LINKS } from '../../config/msa';
import { usePublicContent } from '../../data/content';
import { localDateOf } from '../../domain/time';
import { useNow } from '../../hooks/useNow';
import { Button, Notice } from '../../ui/form';
import { Glass } from '../../ui/Glass';
import { fontFamily, useTheme } from '../../ui/theme';
import { Loading } from '../access-admin/parts';
import { TextLink } from '../access/parts';
import { LinkRow } from '../settings/controls';
import {
  dayText,
  groupBy,
  hasPage,
  newestFirst,
  teamGroups,
  termRows,
  type InfoPage,
  type OpenAnnouncement,
} from './words';

/** Opens a link from the published content, which is only ever an https one. */
const openSite = (url: string) =>
  siteOf(url) ? Linking.openURL(url).catch(() => undefined) : undefined;

const block = { paddingHorizontal: 20, paddingVertical: 12, gap: 12 } as const;

/** A small heading inside an open row. */
function Heading({ children }: { children: string }) {
  const { palette, type } = useTheme();
  return (
    <Text
      accessibilityRole="header"
      style={[type.overline, { color: palette.inkMuted, paddingHorizontal: 20, paddingTop: 12 }]}
    >
      {children}
    </Text>
  );
}

function Give({ links }: { links: PublishedContent['links'] }) {
  const { palette, type } = useTheme();
  return links
    .filter((l) => l.group === 'give')
    .map((l) => (
      <View key={l.id} style={block}>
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
      </View>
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
        <View style={[block, { gap: 4 }]}>
          {s.year ? (
            <Text style={[type.callout, { color: palette.inkMuted }]}>{s.year}</Text>
          ) : null}
          {s.timing ? (
            <Text style={[type.headline, { color: palette.ink }]}>{s.timing}</Text>
          ) : null}
        </View>
      ) : null}
      {terms.map((t) => (
        <Fragment key={t.title}>
          <Heading>{t.title}</Heading>
          {t.rows.map((r) => (
            <View
              key={r.label}
              style={{
                paddingHorizontal: 20,
                paddingVertical: 8,
                gap: 2,
              }}
            >
              <Text style={[type.callout, { color: palette.inkMuted }]}>{r.label}</Text>
              <Text style={[type.body, { color: palette.ink }]}>{r.value}</Text>
            </View>
          ))}
        </Fragment>
      ))}
      <View style={block}>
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
    <Fragment key={g.title}>
      <Heading>{g.title}</Heading>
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
    </Fragment>
  ));
}

function Magazine({ issues }: { issues: PublishedContent['issues'] }) {
  return newestFirst(issues).map((i) => (
    <LinkRow
      key={i.id}
      icon="magazine"
      label={i.title}
      detail={dayText(i.date)}
      url={i.url}
      accessibilityLabel={i.title}
    />
  ));
}

function Team({ team }: { team: PublishedContent['team'] }) {
  const { palette, type } = useTheme();
  return teamGroups(team).map((g) => (
    <Fragment key={g.title}>
      <Heading>{g.title}</Heading>
      {g.items.map((p) => (
        <View
          key={p.id}
          style={{
            paddingHorizontal: 20,
            paddingVertical: 8,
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
    </Fragment>
  ));
}

function Directions() {
  const { palette, type } = useTheme();
  const { corner, womensEntrance, mapUrl } = MASJID.gettingHere;
  return (
    <View style={block}>
      <View style={{ gap: 4 }}>
        <Text
          accessibilityRole="link"
          onPress={() => void openSite(mapUrl)}
          style={[type.headline, { color: palette.accent, textDecorationLine: 'underline' }]}
        >
          {MASJID.address}
        </Text>
        <Text style={[type.callout, { color: palette.inkMuted }]}>{corner}</Text>
      </View>
      <View style={{ gap: 4 }}>
        <Text style={[type.body, { color: palette.ink, fontFamily: fontFamily.semibold }]}>
          {'Women\u2019s entrance'}
        </Text>
        <Text style={[type.body, { color: palette.ink }]}>{womensEntrance}</Text>
      </View>
      <Button icon="external" label="Get directions" onPress={() => void openSite(mapUrl)} />
    </View>
  );
}

function Msa() {
  return MSA_LINKS.map((l) => (
    <LinkRow key={l.url} {...l} accessibilityLabel={`Purdue MSA: ${l.label}`} />
  ));
}

function AnnouncementText({
  announcement: a,
  lines,
}: {
  announcement: OpenAnnouncement;
  lines?: number;
}) {
  const { palette, type } = useTheme();
  return (
    <>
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
    </>
  );
}

/** An announcement on a card of its own, for Today. `lines` cuts a long message short. */
export function AnnouncementCard(props: { announcement: OpenAnnouncement; lines?: number }) {
  return (
    <Glass
      style={{ marginHorizontal: 16, marginTop: 16, padding: 20, gap: 12 }}
      testID="announcement"
    >
      <AnnouncementText {...props} />
    </Glass>
  );
}

export function InfoContent({ page }: { page: InfoPage }) {
  const { content: c, status, retry } = usePublicContent();
  const today = localDateOf(useNow(60_000), MASJID.timeZone);
  let body: ReactNode;
  if (page === 'directions') body = <Directions />;
  else if (page === 'msa') body = <Msa />;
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
      <View key={a.id} style={block}>
        <AnnouncementText announcement={a} />
      </View>
    ));
  }
  return <View style={{ paddingBottom: 8 }}>{body}</View>;
}
