// What a manager can do with one record, by its state. One main action; the rest sit under it.
import { useState, type ReactElement, type ReactNode } from 'react';
import { Text, View } from 'react-native';

import type { DetailReply } from '../../../shared/fobReplies';
import { normaliseFobNumber } from '../../../shared/fobs';
import { fobErrorMessage, fobErrorReason } from '../../data/fobs';
import { Button, Notice, TextField } from '../../ui/form';
import { Glass } from '../../ui/Glass';
import { useTheme } from '../../ui/theme';
import { check, type FieldErrors } from './check';
import { NO_END, resolveEndDate, type EndDateInput } from './endDate';
import { EndDateField } from './parts';

export type Send = (action: Parameters<typeof check>[0]) => FieldErrors;

/** Which actions a section of the page reports the errors of. */
export type Failure = { action: string; error: unknown } | null;

export function Panel({ children }: { children: ReactNode }) {
  return (
    <Glass style={{ marginHorizontal: 16, marginTop: 16, padding: 16, gap: 12 }}>{children}</Glass>
  );
}

function Confirm({
  text,
  confirm,
  onConfirm,
  onCancel,
  busy,
  children,
}: {
  text?: string;
  confirm: string;
  onConfirm: () => void;
  onCancel: () => void;
  busy: boolean;
  children?: ReactNode;
}) {
  const { palette, type } = useTheme();
  return (
    <View style={{ gap: 12 }}>
      {text ? <Text style={[type.callout, { color: palette.ink }]}>{text}</Text> : null}
      {children}
      <Button kind="danger" label={confirm} onPress={onConfirm} busy={busy} />
      <Button kind="secondary" label="Cancel" onPress={onCancel} disabled={busy} />
    </View>
  );
}

const NUMBER_ERRORS = ['fob-held', 'bad-number'];
/** Sent from this area of the page; notes and account links report their own errors. */
const ELSEWHERE = ['addNote', 'linkMember'];

