// What a manager can do with one request. Each button opens a confirm step, so that nothing is
// emailed or ended by one stray tap.
import { useState } from 'react';
import { Text, View } from 'react-native';

import type { ServiceDetailReply } from '../../../shared/serviceReplies';
import {
  canMove,
  hasStarted,
  isOpen,
  isUnderway,
  type ServiceStatus,
} from '../../../shared/services';
import { serviceErrorMessage, serviceErrorReason } from '../../data/services';
import { Button, Notice, TextField } from '../../ui/form';
import { useTheme } from '../../ui/theme';
import { Panel } from '../access-admin/DetailActions';
import { SwitchRow } from '../settings/controls';
import type { Failure, FieldErrors, Send } from './useSend';

const CHECKED = 'I checked the older portal and the space is free';
const NO_EMAIL = 'They didn\u2019t give an email address, so they can\u2019t be emailed.';

type Target = Extract<ServiceStatus, 'inProgress' | 'approved' | 'declined' | 'fixed' | 'closed'>;
const TARGETS: Target[] = ['approved', 'inProgress', 'fixed', 'declined', 'closed'];
const TASKS: Record<Target, { label: string; confirm: string }> = {
  approved: { label: 'Approve', confirm: 'Confirm approval' },
  declined: { label: 'Decline', confirm: 'Confirm decline' },
  inProgress: { label: 'Start work', confirm: 'Confirm start work' },
  fixed: { label: 'Mark fixed', confirm: 'Confirm mark fixed' },
  closed: { label: 'Close', confirm: 'Confirm close' },
};
const REOPEN = { label: 'Reopen', confirm: 'Confirm reopen' };

type Step = {
  key: string;
  label: string;
  confirm: string;
  /** What emailing them will say, for space requests, which always email. */
  telling?: string;
  reasonRequired?: boolean;
  destructive?: boolean;
  action: Record<string, unknown>;
};

const ERASE: Step = {
  key: 'erase',
  label: 'Remove their details',
  confirm: 'Remove for good',
  destructive: true,
  action: { action: 'erase' },
};

/** The steps open to this request now, and why any expected one is missing. */
function stepsFor({ request: r, sameDay }: ServiceDetailReply, now: Date) {
  const steps: Step[] = [];
  let why: string | null = null;
  if (r.kind !== 'space') {
    if (r.accountDeleted) {
      why = 'Their details were removed, so the status can\u2019t be changed.';
    } else {
      for (const to of TARGETS) {
        if (!canMove(r.kind, r.status, to)) continue;
        const reopen = to === 'inProgress' && r.status !== 'new';
        const words = reopen ? REOPEN : TASKS[to];
        steps.push({
          key: to,
          ...words,
          action: { action: 'setStatus', status: to },
          ...(to === 'declined' && { reasonRequired: true, destructive: true }),
        });
      }
      if (!isOpen(r.status) && !isUnderway(r)) steps.push(ERASE);
    }
    return { steps, why };
  }

  const started = hasStarted(r, now);
  if (canMove('space', r.status, 'approved') && !started) {
    if (sameDay.some((b) => b.clashes)) {
      why = 'This can\u2019t be approved: it clashes with another booking that day.';
    } else {
      steps.push({
        key: 'approve',
        label: 'Approve',
        confirm: 'Confirm approval',
        telling: 'They\u2019ll be emailed that it\u2019s approved.',
        action: { action: 'approveSpace' },
      });
    }
  }
  if (canMove('space', r.status, 'declined')) {
    steps.push({
      key: 'decline',
      label: 'Decline',
      confirm: 'Confirm decline',
      telling: 'They\u2019ll be emailed that it wasn\u2019t approved.',
      reasonRequired: true,
      destructive: true,
      action: { action: 'declineSpace' },
    });
  }
  if (r.status === 'approved') {
    if (started) why = 'This booking has started, so it can\u2019t be cancelled.';
    else {
      steps.push({
        key: 'cancel',
        label: 'Cancel booking',
        confirm: 'Confirm cancel booking',
        telling: 'They\u2019ll be emailed that the booking is cancelled.',
        reasonRequired: true,
        destructive: true,
        action: { action: 'cancelSpaceFor' },
      });
    }
  }
  return { steps, why };
}

