// The private lists managers keep: parking, housing, repairs and staff links.
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useState, type RefObject } from 'react';
import { Text, View } from 'react-native';

import type { Answers } from '../../../shared/cases';
import { siteOf } from '../../../shared/content';
import { localDate } from '../../../shared/fobs';
import {
  keyOf,
  plateOf,
  REGISTER_SPECS,
  wrongValues,
  type Register,
  type RegisterField,
  type RegisterRecord,
} from '../../../shared/registers';
import { useAuth } from '../../auth';
import { useMemberHome } from '../../data/fobs';
import {
  registerErrorMessage,
  useRegister,
  useRegisterChange,
  type RegisterChange,
} from '../../data/registers';
import { useServiceDetail } from '../../data/services';
import { useNow } from '../../hooks/useNow';
import { Button, Notice, StatusPill, TextField } from '../../ui/form';
import { Icon } from '../../ui/Icon';
import { fontFamily, tokens, useTheme } from '../../ui/theme';
import { Panel } from '../access-admin/DetailActions';
import { Chips, Loading, Page } from '../access-admin/parts';
import { whenText } from '../access-admin/words';
import { Answer, field, moneyText, WRONG } from '../access/CaseFields';
import type { Focusable } from '../access/fields';
import { ConfirmButton, TextLink, useOnce } from '../access/parts';
import { newId } from '../info-admin/fields';
import {
  fromRequest,
  inOrder,
  lineOf,
  LIST_WORDS,
  listsFor,
  matches,
  roomNow,
  type Line,
  type RoomNames,
} from './words';
import { Press } from '../../ui/motion/Press';
import { Expand } from '../../ui/motion/Expand';

const TITLE = 'Lists';
const STEP = 30;

function messageFor(f: RegisterField, value: string | undefined): string {
  if (f.key === 'until' && value) return 'Choose a last day, not before the first.';
  if (f.key === 'plate') return 'Enter 2 to 12 letters or numbers.';
  if (f.key === 'region') return 'Enter the state, like IN.';
  if (f.key === 'url') return 'Enter a full link that starts with https://';
  if (f.room) return 'Choose a room.';
  return WRONG[f.type];
}

/** Drops what was left empty, and writes money the way it is kept. */
const cleaned = (fields: readonly RegisterField[], values: Answers): Answers =>
  Object.fromEntries(
    fields
      .map((f) => {
        const v = (values[f.key] ?? '').trim();
        if (f.type === 'money') return [f.key, moneyText(v)] as const;
        return [f.key, f.key === 'plate' || f.key === 'region' ? plateOf(v) : v] as const;
      })
      .filter(([, v]) => v !== ''),
  );

function RecordForm({
  register,
  start,
  editing,
  rooms,
  today,
  busy,
  onSave,
  onCancel,
}: {
  register: Register;
  start: Answers;
  editing: boolean;
  rooms: RoomNames;
  today: string;
  busy: boolean;
  onSave: (values: Answers) => void;
  onCancel: () => void;
}) {
  const { palette, type } = useTheme();
  const { fields } = REGISTER_SPECS[register];
  const [values, setValues] = useState(start);
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const [refs] = useState(() => new Map<string, RefObject<Focusable | null>>());
  const ref = (name: string) => {
    const known = refs.get(name) ?? { current: null };
    refs.set(name, known);
    return known;
  };
  const change = (key: string, value: string) => {
    setValues((old) => {
      const next = { ...old, [key]: value };
      // A last day that no longer follows the first is asked again.
      if (key === 'from' && next.until && next.until < value) delete next.until;
      return next;
    });
    setErrors(({ [field(key)]: _, ...others }) => others);
  };
  const save = () => {
    const sent = cleaned(fields, values);
    const wrong = wrongValues(register, sent, today);
    setErrors(
      Object.fromEntries(
        fields
          .filter((f) => wrong.includes(f.key))
          .map((f) => [field(f.key), messageFor(f, sent[f.key])]),
      ),
    );
    if (wrong.length > 0) refs.get(field(wrong[0]!))?.current?.focus();
    else onSave(sent);
  };
  const site = values.url ? siteOf(values.url.trim()) : null;
  return (
    <View style={{ gap: 16 }}>
      {fields.map((f) =>
        editing && f.fixed ? null : (
          <Answer
            key={f.key}
            question={
              f.room
                ? {
                    key: f.key,
                    label: f.label,
                    required: true,
                    type: 'choice',
                    options: [...rooms].map(([key, label]) => ({ key, label })),
                  }
                : f.key === 'url' && site
                  ? { ...f, hint: `Goes to ${site}` }
                  : f
            }
            value={values[f.key]}
            onChange={(v) => change(f.key, v)}
            form={{ errors, ref }}
            today={today}
            after={f.key === 'until' ? values.from || undefined : undefined}
          />
        ),
      )}
      {editing && fields.some((f) => f.fixed) ? (
        <Text style={[type.callout, { color: palette.inkMuted }]}>
          To correct the plate or state, remove this vehicle and add it again.
        </Text>
      ) : null}
      <Button label="Save" onPress={save} busy={busy} />
      <Button kind="quiet" label="Cancel" onPress={onCancel} disabled={busy} />
    </View>
  );
}