export function DetailActions({
  detail,
  send,
  busy,
  failure,
}: {
  detail: DetailReply;
  send: Send;
  busy: boolean;
  failure: Failure;
}) {
  const { row, blocked, heldFobs } = detail;
  const { request: r, fob } = row;
  const requestId = r.id;
  const [panel, setPanel] = useState<string | null>(null);
  const [number, setNumber] = useState('');
  const [message, setMessage] = useState('');
  const [reason, setReason] = useState('');
  const [extras, setExtras] = useState(false);
  const [end, setEnd] = useState<EndDateInput>(NO_END);
  const [errors, setErrors] = useState<FieldErrors>({});

  const open = (name: string | null) => {
    setPanel(name);
    setMessage('');
    setReason('');
    setEnd(name === 'expiry' ? { ...NO_END, choice: null } : NO_END);
    setErrors({});
  };
  const run = (action: Record<string, unknown>) => setErrors(send({ requestId, ...action }));

  const mine = failure && !ELSEWHERE.includes(failure.action) ? failure : null;
  const onNumber =
    mine !== null && NUMBER_ERRORS.includes(fobErrorReason(mine.error) ?? '') ? mine : null;
  const numberError = errors.fobNumber ?? (onNumber ? fobErrorMessage(onNumber.error) : null);

  const numberField = (label: string) => (
    <TextField
      label={label}
      value={number}
      onChangeText={setNumber}
      error={numberError}
      keyboardType="number-pad"
      maxLength={40}
    />
  );

  const approve = () => {
    const date = resolveEndDate(end, new Date());
    const found: FieldErrors = {
      ...(!number.trim() && { fobNumber: 'Enter the fob number.' }),
      ...('error' in date && { expiresAt: date.error }),
    };
    if ('error' in date || found.fobNumber) return setErrors(found);
    run({
      action: 'approve',
      fobNumber: number,
      expiresAt: date.date ?? undefined,
      message: message.trim() || undefined,
    });
  };

  const changeNumber = () => {
    const typed = normaliseFobNumber(number);
    if (typed !== null && typed === r.fobKey) {
      return setErrors({ fobNumber: 'That is already the number.' });
    }
    run({ action: 'setFobNumber', fobNumber: number });
  };

  const saveEnd = () => {
    const date = resolveEndDate(end, new Date());
    if ('error' in date) return setErrors({ expiresAt: date.error });
    run({ action: 'setExpiry', expiresAt: date.date });
  };

  /** A button that opens into its confirm step. */
  const ask = (
    name: string,
    label: string,
    text: string,
    confirm: string,
    action: Record<string, unknown>,
    kind: 'primary' | 'secondary' = 'secondary',
  ) =>
    panel === name ? (
      <Confirm
        text={text}
        confirm={confirm}
        onConfirm={() => run(action)}
        onCancel={() => open(null)}
        busy={busy}
      />
    ) : (
      <Button kind={kind} label={label} onPress={() => open(name)} />
    );

  const reject =
    panel === 'reject' ? (
      <Confirm
        confirm="Confirm rejection"
        onConfirm={() => run({ action: 'reject', message: reason })}
        onCancel={() => open(null)}
        busy={busy}
      >
        <TextField
          label="Reason"
          hint="The member will see this."
          error={errors.message}
          value={reason}
          onChangeText={setReason}
          maxLength={500}
          multiline
        />
      </Confirm>
    ) : (
      <Button kind="secondary" label="Reject" onPress={() => open('reject')} />
    );

  const actions: ReactElement[] = [];
  const name = fob ? `fob ${fob.number}` : 'this fob';
  const live = ['ready', 'active', 'lost'].includes(r.status);
  const missing = r.kind === 'permanent' && r.numberMissing && live;

  if (missing) {
    actions.push(
      <View key="missing" style={{ gap: 12 }}>
        {numberField('Fob number')}
        <Button
          label="Add fob number"
          onPress={() => run({ action: 'setFobNumber', fobNumber: number })}
          busy={busy}
        />
      </View>,
    );
  }

  /** The state's main action, unless a missing number has to come first. */
  const main = (label: string, action: Record<string, unknown>) => (
    <Button
      key={label}
      kind={missing ? 'secondary' : 'primary'}
      label={label}
      onPress={() => run(action)}
      busy={busy}
    />
  );

  const change =
    panel === 'number' ? (
      <View key="number" style={{ gap: 12 }}>
        {numberField('New fob number')}
        <Button kind="secondary" label="Save number" onPress={changeNumber} busy={busy} />
        <Button kind="secondary" label="Cancel" onPress={() => open(null)} disabled={busy} />
      </View>
    ) : (
      <Button key="number" kind="secondary" label="Change number" onPress={() => open('number')} />
    );

  if (r.kind === 'visit') {
    if (r.status === 'pending') {
      actions.push(
        main('Approve visit', { action: 'approve' }),
        <View key="reject">{reject}</View>,
      );
    }
    if (r.status === 'approved' && row.status !== 'expired') {
      actions.push(
        panel === 'end' ? (
          <Confirm
            key="end"
            text={
              'This visit stops giving them the door PIN. The PIN is shared, so change it at ' +
              'the door if you need to keep them out.'
            }
            confirm="Confirm end visit"
            onConfirm={() => run({ action: 'revokeVisit', message: message.trim() || undefined })}
            onCancel={() => open(null)}
            busy={busy}
          >
            <TextField
              label="Message (optional)"
              value={message}
              onChangeText={setMessage}
              maxLength={500}
              multiline
            />
          </Confirm>
        ) : (
          <Button key="end" kind="secondary" label="End this visit" onPress={() => open('end')} />
        ),
      );
    }
  } else if (r.status === 'pending') {
    actions.push(
      <View key="approve" style={{ gap: 12 }}>
        {numberField('Fob number')}
        {extras ? (
          <>
            <EndDateField value={end} onChange={setEnd} error={errors.expiresAt} />
            <TextField
              label="Message to the member"
              value={message}
              onChangeText={setMessage}
              maxLength={500}
              multiline
            />
          </>
        ) : null}
        <Button label="Approve" onPress={approve} busy={busy} />
        {extras ? null : (
          <Button kind="quiet" label="Add an end date or message" onPress={() => setExtras(true)} />
        )}
      </View>,
      <View key="reject">{reject}</View>,
    );
  } else if (r.status === 'ready') {
    actions.push(main('Mark as handed over', { action: 'handOver' }));
    if (!missing) {
      actions.push(
        change,
        <View key="back">
          {ask(
            'back',
            'Take back number',
            `${fob ? `Fob ${fob.number}` : 'The number'} becomes free again and this goes back to waiting.`,
            'Confirm take back',
            { action: 'undoAssign' },
          )}
        </View>,
      );
    }
  } else if (r.status === 'active') {
    actions.push(
      <View key="returned">
        {ask(
          'returned',
          'Mark as returned',
          `Has ${name} been handed back? This can\u2019t be undone.`,
          'Confirm return',
          { action: 'changeFob', to: 'returned' },
          missing ? 'secondary' : 'primary',
        )}
      </View>,
      <View key="lost">
        {ask(
          'lost',
          'Report lost',
          `Mark ${name} as lost? It keeps opening the door until it is removed in the door system.`,
          'Confirm lost',
          { action: 'changeFob', to: 'lost' },
        )}
      </View>,
      <View key="revoke">
        {ask(
          'revoke',
          'Revoke',
          `Revoke ${name}? It keeps opening the door until it is removed in the door system.`,
          'Confirm revoke',
          { action: 'changeFob', to: 'revoked' },
        )}
      </View>,
    );
    if (!missing) actions.push(change);
    if (fob) {
      actions.push(
        panel === 'expiry' ? (
          <View key="expiry" style={{ gap: 12 }}>
            <EndDateField value={end} onChange={setEnd} error={errors.expiresAt} />
            <Button kind="secondary" label="Save end date" onPress={saveEnd} busy={busy} />
            <Button kind="secondary" label="Cancel" onPress={() => open(null)} disabled={busy} />
          </View>
        ) : (
          <Button
            key="expiry"
            kind="secondary"
            label="Set end date"
            onPress={() => open('expiry')}
          />
        ),
      );
    }
  } else if (r.status === 'lost') {
    actions.push(main('Found again', { action: 'changeFob', to: 'active' }));
  }

  if (blocked) {
    actions.push(
      <Button
        key="unblock"
        kind="secondary"
        label="Allow the door PIN again"
        onPress={() => run({ action: 'setBlocked', blocked: false })}
        busy={busy}
      />,
    );
  } else if (r.kind === 'visit' && r.email) {
    actions.push(
      <View key="block">
        {ask(
          'block',
          'Stop giving this person the door PIN',
          'They won\u2019t be given the door PIN until you allow it again.',
          'Confirm stop',
          { action: 'setBlocked', blocked: true },
        )}
      </View>,
    );
  }

  // An open step stands alone, so its confirm button can't be mistaken for another action.
  const shown = panel === null ? actions : actions.filter((a) => a.key === panel);

  return (
    <View>
      {row.doorUpdate && fob ? (
        <Notice
          tone="bad"
          title="This fob still opens the door"
          body={`Remove number ${fob.number} in the door system, then confirm here.`}
          action={{
            label: 'I\u2019ve removed it',
            onPress: () => run({ action: 'confirmDoorUpdate' }),
            busy,
          }}
        />
      ) : null}
      {blocked ? <Notice title="This person is not being given the door PIN" /> : null}
      {heldFobs.length > 0 ? (
        <Notice
          title={`Also holds ${heldFobs.length === 1 ? 'fob' : 'fobs'} ${heldFobs.map((f) => f.number).join(', ')}`}
          body={r.status === 'pending' ? 'Check they need another before you approve.' : undefined}
        />
      ) : null}
      {mine && !(onNumber && (missing || r.status === 'pending' || panel === 'number')) ? (
        <Notice tone="bad" title={fobErrorMessage(mine.error)} />
      ) : null}
      {shown.length > 0 ? <Panel>{shown}</Panel> : null}
    </View>
  );
}
