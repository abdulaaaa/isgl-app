// "Add to your calendar": subscribe to a live prayer-times calendar. A subscription (not a copy)
// so the user's calendar follows ISGL when a time changes, with nothing to redo each month.
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, Share, Text, View } from 'react-native';

import {
  FEED_DURATIONS,
  FEED_ITEMS,
  FEED_MINUTES_BEFORE,
  subscribeLinks,
  type CalendarFeedOptions,
  type FeedItem,
} from '../../domain/calendarFeed';
import { useSettings } from '../../state/settings';
import { Icon } from '../../ui/Icon';
import { tokens, useTheme } from '../../ui/theme';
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

const NOTICE_MS = 2000;

/** The choice in one line, e.g. "All prayers, 5 min before Iqamah, 30 min". */
function summary(o: CalendarFeedOptions): string {
  const items =
    o.items.length === FEED_ITEMS.length
      ? 'All prayers'
      : o.items.map((i) => ITEM_LABEL[i]).join(', ');
  const anchor = o.anchor === 'iqamah' ? 'Iqamah' : 'Athan';
  const start =
    o.minutesBefore === 0 ? `at the ${anchor}` : `${o.minutesBefore} min before ${anchor}`;
  return `${items}, ${start}, ${o.durationMinutes} min`;
}

/** Copy on the web, the share sheet on phones (no clipboard module needed). */
async function shareLink(url: string): Promise<'copied' | 'shared'> {
  if (Platform.OS === 'web') {
    const clip = (
      globalThis as { navigator?: { clipboard?: { writeText(t: string): Promise<void> } } }
    ).navigator?.clipboard;
    if (!clip) throw new Error('no clipboard');
    await clip.writeText(url);
    return 'copied';
  }
  await Share.share({ message: url, url });
  return 'shared';
}

export function CalendarFeedSection() {
  const { palette, type } = useTheme();
  const feed = useSettings((s) => s.calendarFeed);
  const update = useSettings((s) => s.updateCalendarFeed);
  const [open, setOpen] = useState(false);
  // A new object each time, so copying again restarts the 2 seconds.
  const [notice, setNotice] = useState<{ copied: boolean } | null>(null);
  // Counts option changes, so a copy that finishes late says nothing about the old link.
  const version = useRef(0);
  const links = subscribeLinks(feed);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  const change = (partial: Partial<CalendarFeedOptions>) => {
    version.current += 1;
    setNotice(null);
    update(partial);
  };

  const toggle = (item: FeedItem, on: boolean) => {
    const items = on ? [...feed.items, item] : feed.items.filter((i) => i !== item);
    // A calendar with nothing in it is no use; keep at least one.
    if (items.length === 0) return;
    change({ items: FEED_ITEMS.filter((i) => items.includes(i)) });
  };

  const onShare = () => {
    const asked = version.current;
    const report = (copied: boolean) => {
      if (asked === version.current) setNotice({ copied });
    };
    shareLink(links.https).then(
      (how) => {
        if (how === 'copied') report(true);
      },
      () => {
        // On phones a rejection is the share sheet's business; nothing was to be copied.
        if (Platform.OS === 'web') report(false);
      },
    );
  };

  const mb = feed.minutesBefore;
  const len = feed.durationMinutes;
  const shareText =
    Platform.OS !== 'web'
      ? 'Share link'
      : !notice
        ? 'Copy link'
        : notice.copied
          ? 'Link copied'
          : 'Couldn\u2019t copy the link';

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
        style={[
          type.callout,
          {
            color: palette.inkMuted,
            paddingHorizontal: 16,
            paddingTop: 10,
            paddingBottom: 14,
            borderBottomWidth: tokens.hairline,
            borderBottomColor: palette.glassBorder,
          },
        ]}
      >
        Prayer times as events in Google, Apple or Outlook Calendar.
      </Text>

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        aria-expanded={open}
        testID="feed-options"
        onPress={() => setOpen(!open)}
      >
        <Row>
          <View style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}>
            <Text style={[type.body, { color: palette.ink }]}>Calendar options</Text>
            <Text style={[type.caption, { color: palette.inkMuted }]}>{summary(feed)}</Text>
          </View>
          <View
            testID="feed-options-chevron"
            style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}
          >
            <Icon name="chevron" size={16} color={palette.inkMuted} />
          </View>
        </Row>
      </Pressable>

      {open ? (
        <>
          {FEED_ITEMS.map((item) => {
            const last = feed.items.length === 1 && feed.items.includes(item);
            const note = item === 'jumuah' ? 'Replaces Dhuhr on Fridays' : undefined;
            return (
              <SwitchRow
                key={item}
                label={ITEM_LABEL[item]}
                detail={last ? 'Keep at least one' : note}
                value={feed.items.includes(item)}
                onValueChange={(v) => toggle(item, v)}
                disabled={last}
                testID={`feed-${item}`}
              />
            );
          })}

          <Text
            style={[type.callout, { color: palette.ink, paddingHorizontal: 16, paddingTop: 12 }]}
          >
            Event time
          </Text>
          <Segmented<'iqamah' | 'athan'>
            label="Build events around"
            testIDPrefix="feed-anchor"
            value={feed.anchor}
            onChange={(anchor) => change({ anchor })}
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
            onDecrement={() => change({ minutesBefore: step(FEED_MINUTES_BEFORE, mb, -1) })}
            onIncrement={() => change({ minutesBefore: step(FEED_MINUTES_BEFORE, mb, 1) })}
          />
          <StepperRow
            label="Length"
            testID="feed-length"
            valueText={`${len} min`}
            canDecrement={FEED_DURATIONS.indexOf(len) > 0}
            canIncrement={FEED_DURATIONS.indexOf(len) < FEED_DURATIONS.length - 1}
            onDecrement={() => change({ durationMinutes: step(FEED_DURATIONS, len, -1) })}
            onIncrement={() => change({ durationMinutes: step(FEED_DURATIONS, len, 1) })}
          />
        </>
      ) : null}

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
        onPress={onShare}
      >
        <Row>
          <Icon name="external" size={20} color={palette.accent} />
          <View style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}>
            <Text style={[type.body, { color: palette.ink }]}>{shareText}</Text>
            <Text style={[type.caption, { color: palette.inkMuted }]}>
              For any other calendar app
            </Text>
          </View>
        </Row>
      </Pressable>
      {/* Read out from here: the button's own label hides text changes inside it. */}
      <Text
        testID="feed-announce"
        aria-live="polite"
        style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 }}
      >
        {notice ? shareText : ''}
      </Text>
    </Section>
  );
}
