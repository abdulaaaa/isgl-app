// One request: what can be done now, then what they sent, then what has happened.
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Image, Text, View } from 'react-native';

import type { DayBooking, ServiceDetailReply } from '../../../shared/serviceReplies';
import { useAuth } from '../../auth';
import { serviceErrorMessage, useServiceDetail, useServicePhoto } from '../../data/services';
import { Button, Notice, StatusPill, TextField } from '../../ui/form';
import { ScreenHeader } from '../../ui/ScreenHeader';
import { tokens, useTheme } from '../../ui/theme';
import { ConfirmButton } from '../access/parts';
import { fromRequest } from '../lists/words';
import { Panel } from '../access-admin/DetailActions';
import { Loading, Page } from '../access-admin/parts';
import { whenText } from '../access-admin/words';
import { LinkRow, Row, Section } from '../settings/controls';
import { DetailActions } from './DetailActions';
import { gate, TITLE } from './parts';
import { useSend, type Failure, type FieldErrors, type Send } from './useSend';
import {
  answers,
  datePassed,
  eventSentence,
  isSafety,
  KIND_NOUN,
  rowTitle,
  slotText,
  statusPill,
} from './words';

function Info({ label, value }: { label: string; value: string }) {
  const { palette, type } = useTheme();
  return (
    <Row>
      <View accessible style={{ flex: 1 }}>
        <Text style={[type.caption, { color: palette.inkMuted }]}>{label}</Text>
        {/* Their words, shown as written: never as links or formatting. */}
        <Text selectable style={[type.body, { color: palette.ink }]}>
          {value}
        </Text>
      </View>
    </Row>
  );
}

function Answers({ request: r }: { request: ServiceDetailReply['request'] }) {
  return (
    <Section title="Details" name="details">
      {r.phone ? (
        <LinkRow
          icon="phone"
          label={r.phone}
          detail="Phone"
          url={`tel:${r.phone.replace(/[^\d+]/g, '')}`}
          accessibilityLabel={`Call ${r.phone}`}
        />
      ) : null}
      {r.email ? (
        <LinkRow
          icon="mail"
          label={r.email}
          detail={r.emailVerified ? 'Email' : 'Email \u00b7 Not verified'}
          url={`mailto:${r.email}`}
          accessibilityLabel={`Email ${r.email}`}
        />
      ) : null}
      {answers(r, new Date()).map(([label, value]) => (
        <Info key={label} label={label} value={value} />
      ))}
    </Section>
  );
}

function Booking({ booking: b }: { booking: DayBooking }) {
  const { palette, type } = useTheme();
  return (
    <Row>
      <View accessible style={{ flex: 1, gap: 2 }}>
        <Text style={[type.body, { color: palette.ink }]}>
          {`${slotText(b.start, b.end)} \u00b7 ${b.place}`}
        </Text>
        {b.title ? <Text style={[type.callout, { color: palette.ink }]}>{b.title}</Text> : null}
        <Text style={[type.caption, { color: palette.inkMuted }]}>
          {b.source === 'app' ? 'From the app' : 'Older portal'}
        </Text>
        {b.clashes ? <StatusPill label="Clashes with this request" tone="bad" /> : null}
      </View>
    </Row>
  );
}

function ThatDay({ detail: { sameDay, portalChecked } }: { detail: ServiceDetailReply }) {
  const { palette, type } = useTheme();
  return (
    <View>
      {portalChecked ? null : (
        <Notice
          tone="bad"
          title={'The older portal\u2019s bookings could not be read'}
          body="Look there before you approve anything for this day."
        />
      )}
      <Section title="That day" name="that-day">
        {sameDay.length === 0 ? (
          <Row>
            <Text style={[type.body, { flex: 1, color: palette.ink }]}>
              {portalChecked ? 'Nothing else is booked.' : 'Nothing else is booked in the app.'}
            </Text>
          </Row>
        ) : (
          sameDay.map((b, i) => <Booking key={i} booking={b} />)
        )}
      </Section>
    </View>
  );
}

type Sending = { send: Send; busy: boolean; failure: Failure };