type Shared = {
  register: Register;
  rooms: RoomNames;
  today: string;
  busy: boolean;
  change: (c: RegisterChange) => void;
};

function RecordPanel({
  line: { record, title, details, pill },
  open,
  onToggle,
  canChange,
  ...shared
}: Shared & { line: Line; open: boolean; onToggle: () => void; canChange: boolean }) {
  const { palette, type } = useTheme();
  const { change, busy } = shared;
  const { id, version, values } = record;
  const words = (
    <View style={{ flex: 1, gap: 4 }}>
      <Text style={[type.body, { color: palette.ink, fontFamily: fontFamily.semibold }]}>
        {title}
      </Text>
      {details.map((d, i) => (
        <Text key={i} style={[type.callout, { color: palette.inkMuted }]}>
          {d}
        </Text>
      ))}
      {pill ? <StatusPill label={pill.label} tone={pill.tone} /> : null}
    </View>
  );
  return (
    <Panel>
      {canChange ? (
        <Press
          accessibilityRole="button"
          accessibilityLabel={[title, pill?.label, ...details].filter(Boolean).join(', ')}
          accessibilityHint="Opens it to change"
          accessibilityState={{ expanded: open }}
          aria-expanded={open}
          onPress={onToggle}
          style={{ minHeight: tokens.minTouchTarget, flexDirection: 'row', gap: 12 }}
        >
          {words}
          <Icon name="edit" size={18} color={palette.accent} />
        </Press>
      ) : (
        words
      )}
      {values.url && siteOf(values.url) ? (
        <TextLink label={`Open ${siteOf(values.url)}`} url={values.url} />
      ) : null}
      <Expand open={open}>
        <View style={{ gap: 12 }}>
          <Text style={[type.caption, { color: palette.inkMuted }]}>
            {`Last changed by ${record.updatedBy || 'someone'}, ${whenText(record.updatedAt, new Date())}`}
          </Text>
          <RecordForm
            {...shared}
            start={values}
            editing
            onSave={(next) => change({ action: 'save', id, version, values: next })}
            onCancel={onToggle}
          />
          <ConfirmButton
            label="Remove"
            question={`Remove ${title}?`}
            detail={'It can\u2019t be brought back.'}
            confirmLabel="Remove for good"
            busy={busy}
            onConfirm={() => change({ action: 'remove', id, version })}
          />
        </View>
      </Expand>
    </Panel>
  );
}

const NONE: RegisterRecord[] = [];

