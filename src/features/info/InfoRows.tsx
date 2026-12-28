// The ways in to what the masjid tells people: rows on Services and a card on Today.
import { router, type Href } from 'expo-router';
import { View } from 'react-native';

import { currentAnnouncements } from '../../../shared/content';
import { MASJID } from '../../config/masjid';
import { usePublicContent } from '../../data/content';
import { localDateOf } from '../../domain/time';
import { useNow } from '../../hooks/useNow';
import { Button } from '../../ui/form';
import { NavRow, RowGroup } from '../access/rows';
import { LinkRow } from '../settings/controls';
import { AnnouncementCard } from './InfoScreen';
import { hasPage, INFO_PAGES, linkIcon, PAGES } from './words';

const useTodayDate = () => localDateOf(useNow(60_000), MASJID.timeZone);

/** Only pages with something on them, then the student association. */
export function InfoRows() {
  const { content } = usePublicContent();
  const today = useTodayDate();
  const pages = INFO_PAGES.filter((p) => p !== 'msa' && hasPage(content, p, today));
  return (
    <>
      {pages.length > 0 ? (
        <RowGroup title="From the masjid">
          {pages.map((p) => (
            <NavRow key={p} {...PAGES[p]} href={`/access/info?page=${p}`} />
          ))}
        </RowGroup>
      ) : null}
      <RowGroup title="Students">
        <NavRow {...PAGES.msa} href="/access/info?page=msa" />
      </RowGroup>
    </>
  );
}

/**
 * The first announcement, and a way to the others. An important one goes above the prayer times;
 * any other waits below them. Today has both places, and only one of them shows something.
 */
export function TodayAnnouncements({ date, place }: { date: string; place: 'above' | 'below' }) {
  const { content } = usePublicContent();
  const [first, ...others] = currentAnnouncements(content.announcements, date);
  if (!first || first.important !== (place === 'above')) return null;
  // Prayer times come first on this page, so a long message is cut short here.
  const long = first.body.length > 140 || first.body.split('\n').length > 3;
  const more =
    others.length > 0 ? `See all ${others.length + 1} announcements` : long ? 'Read more' : null;
  return (
    <View style={place === 'above' ? { paddingBottom: 12 } : { paddingTop: 12 }}>
      <AnnouncementCard announcement={first} lines={long ? 3 : undefined} />
      {more ? (
        <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
          <Button
            kind="quiet"
            label={more}
            onPress={() => router.push('/access/info?page=announcements' as Href)}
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
