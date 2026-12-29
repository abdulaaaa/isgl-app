// The screen in the building: ISGL's upcoming events, large enough to read across a room. It is
// left open all day, so it fetches again and turns its own pages. Anyone may open it.
import { Text, useWindowDimensions, View } from 'react-native';

import { localDate } from '../../../shared/fobs';
import { useIsglEvents } from '../../data/isglEvents';
import { weekdayOf } from '../../domain/time';
import { formatTime } from '../../features/today/viewModel';
import { useNow } from '../../hooks/useNow';
import { Logo } from '../../ui/Logo';
import { fontFamily, ThemeProvider, useTheme } from '../../ui/theme';
import { timeLabel } from '../../ui/time';
import { GREGORIAN_MONTHS, WEEKDAY_NAMES } from '../calendar/grid';
import { useNightlyReload } from './nightlyReload';
import { perPage, upcoming, type Upcoming } from './upcoming';

const REFRESH_MS = 15 * 60_000;
const PAGE_MS = 12_000;

const STATE = { now: 'Happening now', today: 'Today', later: null };

function EventCard({ event: e, unit, height }: { event: Upcoming; unit: number; height: number }) {
  const { palette } = useTheme();
  const [, month, day] = e.date.split('-').map(Number) as [number, number, number];
  const soon = e.state !== 'later';
  const line = (size: number, color: string, family: string = fontFamily.regular) => ({
    fontFamily: family,
    fontSize: size * unit,
    lineHeight: size * unit * 1.25,
    color,
  });
  const about = [
    `${WEEKDAY_NAMES[weekdayOf(e.date)]}, ${timeLabel(e.start)} \u2013 ${timeLabel(e.end)}`,
    e.place,
  ];
  return (
    <View
      testID="display-event"
      style={{
        height: height - 16 * unit,
        marginBottom: 16 * unit,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 28 * unit,
        paddingHorizontal: 28 * unit,
        borderRadius: 20 * unit,
        borderWidth: 2,
        borderColor: e.state === 'now' ? palette.accent : palette.glassBorder,
        backgroundColor: palette.glassStrong,
      }}
    >
      <View style={{ width: 96 * unit, alignItems: 'center' }}>
        <Text style={line(24, palette.accent, fontFamily.semibold)}>
          {GREGORIAN_MONTHS[month - 1]!.slice(0, 3)}
        </Text>
        <Text style={line(52, palette.ink, fontFamily.semibold)}>{day}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={line(38, palette.ink, fontFamily.semibold)}>
          {e.title}
        </Text>
        <Text numberOfLines={1} style={line(26, palette.ink)}>
          {about.filter(Boolean).join(' \u00b7 ')}
        </Text>
        {e.organization ? (
          <Text numberOfLines={1} style={line(22, palette.inkMuted)}>
            {e.organization}
          </Text>
        ) : null}
      </View>
      {soon ? (
        <Text style={line(24, palette.accent, fontFamily.semibold)}>{STATE[e.state]}</Text>
      ) : null}
    </View>
  );
}

function Board({ now: fixed }: { now?: Date }) {
  const { palette } = useTheme();
  const { width, height } = useWindowDimensions();
  const ticking = useNow(PAGE_MS);
  const now = fixed ?? ticking;
  const { status, events } = useIsglEvents(REFRESH_MS);
  useNightlyReload();

  // Drawn for 1280 by 720 and scaled to the screen; a phone gets a readable minimum.
  const unit = Math.max(0.5, Math.min(width / 1280, height / 720));
  const card = 148 * unit;
  const head = 140 * unit;
  const all = upcoming(events, now);
  const size = perPage(height - head - 72 * unit, card);
  const pages = Math.max(1, Math.ceil(all.length / size));
  // Worked out from the clock, so there is no state to go wrong over weeks.
  const page = Math.floor(now.getTime() / PAGE_MS) % pages;
  const [year, month, day] = localDate(now).split('-').map(Number) as [number, number, number];
  const today = `${WEEKDAY_NAMES[weekdayOf(localDate(now))]}, ${GREGORIAN_MONTHS[month - 1]} ${day}, ${year}`;
  const words =
    status === 'loading'
      ? 'Loading events\u2026'
      : status === 'unavailable'
        ? 'Events could not be loaded. Trying again soon.'
        : 'No upcoming events';

  return (
    <View style={{ flex: 1, backgroundColor: palette.background, padding: 36 * unit }}>
      <View
        style={{
          height: head - 20 * unit,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 28 * unit,
        }}
      >
        <Logo height={72 * unit} />
        <View style={{ flex: 1 }}>
          <Text
            accessibilityRole="header"
            numberOfLines={1}
            style={{ fontFamily: fontFamily.semibold, fontSize: 48 * unit, color: palette.ink }}
          >
            Upcoming events
          </Text>
          <Text
            numberOfLines={1}
            style={{ fontFamily: fontFamily.regular, fontSize: 24 * unit, color: palette.inkMuted }}
          >
            {today}
          </Text>
        </View>
        <Text style={{ fontFamily: fontFamily.semibold, fontSize: 52 * unit, color: palette.ink }}>
          {formatTime(now)}
        </Text>
      </View>
      {all.length === 0 ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Text
            style={{
              fontFamily: fontFamily.regular,
              fontSize: 36 * unit,
              color: palette.inkMuted,
              textAlign: 'center',
            }}
          >
            {words}
          </Text>
        </View>
      ) : (
        <View style={{ flex: 1, paddingTop: 20 * unit }}>
          {all.slice(page * size, (page + 1) * size).map((e) => (
            <EventCard key={e.id} event={e} unit={unit} height={card} />
          ))}
        </View>
      )}
      {pages > 1 ? (
        <Text
          style={{
            position: 'absolute',
            right: 36 * unit,
            bottom: 10 * unit,
            fontFamily: fontFamily.regular,
            fontSize: 20 * unit,
            color: palette.inkMuted,
          }}
        >
          {`${page + 1} of ${pages}`}
        </Text>
      ) : null}
    </View>
  );
}

export default function DisplayScreen({ now }: { now?: Date }) {
  // Always dark: a white wall of light is hard on a prayer hall.
  return (
    <ThemeProvider appearance="dark" skyPhase="midday">
      <Board now={now} />
    </ThemeProvider>
  );
}