function RegisterList({
  register,
  isLead,
  prefill,
}: {
  register: Register;
  isLead: boolean;
  prefill: Answers | null;
}) {
  const { palette, type } = useTheme();
  const today = localDate(useNow(60_000));
  const housing = register === 'rooms' || register === 'stays';
  const list = useRegister(register);
  const roomList = useRegister('rooms', housing);
  const stayList = useRegister('stays', housing);
  const send = useRegisterChange(register);
  const [busy, once] = useOnce();
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(STEP);
  const [open, setOpen] = useState<string | null>(null);
  /** Chosen once per new record, so that saving again after a lost reply can't add it twice. */
  const [adding, setAdding] = useState<string | null>(() => (prefill ? newId() : null));
  const [saved, setSaved] = useState(false);
  const words = LIST_WORDS[register];
  const canChange = REGISTER_SPECS[register].area !== null || isLead;

  const rooms: RoomNames = new Map(
    [...(roomList.data?.records ?? NONE)]
      .sort((a, b) => a.values.name!.localeCompare(b.values.name!, undefined, { numeric: true }))
      .map((r) => [r.id, r.values.name!]),
  );
  const failed = [list, ...(housing ? [roomList, stayList] : [])].filter((q) => q.isError);
  const ready = list.data && (!housing || (roomList.data && stayList.data));

  const close = () => {
    setOpen(null);
    setAdding(null);
    send.reset();
  };
  const change = (c: RegisterChange) =>
    void once(async () => {
      setSaved(false);
      try {
        await send.mutateAsync(c);
        close();
        setSaved(true);
      } catch {
        // `send.error` says it on the page.
      }
    });
  const shared = { register, rooms, today, busy, change };

  if (failed.length > 0 && !ready) {
    return (
      <Notice
        tone="bad"
        title={'The list couldn\u2019t be loaded'}
        body={registerErrorMessage(failed[0]!.error)}
        action={{
          label: 'Try again',
          onPress: () => failed.forEach((q) => void q.refetch()),
          busy: failed.some((q) => q.isFetching),
        }}
      />
    );
  }
  if (!ready) return <Loading label="Loading the list" />;

  const lines = inOrder(
    register,
    list
      .data!.records.map((r) => {
        const line = lineOf(register, r, today, rooms);
        return register === 'rooms'
          ? { ...line, pill: roomNow(r.id, stayList.data!.records, today) }
          : line;
      })
      .filter((l) => matches(l, query)),
    today,
  );
  const searching = query.trim() !== '';
  const noRooms = register === 'stays' && rooms.size === 0;
  const error = send.error ? <Notice tone="bad" title={registerErrorMessage(send.error)} /> : null;

  return (
    <>
      <View style={{ paddingHorizontal: 16, paddingTop: 16, gap: 12 }}>
        <TextField
          label="Search"
          hint={words.search}
          value={query}
          onChangeText={(q) => {
            setQuery(q);
            setShown(STEP);
          }}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
        />
        <Text aria-live="polite" style={[type.caption, { color: palette.inkMuted }]}>
          {saved ? 'Saved. ' : ''}
          {searching ? `${lines.length} found` : `${lines.length} on this list`}
        </Text>
        {canChange && adding === null && !noRooms ? (
          <Button
            icon="add"
            kind="secondary"
            label={`Add ${words.one}`}
            onPress={() => {
              close();
              setSaved(false);
              setAdding(newId());
            }}
          />
        ) : null}
      </View>
      {list.data!.full ? (
        <Notice
          tone="bad"
          title={'This isn\u2019t the whole list'}
          body={
            'It is too long to show at once, so older ones are missing. Something you can\u2019t find here may still be on it.'
          }
        />
      ) : null}
      {list.data!.notCopied > 0 ? (
        <Notice
          tone="bad"
          title={
            list.data!.notCopied === 1
              ? 'One record in the older portal couldn\u2019t be copied'
              : `${list.data!.notCopied} records in the older portal couldn\u2019t be copied`
          }
          body={'Something in them is missing or isn\u2019t right. Add them here by hand.'}
        />
      ) : null}
      {noRooms ? (
        <Notice
          title="Add your rooms first"
          body="A stay needs a room."
          action={{ label: 'Go to rooms', onPress: () => router.setParams({ list: 'rooms' }) }}
        />
      ) : null}
      {adding !== null && !noRooms ? (
        <Panel>
          <Text accessibilityRole="header" style={[type.headline, { color: palette.ink }]}>
            {`Add ${words.one}`}
          </Text>
          <RecordForm
            {...shared}
            start={prefill ?? {}}
            editing={false}
            onSave={(values) =>
              change({ action: 'save', id: keyOf(register, values) ?? adding, version: 0, values })
            }
            onCancel={close}
          />
          {error}
        </Panel>
      ) : null}
      {adding === null && !lines.some((l) => l.record.id === open) ? error : null}
      {lines.slice(0, shown).map((line) => (
        <View key={line.record.id}>
          <RecordPanel
            // A newer version starts the form again from what is there now.
            key={line.record.version}
            {...shared}
            line={line}
            canChange={canChange}
            open={open === line.record.id}
            onToggle={() => {
              const next = open === line.record.id ? null : line.record.id;
              close();
              setSaved(false);
              setOpen(next);
            }}
          />
          {open === line.record.id ? error : null}
        </View>
      ))}
      {lines.length === 0 && adding === null && !noRooms ? (
        <Text style={[type.body, { color: palette.inkMuted, textAlign: 'center', padding: 24 }]}>
          {searching ? `Nothing here matches \u201c${query.trim()}\u201d.` : 'Nothing here yet.'}
        </Text>
      ) : null}
      {lines.length > shown ? (
        <View style={{ paddingHorizontal: 16, paddingTop: 16 }}>
          <Button
            kind="secondary"
            label={`Show more (${lines.length - shown} left)`}
            onPress={() => setShown(shown + STEP)}
          />
        </View>
      ) : null}
    </>
  );
}