/** Notes and photos report their own errors where they are. */
const ELSEWHERE = ['addNote', 'removePhoto'];

export function DetailActions({
  detail,
  send,
  busy,
  failure,
}: {
  detail: ServiceDetailReply;
  send: Send;
  busy: boolean;
  failure: Failure;
}) {
  const { palette, type } = useTheme();
  const r = detail.request;
  const [open, setOpen] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [emailThem, setEmailThem] = useState(false);
  const [checked, setChecked] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});

  const mine = failure && !ELSEWHERE.includes(failure.action) ? failure : null;
  // Stays on once asked for, even if the next try fails some other way.
  const [mustCheck, setMustCheck] = useState(false);
  if (!mustCheck && serviceErrorReason(mine?.error) === 'portal-unreadable') setMustCheck(true);

  const { steps, why } = stepsFor(detail, new Date());
  const step = steps.find((s) => s.key === open);
  // Asking for a space takes an email address, so without one this is ISGL's own event.
  const nobody = r.kind === 'space' && r.email === '';

  const show = (key: string | null) => {
    setOpen(key);
    setMessage('');
    setEmailThem(r.emailVerified);
    setChecked(false);
    setErrors({});
  };

  const confirm = (s: Step) => {
    const text = message.trim();
    if (s.key === 'erase') return setErrors(send({ ...s.action, requestId: r.id }));
    setErrors(
      send({
        ...s.action,
        requestId: r.id,
        message: s.reasonRequired ? text : text || undefined,
        ...(s.action.action === 'setStatus' && { emailThem: r.email !== '' && emailThem }),
        ...(s.key === 'approve' && mustCheck && checked && { checkedByHand: true }),
      }),
    );
  };

  const words = (text: string) => (
    <Text style={[type.callout, { color: palette.ink }]}>{text}</Text>
  );

  return (
    <View>
      {mine ? <Notice tone="bad" title={serviceErrorMessage(mine.error)} /> : null}
      {steps.length === 0 && !why ? null : (
        <Panel>
          {why ? words(why) : null}
          {step?.key === 'erase' ? (
            <>
              {words(
                'Their name, contact details, answers and photo are removed, and so are managers\u2019 notes. This can\u2019t be undone. When things happened stays.',
              )}
              <Button
                kind="danger"
                label={step.confirm}
                onPress={() => confirm(step)}
                busy={busy}
              />
              <Button kind="secondary" label="Go back" onPress={() => show(null)} disabled={busy} />
            </>
          ) : step ? (
            <>
              <TextField
                label={step.reasonRequired ? 'Reason' : 'Message to them (optional)'}
                hint={step.reasonRequired && !nobody ? 'They\u2019ll see this.' : undefined}
                error={errors.message}
                value={message}
                onChangeText={setMessage}
                maxLength={500}
                multiline
              />
              {nobody ? null : r.email === '' ? (
                words(NO_EMAIL)
              ) : step.telling ? (
                words(step.telling)
              ) : (
                <SwitchRow
                  indent={0}
                  label="Email them"
                  detail={
                    r.emailVerified ? undefined : 'They typed this address, so it may not be theirs'
                  }
                  value={emailThem}
                  onValueChange={setEmailThem}
                  disabled={busy}
                />
              )}
              {step.key === 'approve' && mustCheck ? (
                <SwitchRow indent={0} label={CHECKED} value={checked} onValueChange={setChecked} />
              ) : null}
              <Button
                kind={step.destructive ? 'danger' : 'primary'}
                label={step.confirm}
                onPress={() => confirm(step)}
                busy={busy}
              />
              <Button kind="secondary" label="Go back" onPress={() => show(null)} disabled={busy} />
            </>
          ) : (
            steps.map((s, i) => (
              <Button
                key={s.key}
                kind={i === 0 ? 'primary' : 'secondary'}
                label={s.label}
                onPress={() => show(s.key)}
              />
            ))
          )}
        </Panel>
      )}
    </View>
  );
}
