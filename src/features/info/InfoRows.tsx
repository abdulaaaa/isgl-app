// The ways in to what the masjid tells people: rows on Services and a card on Today.
import { useState } from 'react';
import { View } from 'react-native';

import { currentAnnouncements } from '../../../shared/content';
import { MASJID } from '../../config/masjid';
import { usePublicContent } from '../../data/content';
import { localDateOf } from '../../domain/time';
import { useNow } from '../../hooks/useNow';
import { Button } from '../../ui/form';
import { DropRow, RowGroup } from '../access/rows';
import { LinkRow } from '../settings/controls';
import { AnnouncementCard, InfoContent } from './InfoContent';
import { hasPage, INFO_PAGES, linkIcon, PAGES, type InfoPage } from './words';

const useTodayDate = () => localDateOf(useNow(60_000), MASJID.timeZone);

const groupOf = (page: InfoPage) => (page === 'msa' ? 'Students' : 'From the masjid');

function InfoRow({ page, startOpen }: { page: InfoPage; startOpen?: boolean }) {
  return (
    <DropRow {...PAGES[page]} startOpen={startOpen}>
      <InfoContent page={page} />
    </DropRow>
  );
}

/** The one a link asked for, already open. It goes first, so nobody has to look for it. */
export function AskedInfo({ page }: { page: InfoPage }) {
  return (
    <RowGroup title={groupOf(page)}>
      <InfoRow key={page} page={page} startOpen />
    </RowGroup>
  );
}

/** Only what has something in it, then the student association. `except` is already on screen. */
export function InfoRows({ except }: { except?: InfoPage }) {
  const { content } = usePublicContent();
  const today = useTodayDate();
  const pages = INFO_PAGES.filter((p) => p !== except && hasPage(content, p, today));
  return ['From the masjid', 'Students'].map((title) => {
    const rows = pages.filter((p) => groupOf(p) === title);
    return rows.length > 0 ? (
      <RowGroup key={title} title={title}>
        {rows.map((p) => (
          <InfoRow key={p} page={p} />
        ))}
      </RowGroup>
    ) : null;
  });
}

/**
 * The first announcement, with the others opening below it. An important one goes above the prayer times;
 * any other waits below them. Today has both places, and only one of them shows something.
 */
export function TodayAnnouncements({ date, place }: { date: string; place: 'above' | 'below' }) {
  const { content } = usePublicContent();
  const [open, setOpen] = useState(false);
  const [first, ...others] = currentAnnouncements(content.announcements, date);
  if (!first || first.important !== (place === 'above')) return null;
  // Prayer times come first on this page, so a long message is cut short here.
  const long = first.body.length > 140 || first.body.split('\n').length > 3;
  const more =
    others.length > 0 ? `See all ${others.length + 1} announcements` : long ? 'Read more' : null;
  return (
    <View style={place === 'above' ? { paddingBottom: 12 } : { paddingTop: 12 }}>
      <AnnouncementCard announcement={first} lines={long && !open ? 3 : undefined} />
      {open ? others.map((a) => <AnnouncementCard key={a.id} announcement={a} />) : null}
      {more ? (
        <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
          <Button
            kind="quiet"
            label={open ? 'Show less' : more}
            expanded={open}
            onPress={() => setOpen(!open)}
          />
        </View>
      ) : null}
    </View>
  );
}

/** Where else to find ISGL, for Settings. */
export function FollowLinks() {
  const { content } = usePublicContent();
  return content.links
    .filter((l) => l.group === 'follow')
    .map((l) => (
      <LinkRow
        key={l.id}
        icon={linkIcon(l.url)}
        label={l.label}
        detail={l.detail}
        url={l.url}
        accessibilityLabel={`ISGL: ${l.label}`}
      />
    ));
}
