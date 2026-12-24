// "Add to your calendar": subscribe to a live prayer-times calendar. A subscription (not a copy)
// so the user's calendar follows ISGL when a time changes, with nothing to redo each month.
import { useState } from 'react';
import { Platform, Pressable, Share, Text, View } from 'react-native';

import {
  FEED_DURATIONS,
  FEED_ITEMS,
  FEED_MINUTES_BEFORE,
  subscribeLinks,
  type FeedItem,
} from '../../domain/calendarFeed';
import { useSettings } from '../../state/settings';
import { Icon } from '../../ui/Icon';
import { useTheme } from '../../ui/theme';
import { LinkRow, Row, Section, Segmented, StepperRow, SwitchRow } from './controls';

const ITEM_LABEL: Record<FeedItem, string> = {
  fajr: 'Fajr',
  dhuhr: 'Dhuhr',
  asr: 'Asr',
  maghrib: 'Maghrib',
  isha: 'Isha',
  jumuah: 'Jumu\u2019ah',
};

function step<T extends number>(values: readonly T[], current: T, dir: 1 | -1): T {
  const i = values.indexOf(current);
  return values[Math.min(values.length - 1, Math.max(0, i + dir))]!;
}

/** Copy on the web, the share sheet on phones (no clipboard module needed). */
async function shareLink(url: string): Promise<boolean> {
  if (Platform.OS === 'web') {
    const clip = (
      globalThis as { navigator?: { clipboard?: { writeText(t: string): Promise<void> } } }
    ).navigator?.clipboard;
    if (!clip) return false;
    await clip.writeText(url);
    return true;
  }
  await Share.share({ message: url, url });
  return false;
}

export function CalendarFeedSection() {
  const { palette, type } = useTheme();
  const feed = useSettings((s) => s.calendarFeed);
  const update = useSettings((s) => s.updateCalendarFeed);
  const [copied, setCopied] = useState(false);
  const links = subscribeLinks(feed);

  const toggle = (item: FeedItem, on: boolean) => {
    const items = on ? [...feed.items, item] : feed.items.filter((i) => i !== item);
    // A calendar with nothing in it is no use; keep at least one.
    if (items.length === 0) return;
    update({ items: FEED_ITEMS.filter((i) => items.includes(i)) });
    setCopied(false);
  };

  const mb = feed.minutesBefore;
  const len = feed.durationMinutes;

  return (
    <Section
      title="Add to your calendar"
      name="calendar-feed"
      footer={
        'Your calendar subscribes to ISGL\u2019s times, so it updates itself when a time ' +
        'changes. Apple and Outlook check every few hours; Google can take up to a day. ' +
        'To change the options later, remove the old calendar and subscribe again.'
      }
    >
      <Text
        style={[type.callout, { color: palette.inkMuted, paddingHorizontal: 16, paddingTop: 10 }]}
      >
        Prayer times as events in Google, Apple or Outlook Calendar.
      </Text>

      {FEED_ITEMS.map((item) => (
        <SwitchRow
          key={item}
          label={ITEM_LABEL[item]}
          detail={item === 'jumuah' ? 'Replaces Dhuhr on Fridays' : undefined}
          value={feed.items.includes(item)}
          onValueChange={(v) => toggle(item, v)}
          testID={`feed-${item}`}
        />
      ))}

      <Text style={[type.callout, { color: palette.ink, paddingHorizontal: 16, paddingTop: 12 }]}>
        Event time
      </Text>
      <Segmented<'iqamah' | 'athan'>
        label="Build events around"
        testIDPrefix="feed-anchor"
        value={feed.anchor}
        onChange={(anchor) => update({ anchor })}
        options={[
          { key: 'iqamah', label: 'Iqamah' },
          { key: 'athan', label: 'Athan' },
        ]}
      />
      <StepperRow
        label="Starts"
        detail={feed.anchor === 'iqamah' ? 'before the Iqamah' : 'before the Athan'}
        testID="feed-before"
        valueText={mb === 0 ? 'On time' : `${mb} min early`}
        canDecrement={FEED_MINUTES_BEFORE.indexOf(mb) > 0}
        canIncrement={FEED_MINUTES_BEFORE.indexOf(mb) < FEED_MINUTES_BEFORE.length - 1}
        onDecrement={() => update({ minutesBefore: step(FEED_MINUTES_BEFORE, mb, -1) })}
        onIncrement={() => update({ minutesBefore: step(FEED_MINUTES_BEFORE, mb, 1) })}
      />
      <StepperRow
        label="Length"
        testID="feed-length"
        valueText={`${len} min`}
        canDecrement={FEED_DURATIONS.indexOf(len) > 0}
        canIncrement={FEED_DURATIONS.indexOf(len) < FEED_DURATIONS.length - 1}
        onDecrement={() => update({ durationMinutes: step(FEED_DURATIONS, len, -1) })}
        onIncrement={() => update({ durationMinutes: step(FEED_DURATIONS, len, 1) })}
      />

      <LinkRow
        icon="calendar"
        label="Google Calendar"
        detail="Opens Google Calendar to subscribe"
        url={links.google}
        accessibilityLabel="Subscribe in Google Calendar"
      />
      {Platform.OS !== 'android' ? (
        <LinkRow
          icon="calendar"
          label="Apple Calendar"
          detail="iPhone, iPad and Mac"
          url={links.webcal}
          accessibilityLabel="Subscribe in Apple Calendar"
        />
      ) : null}
      <LinkRow
        icon="calendar"
        label="Outlook"
        detail="Outlook.com and Microsoft 365"
        url={links.outlook}
        accessibilityLabel="Subscribe in Outlook"
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={Platform.OS === 'web' ? 'Copy calendar link' : 'Share calendar link'}
        accessibilityHint="For any other calendar app that can subscribe to a link"
        testID="feed-share"
        onPress={() => {
          shareLink(links.https)
            .then(setCopied)
            .catch(() => undefined);
        }}
      >
        <Row>
          <Icon name="external" size={20} color={palette.accent} />
          <View style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}>
            <Text style={[type.body, { color: palette.ink }]}>
              {Platform.OS === 'web' ? (copied ? 'Link copied' : 'Copy link') : 'Share link'}
            </Text>
            <Text style={[type.caption, { color: palette.inkMuted }]}>
              For any other calendar app
            </Text>
          </View>
        </Row>
      </Pressable>
    </Section>
  );
}