/** Waits for the request a new record starts from. */
function FromRequest({
  requestId,
  ...rest
}: {
  requestId: string;
  register: Register;
  isLead: boolean;
}) {
  const detail = useServiceDetail(requestId);
  if (!detail.data && !detail.isError) return <Loading label="Loading the request" />;
  const start = detail.data && fromRequest(detail.data.request);
  return (
    <>
      {start ? null : (
        <Notice tone="bad" title={'The request couldn\u2019t be loaded, so the form is empty.'} />
      )}
      <RegisterList {...rest} prefill={start?.register === rest.register ? start.values : {}} />
    </>
  );
}

export default function ListsScreen() {
  const { palette, type } = useTheme();
  const auth = useAuth();
  const params = useLocalSearchParams<{ list?: string; request?: string }>();
  const home = useMemberHome();

  if (auth.status === 'signedOut') {
    return (
      <Page title={TITLE}>
        <Notice
          title="Sign in to see the lists"
          action={{ label: 'Go to Services', onPress: () => router.push('/access' as Href) }}
        />
      </Page>
    );
  }
  if (!home.data) {
    return (
      <Page title={TITLE}>
        {home.isError ? (
          <Notice
            tone="bad"
            title={'The lists couldn\u2019t be loaded'}
            action={{
              label: 'Try again',
              onPress: () => void home.refetch(),
              busy: home.isFetching,
            }}
          />
        ) : (
          <Loading label="Checking your sign-in" />
        )}
      </Page>
    );
  }
  const lists = listsFor(home.data.managerAreas);
  const register = lists.find((r) => r === params.list) ?? lists[0];
  if (!register) {
    return (
      <Page title={TITLE}>
        <Notice title="Only managers can open this page." />
      </Page>
    );
  }
  const { isLead } = home.data;
  return (
    <Page title={TITLE}>
      <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
        {lists.length > 1 ? (
          <Chips
            label="Which list"
            value={register}
            onChange={(list) => router.setParams({ list, request: undefined })}
            options={lists.map((key) => ({ key, label: LIST_WORDS[key].label }))}
          />
        ) : (
          <Text accessibilityRole="header" style={[type.headline, { color: palette.ink }]}>
            {LIST_WORDS[register].label}
          </Text>
        )}
      </View>
      {params.request ? (
        <FromRequest
          key={register}
          requestId={params.request}
          register={register}
          isLead={isLead}
        />
      ) : (
        <RegisterList key={register} register={register} isLead={isLead} prefill={null} />
      )}
    </Page>
  );
}
