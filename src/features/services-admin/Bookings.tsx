// Everything booked in the masjid's spaces, a month at a time: the app's requests and events, and
// what is still in the older portal.
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { localDate } from '../../../shared/fobs';
import type { MonthBooking } from '../../../shared/serviceReplies';
import { MAX_DAYS_AHEAD } from '../../../shared/services';
import { serviceErrorMessage, useServiceBookings } from '../../data/services';
import { addLocalDays } from '../../domain/time';
import { useNow } from '../../hooks/useNow';
import { Notice, StatusPill } from '../../ui/form';
import { Icon } from '../../ui/Icon';
import { useTheme } from '../../ui/theme';
import { timeLabel } from '../../ui/time';
import { Loading } from '../access-admin/parts';
import { dateWords } from '../access/items';
import { DayCalendar } from '../access/RangeCalendar';
import { Row, Section } from '../settings/controls';
import { Press } from '../../ui/motion/Press';

const count = (n: number) => `${n} ${n === 1 ? 'booking' : 'bookings'}`;

function BookingRow({ booking: b }: { booking: MonthBooking }) {
  const { palette, type } = useTheme();
  const when = `${timeLabel(b.start)} \u2013 ${timeLabel(b.end)} \u00b7 ${b.place}`;
  const source = b.source === 'portal' ? 'Older portal' : null;
  const words = (
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={[type.body, { color: palette.ink }]}>{b.title || 'No name given'}</Text>
      <Text style={[type.callout, { color: palette.inkMuted }]}>{when}</Text>
      {source ? <Text style={[type.caption, { color: palette.inkMuted }]}>{source}</Text> : null}
      {b.waiting ? <StatusPill label="Waiting for approval" tone="waiting" /> : null}
    </View>
  );
  const id = b.requestId;
  if (!id) return <Row>{words}</Row>;
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={[b.title, when, b.waiting && 'Waiting for approval']
        .filter(Boolean)
        .join(', ')}
      onPress={() => router.push(`/access/manage-services/${id}` as Href)}
    >
      <Row>
        {words}
        <Icon name="chevron" size={16} color={palette.inkMuted} />
      </Row>
    </Press>
  );
}

export function Bookings() {
  const { palette, type } = useTheme();
  const today = localDate(useNow(60_000));
  const [date, setDate] = useState(today);
  const [month, setMonth] = useState(today.slice(0, 7));
  const list = useServiceBookings(month);

  const on = (day: string) => (list.data?.bookings ?? []).filter((b) => b.date === day);
  const last = addLocalDays(today, MAX_DAYS_AHEAD);
  const shown = date.startsWith(month);
  const bookings = on(date);

  return (
    <View>
      <View style={{ paddingTop: 4 }}>
        <DayCalendar
          single
          today={today}
          last={last}
          range={{ start: date, end: null }}
          canPick={(d) => d >= `${today.slice(0, 7)}-01` && d <= last}
          onPick={setDate}
          onMonth={setMonth}
          notesFor={(d) => (on(d).length > 0 ? count(on(d).length) : null)}
        />
      </View>
      {list.isError ? (
        <Notice
          tone="bad"
          title={'The bookings couldn\u2019t be loaded'}
          body={serviceErrorMessage(list.error)}
          action={{
            label: 'Try again',
            onPress: () => void list.refetch(),
            busy: list.isFetching,
          }}
        />
      ) : !list.data ? (
        <Loading label="Loading the bookings" />
      ) : (
        <>
          {list.data.portalChecked ? null : (
            <Notice
              tone="bad"
              title={'Some of the older portal\u2019s bookings could not be read'}
              body="Look there too before you promise a space."
            />
          )}
          {shown ? (
            <Section title={dateWords(date, true)} name="day-bookings">
              {bookings.length === 0 ? (
                <Row>
                  <Text style={[type.body, { flex: 1, color: palette.ink }]}>Nothing booked.</Text>
                </Row>
              ) : (
                bookings.map((b, i) => <BookingRow key={b.requestId ?? i} booking={b} />)
              )}
            </Section>
          ) : (
            <Text
              style={[type.body, { color: palette.inkMuted, textAlign: 'center', padding: 24 }]}
            >
              {`${count(list.data.bookings.length)} this month. Tap a day.`}
            </Text>
          )}
        </>
      )}
      <Text
        style={[
          type.caption,
          { color: palette.inkMuted, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8 },
        ]}
      >
        For the screen in the building, open isgl-prayer.web.app/display on it. It shows the events
        everyone can see.
      </Text>
    </View>
  );
}
