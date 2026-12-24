// Who manages key fobs. Every manager can see the list; leads add, change and remove people.
import { useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import type { ManagerRow } from '../../../shared/fobReplies';
import type { ManagerRole } from '../../../shared/fobs';
import { useAuth } from '../../auth';
import { fobErrorMessage, useManagerChange, useManagers } from '../../data/fobs';
import { Button, Notice, StatusPill, TextField } from '../../ui/form';
import { Glass } from '../../ui/Glass';
import { Icon } from '../../ui/Icon';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { fontFamily, tokens, useTheme } from '../../ui/theme';
import { ConfirmButton } from '../access/parts';
import { checkManager, type FieldErrors } from './check';
import { Panel } from './DetailActions';
import { gate, Loading, Page } from './parts';
import { dateOf } from './words';

const ROLES = [
  { key: 'manager', label: 'Manager' },
  { key: 'lead', label: 'Lead' },
] as const;
const ROLE_LABEL: Record<ManagerRole, string> = { lead: 'Lead', manager: 'Manager' };
const BLANK = { name: '', email: '' };

function Person({
  manager: m,
  first,
  open,
  onToggle,
  onRole,
  onRemove,
  busy,
}: {
  manager: ManagerRow;
  first: boolean;
  open: boolean;
  /** Absent when this person can't be changed by whoever is looking. */
  onToggle?: () => void;
  onRole: (role: ManagerRole) => void;
  onRemove: () => void;
  busy: boolean;
}) {
  const { palette, type } = useTheme();
  const other: ManagerRole = m.role === 'lead' ? 'manager' : 'lead';
  const added = m.by && m.at ? `Added by ${m.by}, ${dateOf(m.at, new Date())}` : null;
  const summary = (
    <View
      style={{
        minHeight: 64,
        paddingVertical: 12,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
      }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[type.body, { color: palette.ink, fontFamily: fontFamily.semibold }]}>
          {m.isYou ? `${m.name} (you)` : m.name}
        </Text>
        <Text style={[type.callout, { color: palette.inkMuted }]}>{m.email}</Text>
        {m.by === null ? (
          <Text style={[type.caption, { color: palette.inkMuted }]}>From the portal</Text>
        ) : null}
      </View>
      {/* The pill lines itself up with the top of its parent; this centres it in the row. */}
      <View>
        <StatusPill label={ROLE_LABEL[m.role]} tone={m.role === 'lead' ? 'waiting' : 'neutral'} />
      </View>
      {onToggle ? (
        <View style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }}>
          <Icon name="chevron" size={16} color={palette.inkMuted} />
        </View>
      ) : null}
    </View>
  );
  return (
    <View
      style={{
        paddingHorizontal: 16,
        borderTopWidth: first ? 0 : tokens.hairline,
        borderTopColor: palette.glassBorder,
      }}
    >
      {onToggle ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${m.name}, ${ROLE_LABEL[m.role]}, ${m.email}`}
          accessibilityState={{ expanded: open }}
          aria-expanded={open}
          onPress={onToggle}
          style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
        >
          {summary}
        </Pressable>
      ) : (
        summary
      )}
      {open ? (
        <View style={{ paddingBottom: 16, gap: 8 }}>
          {added ? <Text style={[type.caption, { color: palette.inkMuted }]}>{added}</Text> : null}
          <Button
            kind="secondary"
            label={other === 'lead' ? 'Make lead' : 'Make manager'}
            hint={other === 'lead' ? 'Leads can add and remove managers' : undefined}
            onPress={() => onRole(other)}
            busy={busy}
          />
          <ConfirmButton
            label="Remove"
            question={`Remove ${m.name}?`}
            detail={
              'They lose access to these pages right away. Their own key fob isn\u2019t affected.'
            }
            confirmLabel="Remove"
            keepLabel="Cancel"
            busy={busy}
            onConfirm={onRemove}
          />
        </View>
      ) : null}
    </View>
  );
}

export default function ManagersScreen() {
  const { palette, type } = useTheme();
  const auth = useAuth();
  const list = useManagers();
  const change = useManagerChange();
  // `isPending` only shows after a render, which is too late to stop a double tap.
  const sending = useRef(false);
  const [openEmail, setOpenEmail] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(BLANK);
  const [role, setRole] = useState<ManagerRole>('manager');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [added, setAdded] = useState<string | null>(null);

  const instead = gate(auth, list.error ?? change.error);
  if (instead) return instead;

  const send = (raw: object, onDone: () => void) => {
    const checked = checkManager(raw);
    if ('errors' in checked) return setErrors(checked.errors);
    setErrors({});
    setAdded(null);
    if (sending.current) return;
    sending.current = true;
    change.mutate(checked.action, {
      onSuccess: onDone,
      onSettled: () => {
        sending.current = false;
      },
    });
  };

  if (!list.data) {
    return (
      <Page title="Managers">
        {list.isError ? (
          <Notice
            tone="bad"
            title={fobErrorMessage(list.error)}
            action={{
              label: 'Try again',
              onPress: () => void list.refetch(),
              busy: list.isFetching,
            }}
          />
        ) : (
          <Loading label="Loading managers" />
        )}
      </Page>
    );
  }

  const { managers, canEdit } = list.data;
  const close = () => {
    setAdding(false);
    setForm(BLANK);
    setRole('manager');
    setErrors({});
    change.reset();
  };
  const field = (key: keyof typeof BLANK) => ({
    value: form[key],
    error: errors[key],
    onChangeText: (text: string) => setForm((f) => ({ ...f, [key]: text })),
  });
  const known = managers.some((m) => m.email === form.email.trim().toLowerCase());
  const add = () => {
    if (known) return setErrors({ email: 'They\u2019re already on the list above.' });
    const email = form.email.trim().toLowerCase();
    send({ action: 'saveManager', ...form, role }, () => {
      close();
      setAdded(email);
    });
  };

  return (
    <Page title="Managers">
      <Text
        style={[type.callout, { color: palette.inkMuted, paddingHorizontal: 32, paddingTop: 16 }]}
      >
        {canEdit
          ? 'Managers handle requests, fobs and visitors. Leads can also change this list.'
          : 'Managers handle requests, fobs and visitors. Ask a lead to change this list.'}
      </Text>
      {change.error ? <Notice tone="bad" title={fobErrorMessage(change.error)} /> : null}
      {added ? (
        <View aria-live="polite">
          <Notice
            title="Manager added"
            body={`Ask them to open Access and sign in with Google as ${added}.`}
          />
        </View>
      ) : null}
      <Glass style={{ marginHorizontal: 16, marginTop: 16 }}>
        {managers.map((m, i) => {
          const key = m.email;
          return (
            <Person
              key={key}
              manager={m}
              first={i === 0}
              open={openEmail === key}
              busy={change.isPending}
              onToggle={
                canEdit && !m.isYou
                  ? () => setOpenEmail((now) => (now === key ? null : key))
                  : undefined
              }
              onRole={(next) =>
                send({ action: 'saveManager', email: key, name: m.name, role: next }, () =>
                  setOpenEmail(null),
                )
              }
              onRemove={() =>
                send({ action: 'removeManager', email: key }, () => setOpenEmail(null))
              }
            />
          );
        })}
      </Glass>
      {!canEdit ? null : adding ? (
        <Panel>
          <Text accessibilityRole="header" style={[type.headline, { color: palette.ink }]}>
            Add a manager
          </Text>
          <TextField label="Name" maxLength={100} {...field('name')} />
          <TextField
            label="Email"
            hint={'The email of the Google account they\u2019ll sign in with.'}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={254}
            {...field('email')}
          />
          <SegmentedControl
            accessibilityLabel="Role"
            options={ROLES}
            value={role}
            onChange={setRole}
          />
          <Text style={[type.caption, { color: palette.inkMuted }]}>
            {role === 'lead'
              ? 'Can do everything, and add or remove managers.'
              : 'Can handle requests, fobs and visitors.'}
          </Text>
          <Button label="Add manager" onPress={add} busy={change.isPending} />
          <Button kind="quiet" label="Cancel" onPress={close} disabled={change.isPending} />
        </Panel>
      ) : (
        <View style={{ paddingHorizontal: 16, paddingTop: 16 }}>
          <Button
            icon="add"
            label="Add a manager"
            onPress={() => {
              setAdded(null);
              setOpenEmail(null);
              change.reset();
              setAdding(true);
            }}
          />
        </View>
      )}
    </Page>
  );
}
