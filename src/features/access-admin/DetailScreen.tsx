// One request or fob: what can be done now, then the details, then what has happened.
import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import type { DetailReply } from '../../../shared/fobReplies';
import { GENDERS } from '../../../shared/fobs';
import { useAuth } from '../../auth';
import { fobErrorMessage, fobErrorReason, useAdminDetail } from '../../data/fobs';
import { Button, Notice, StatusPill, TextField } from '../../ui/form';
import { Icon } from '../../ui/Icon';
import { ScreenHeader } from '../../ui/ScreenHeader';
import { useTheme } from '../../ui/theme';
import { LinkRow, Row, Section } from '../settings/controls';
import type { FieldErrors } from './check';
import { DetailActions, Panel, type Failure, type Send } from './DetailActions';
import { gate, Loading, Page, TestLabel } from './parts';
import { useSend } from './useSend';
import { dateOf, eventNote, eventSentence, shortDate, statusPill, whenText } from './words';
import { Press } from '../../ui/motion/Press';

const SOURCES = {
  app: 'From the app',
  portal: 'From the portal',
  admin: 'Added by a manager',
} as const;

function Info({ label, value }: { label: string; value: string }) {
  const { palette, type } = useTheme();
  return (
    <Row>
      <View accessible style={{ flex: 1 }}>
        <Text style={[type.caption, { color: palette.inkMuted }]}>{label}</Text>
        <Text selectable style={[type.body, { color: palette.ink }]}>
          {value}
        </Text>
      </View>
    </Row>
  );
}

function Details({ detail: { row } }: { detail: DetailReply }) {
  const now = new Date();
  const { request: r, fob } = row;
  const number = fob?.number ?? r.fobKey;
  const { visitStart, visitEnd } = r;
  const info: [string, string | false | null | undefined][] = [
    ['Fob number', r.numberMissing ? 'Missing' : number],
    ['Gender', GENDERS.find((g) => g.key === r.gender)?.label],
    ['Requested', dateOf(r.createdAt, now)],
    ['Reason', r.reason === 'lost' ? 'Replacing a lost fob' : r.reason === 'new' && 'New fob'],
    [
      'Visit',
      visitStart &&
        (visitEnd && visitEnd !== visitStart
          ? `${shortDate(visitStart, now)} to ${shortDate(visitEnd, now)}`
          : shortDate(visitStart, now)),
    ],
    ['People', r.partySize !== null && String(r.partySize)],
    ['Purpose', r.purpose],
    ['Their note', r.note],
    ['Message to them', r.message],
    ['Issued', fob?.issuedAt != null && dateOf(fob.issuedAt, now)],
    ['End date', fob && (fob.expiresAt ? shortDate(fob.expiresAt, now) : 'No end date')],
    ['Account', r.accountDeleted && 'Deleted by the member'],
    ['Source', SOURCES[r.source]],
  ];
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
          detail="Email"
          url={`mailto:${r.email}`}
          accessibilityLabel={`Email ${r.email}`}
        />
      ) : null}
      {info.map(([label, value]) =>
        value ? <Info key={label} label={label} value={value} /> : null,
      )}
    </Section>
  );
}

function Others({ others }: { others: DetailReply['others'] }) {
  const { palette, type } = useTheme();
  if (others.length === 0) return null;
  return (
    <Section title="Other requests from this person" name="others">
      {others.map((o) => {
        const kind = o.kind === 'visit' ? 'Visit' : 'Fob';
        const status = statusPill(o.status).label;
        const asked = `asked ${dateOf(o.createdAt, new Date())}`;
        return (
          <Press
            key={o.id}
            accessibilityRole="button"
            accessibilityLabel={`${kind}, ${status}, ${asked}`}
            onPress={() => router.push(`/access/manage/${o.id}`)}
          >
            <Row>
              <Text style={[type.body, { flex: 1, color: palette.ink, minHeight: 24 }]}>
                {`${kind} \u00b7 ${status} \u00b7 ${asked}`}
              </Text>
              <Icon name="chevron" size={16} color={palette.inkMuted} />
            </Row>
          </Press>
        );
      })}
    </Section>
  );
}

function LinkAccount({
  requestId,
  send,
  busy,
  failure,
}: {
  requestId: string;
  send: Send;
  busy: boolean;
  failure: Failure;
}) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const refused =
    failure?.action === 'linkMember'
      ? fobErrorReason(failure.error) === 'not-found'
        ? 'No account uses that email.'
        : fobErrorMessage(failure.error)
      : null;
  return (
    <Panel>
      {open ? (
        <>
          <TextField
            label="Account email"
            hint={'The email they sign in with. They\u2019ll then see this in the app.'}
            error={errors.email ?? refused}
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={254}
          />
          <Button
            kind="secondary"
            label="Link account"
            busy={busy}
            onPress={() => setErrors(send({ action: 'linkMember', requestId, email }))}
          />
        </>
      ) : (
        <Button kind="secondary" label="Link to an account" onPress={() => setOpen(true)} />
      )}
    </Panel>
  );
}

function Notes({
  requestId,
  events,
  send,
  busy,
  failure,
}: {
  requestId: string;
  events: DetailReply['events'];
  send: Send;
  busy: boolean;
  failure: Failure;
}) {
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
            errors.note ?? (failure?.action === 'addNote' ? fobErrorMessage(failure.error) : null)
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
        <Section title="History" name="history">
          {events.map((e) => {
            const text = eventNote(e, now);
            return (
              <Row key={e.id}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[type.body, { color: palette.ink }]}>{eventSentence(e)}</Text>
                  <Text style={[type.caption, { color: palette.inkMuted }]}>
                    {whenText(e.at, now)}
                  </Text>
                  {text ? <Text style={[type.callout, { color: palette.ink }]}>{text}</Text> : null}
                </View>
              </Row>
            );
          })}
        </Section>
      ) : null}
    </>
  );
}

export default function DetailScreen({ requestId }: { requestId: string }) {
  const auth = useAuth();
  const query = useAdminDetail(requestId);
  const { send, busy, failure } = useSend();
  const instead = gate(auth, query.error ?? failure?.error);
  if (instead) return instead;

  const detail = query.data;
  if (!detail) {
    return (
      <Page title="Key fobs">
        {query.isError ? (
          <Notice
            tone="bad"
            title={fobErrorMessage(query.error)}
            action={{ label: 'Try again', onPress: () => void query.refetch() }}
          />
        ) : (
          <Loading label="Loading the record" />
        )}
      </Page>
    );
  }

  const { row } = detail;
  const r = row.request;
  const pill = statusPill(row.status);
  // The page's own id is sent, so that the reply refreshes what this page is showing.
  const forThisPage: Send = (action) => send({ ...action, requestId });
  const shared = { requestId, send: forThisPage, busy, failure };
  return (
    <Page title="Key fobs">
      <ScreenHeader
        inset={false}
        overline={r.kind === 'visit' ? 'Visit' : 'Fob request'}
        title={r.name || 'Deleted account'}
        accessory={
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <StatusPill label={pill.label} tone={pill.tone} />
            {r.isTest ? <TestLabel /> : null}
          </View>
        }
      />
      <DetailActions
        // A change to the record closes any open step and empties its boxes.
        key={`${r.id}:${r.status}:${r.fobKey}:${r.updatedAt}:${detail.blocked}`}
        detail={detail}
        send={forThisPage}
        busy={busy}
        failure={failure}
      />
      <Details detail={detail} />
      {detail.canLink ? <LinkAccount {...shared} /> : null}
      <Others others={detail.others} />
      <Notes {...shared} events={detail.events} />
    </Page>
  );
}
