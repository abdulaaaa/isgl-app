// Who the managers are and what each looks after. Leads add, change and remove people.
import { useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import type { ManagerRow } from '../../../shared/fobReplies';
import { MANAGER_AREAS, type ManagerArea, type ManagerRole } from '../../../shared/fobs';
import { useAuth } from '../../auth';
import { fobErrorMessage, useManagerChange, useManagers } from '../../data/fobs';
import { Button, Notice, StatusPill, TextField } from '../../ui/form';
import { Glass } from '../../ui/Glass';
import { Icon } from '../../ui/Icon';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { fontFamily, tokens, useTheme } from '../../ui/theme';
import { ConfirmButton } from '../access/parts';
import { SwitchRow } from '../settings/controls';
import { checkManager, type FieldErrors } from './check';
import { Panel } from './DetailActions';
import { gate, Loading, Page } from './parts';
import { AREA_LABEL, areasText, dateOf } from './words';

const ROLES = [
  { key: 'manager', label: 'Manager' },
  { key: 'lead', label: 'Lead' },
] as const;
const ROLE_LABEL: Record<ManagerRole, string> = { lead: 'Lead', manager: 'Manager' };
const BLANK = { name: '', email: '' };
const FIRST_AREAS: ManagerArea[] = ['fobs'];
const LEADS = 'Leads can do everything and choose managers';

function AreaToggles({
  value,
  onChange,
  error,
}: {
  value: readonly ManagerArea[];
  onChange: (areas: ManagerArea[]) => void;
  error?: string;
}) {
  const { palette, type } = useTheme();
  return (
    <View role="group" aria-label="Looks after">
      <Text style={[type.callout, { color: palette.ink }]}>Looks after</Text>
      {MANAGER_AREAS.map((area) => (
        <SwitchRow
          key={area}
          indent={0}
          label={AREA_LABEL[area]}
          value={value.includes(area)}
          onValueChange={(on) =>
            onChange(MANAGER_AREAS.filter((a) => (a === area ? on : value.includes(a))))
          }
        />
      ))}
      {error ? (
        <Text aria-live="polite" style={[type.caption, { color: palette.danger }]}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

/** What someone on the list can be changed to: their areas, or between lead and manager. */
function Access({
  manager: m,
  onSave,
  busy,
}: {
  manager: ManagerRow;
  onSave: (role: ManagerRole, areas?: ManagerArea[]) => void;
  busy: boolean;
}) {
  const { palette, type } = useTheme();
  const [areas, setAreas] = useState(m.areas);
  const [demoting, setDemoting] = useState(false);
  const [error, setError] = useState<string>();
  const saveAreas = () => {
    if (areas.length === 0) return setError('Choose at least one area.');
    setError(undefined);
    onSave('manager', areas);
  };
  const toggles = <AreaToggles value={areas} onChange={setAreas} error={error} />;

  if (m.role === 'manager') {
    return (
      <>
        {toggles}
        <Button kind="secondary" label="Save areas" onPress={saveAreas} busy={busy} />
        <Button
          kind="secondary"
          label="Make lead"
          hint={LEADS}
          onPress={() => onSave('lead')}
          busy={busy}
        />
      </>
    );
  }
  return (
    <>
      <Text style={[type.callout, { color: palette.ink }]}>{LEADS}</Text>
      {demoting ? (
        <>
          {toggles}
          <Button kind="secondary" label="Save as manager" onPress={saveAreas} busy={busy} />
          <Button
            kind="quiet"
            label="Keep as lead"
            onPress={() => setDemoting(false)}
            disabled={busy}
          />
        </>
      ) : (
        <Button kind="secondary" label="Make manager" onPress={() => setDemoting(true)} />
      )}
    </>
  );
}

function Person({
  manager: m,
  first,
  open,
  onToggle,
  onSave,
  onRemove,
  busy,
}: {
  manager: ManagerRow;
  first: boolean;
  open: boolean;
  /** Absent when this person can't be changed by whoever is looking. */
  onToggle?: () => void;
  onSave: (role: ManagerRole, areas?: ManagerArea[]) => void;
  onRemove: () => void;
  busy: boolean;
}) {
  const { palette, type } = useTheme();
  const areas = areasText(m.role, m.areas);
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
        <Text style={[type.callout, { color: palette.ink }]}>{areas}</Text>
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
          accessibilityLabel={`${m.name}, ${ROLE_LABEL[m.role]}, ${m.email}, ${areas}`}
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
          {/* Starts again from the saved record whenever that changes. */}
          <Access key={`${m.role}:${m.areas.join()}`} manager={m} onSave={onSave} busy={busy} />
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
  const [areas, setAreas] = useState(FIRST_AREAS);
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
    setAreas(FIRST_AREAS);
    setErrors({});
    change.reset();
  };
  const field = (key: keyof typeof BLANK) => ({
    value: form[key],
    error: errors[key],
    onChangeText: (text: string) => setForm((f) => ({ ...f, [key]: text })),
  });
  const add = () => {
    const email = form.email.trim().toLowerCase();
    const known = managers.find((m) => m.email === email);
    // Adding over someone would replace what they look after, so show that instead.
    if (known) {
      if (!known.isYou) setOpenEmail(known.email);
      return setErrors({ email: 'They\u2019re already on the list above.' });
    }
    const chosen = role === 'manager' ? { areas } : {};
    send({ action: 'saveManager', ...form, role, ...chosen }, () => {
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
          ? 'Managers look after the areas shown. Leads can do everything and change this list.'
          : 'Managers look after the areas shown. Ask a lead to change this list.'}
      </Text>
      {change.error ? <Notice tone="bad" title={fobErrorMessage(change.error)} /> : null}
      {added ? (
        <View aria-live="polite">
          <Notice
            title="Manager added"
            body={`Ask them to open Services and sign in with Google as ${added}.`}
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
              onSave={(next, chosen) =>
                send(
                  { action: 'saveManager', email: key, name: m.name, role: next, areas: chosen },
                  () => setOpenEmail(null),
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
          {role === 'lead' ? (
            <Text style={[type.callout, { color: palette.ink }]}>{LEADS}</Text>
          ) : (
            <AreaToggles value={areas} onChange={setAreas} error={errors.areas} />
          )}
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