/** Loaded only when asked for: photos are large and may show people. */
function Photo({ requestId, send, busy, failure }: Sending & { requestId: string }) {
  const { palette } = useTheme();
  const [asked, setAsked] = useState(false);
  const photo = useServicePhoto(requestId, asked);
  return (
    <Panel>
      {failure?.action === 'removePhoto' ? (
        <Notice tone="bad" title={serviceErrorMessage(failure.error)} />
      ) : null}
      {!asked ? (
        <Button kind="secondary" label="Show photo" onPress={() => setAsked(true)} />
      ) : photo.data ? (
        <Image
          accessible
          accessibilityRole="image"
          accessibilityLabel="The photo they sent"
          source={{ uri: `data:image/jpeg;base64,${photo.data.photo}` }}
          resizeMode="contain"
          style={{
            width: '100%',
            aspectRatio: 1,
            borderRadius: tokens.radii.md,
            backgroundColor: palette.surface,
          }}
        />
      ) : photo.isError ? (
        <Notice
          tone="bad"
          title={serviceErrorMessage(photo.error)}
          action={{ label: 'Try again', onPress: () => void photo.refetch() }}
        />
      ) : (
        <Loading label="Loading the photo" />
      )}
      <ConfirmButton
        label="Remove photo"
        question="Remove this photo?"
        detail={'It can\u2019t be brought back.'}
        confirmLabel="Confirm remove"
        busy={busy}
        onConfirm={() => send({ action: 'removePhoto', requestId })}
      />
    </Panel>
  );
}

function Notes({
  requestId,
  events,
  send,
  busy,
  failure,
}: Sending & { requestId: string; events: ServiceDetailReply['events'] }) {
  const { palette, type } = useTheme();
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const now = new Date();
  // Clear the box once the new note is in the history.
  const count = events.filter((e) => e.type === 'note').length;
  const [seen, setSeen] = useState(count);
  if (count !== seen) {
    setSeen(count);
    setNote('');
  }
  return (
    <>
      <Panel>
        <TextField
          label="Add a note"
          hint="Only managers see notes."
          error={
            errors.note ??
            (failure?.action === 'addNote' ? serviceErrorMessage(failure.error) : null)
          }
          value={note}
          onChangeText={setNote}
          maxLength={1000}
          multiline
        />
        <Button
          kind="secondary"
          label="Save note"
          busy={busy}
          onPress={() => setErrors(send({ action: 'addNote', requestId, note }))}
        />
      </Panel>
      {events.length > 0 ? (
        <View aria-live="polite">
          <Section title="History" name="history">
            {events.map((e) => (
              <Row key={e.id}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[type.body, { color: palette.ink }]}>{eventSentence(e)}</Text>
                  <Text style={[type.caption, { color: palette.inkMuted }]}>
                    {whenText(e.at, now)}
                  </Text>
                  {e.note ? (
                    <Text style={[type.callout, { color: palette.ink }]}>{e.note}</Text>
                  ) : null}
                </View>
              </Row>
            ))}
          </Section>
        </View>
      ) : null}
    </>
  );
}

export default function DetailScreen({ requestId }: { requestId: string }) {
  const auth = useAuth();
  const query = useServiceDetail(requestId);
  const { send, busy, failure } = useSend();
  const instead = gate(auth, query.error ?? failure?.error);
  if (instead) return instead;

  const detail = query.data;
  if (!detail) {
    return (
      <Page title={TITLE}>
        {query.isError ? (
          <Notice
            tone="bad"
            title={serviceErrorMessage(query.error)}
            action={{ label: 'Try again', onPress: () => void query.refetch() }}
          />
        ) : (
          <Loading label="Loading the request" />
        )}
      </Page>
    );
  }

  const r = detail.request;
  const now = new Date();
  const pill = statusPill(r.status);
  const record = fromRequest(r);
  const sending = { send, busy, failure };
  return (
    <Page title={TITLE}>
      <ScreenHeader
        inset={false}
        overline={KIND_NOUN[r.kind]}
        title={rowTitle(r, now)}
        accessory={
          <View aria-live="polite" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <StatusPill label={pill.label} tone={pill.tone} />
            {isSafety(r) ? <StatusPill label="Safety concern" tone="bad" /> : null}
            {datePassed(r, now) ? <StatusPill label="Date passed" tone="bad" /> : null}
          </View>
        }
      />
      {/* A change of status closes any open step and empties its boxes. A failure does not. */}
      <DetailActions key={`${r.id}:${r.status}`} detail={detail} {...sending} />
      {r.kind === 'space' ? <ThatDay detail={detail} /> : null}
      <Answers request={r} />
      {record ? (
        <View style={{ paddingHorizontal: 16, paddingTop: 16 }}>
          <Button
            kind="secondary"
            icon="add"
            label={record.register === 'stays' ? 'Add to the list of stays' : 'Add to repairs'}
            onPress={() =>
              router.push(`/access/lists?list=${record.register}&request=${r.id}` as Href)
            }
          />
        </View>
      ) : null}
      {'hasPhoto' in r && r.hasPhoto ? <Photo requestId={requestId} {...sending} /> : null}
      <Notes requestId={requestId} events={detail.events} {...sending} />
    </Page>
  );
}
