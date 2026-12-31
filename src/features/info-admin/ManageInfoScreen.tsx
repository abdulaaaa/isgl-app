// Where leads change what the masjid tells people.
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { SECTIONS, type Content, type ContentState, type Section } from '../../../shared/content';
import { useAuth } from '../../auth';
import { MASJID } from '../../config/masjid';
import { contentRefusal, useContentState, useSaveSection } from '../../data/content';
import { localDateOf } from '../../domain/time';
import { Button, Notice, StatusPill } from '../../ui/form';
import { Icon } from '../../ui/Icon';
import { fontFamily, tokens, useTheme } from '../../ui/theme';
import { Panel } from '../access-admin/DetailActions';
import { Loading, Page } from '../access-admin/parts';
import { ConfirmButton } from '../access/parts';
import { NavRow, RowGroup } from '../access/rows';
import { SwitchRow } from '../settings/controls';
import {
  HIDDEN,
  itemsOf,
  LISTS,
  newId,
  ORDER,
  SCHOOL,
  toValues,
  withItems,
  type Item,
  type ListSection,
} from './fields';
import { ItemForm } from './ItemForm';
import { Press } from '../../ui/motion/Press';
import { Expand } from '../../ui/motion/Expand';

const TITLE = 'Update information';
const specOf = (s: Section) => (s === 'school' ? SCHOOL : LISTS[s]);

type Save = (value: Content[Section], onDone: () => void) => void;

function ItemList({
  section,
  content,
  save,
  busy,
}: {
  section: ListSection;
  content: Content;
  save: Save;
  busy: boolean;
}) {
  const { palette, type } = useTheme();
  const spec = LISTS[section];
  const items = itemsOf(content, section);
  const fields = [...spec.fields, HIDDEN];
  const [open, setOpen] = useState<string | null>(null);
  /** Chosen once per new item, so that saving again after a lost reply can't add it twice. */
  const [adding, setAdding] = useState<string | null>(null);
  const close = () => {
    setOpen(null);
    setAdding(null);
  };
  const saveAll = (next: Item[]) => save(withItems(content, section, next), close);
  const put = (item: Item) =>
    saveAll(
      items.some((x) => x.id === item.id)
        ? items.map((x) => (x.id === item.id ? item : x))
        : [...items, item],
    );
  const move = (from: number, to: number) => {
    const next = [...items];
    next.splice(to, 0, ...next.splice(from, 1));
    save(withItems(content, section, next), () => undefined);
  };
  return (
    <>
      {section === 'team' ? (
        <Panel>
          <SwitchRow
            indent={0}
            label="Show the team page"
            detail="Anyone can see the names, roles and emails on it. Ask each person first."
            value={!content.team.hidden}
            disabled={busy}
            onValueChange={(on) => save({ ...content.team, hidden: !on }, () => undefined)}
          />
        </Panel>
      ) : null}
      {items.length === 0 && adding === null ? (
        <Text style={[type.body, { color: palette.inkMuted, textAlign: 'center', padding: 24 }]}>
          Nothing here yet.
        </Text>
      ) : null}
      {items.map((item, i) => {
        const values = item as Record<string, string | boolean>;
        const name = spec.title(values);
        const isOpen = open === item.id;
        return (
          <Panel key={item.id}>
            <Press
              accessibilityRole="button"
              accessibilityLabel={`${name}${item.hidden ? ', hidden' : ''}`}
              accessibilityState={{ expanded: isOpen }}
              aria-expanded={isOpen}
              onPress={() => {
                setAdding(null);
                setOpen(isOpen ? null : item.id);
              }}
              style={{ minHeight: tokens.minTouchTarget, flexDirection: 'row', gap: 12 }}
            >
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[type.body, { color: palette.ink, fontFamily: fontFamily.semibold }]}>
                  {name}
                </Text>
                <Text style={[type.callout, { color: palette.inkMuted }]}>
                  {spec.summary(values)}
                </Text>
                {item.hidden ? <StatusPill label="Hidden" tone="neutral" /> : null}
              </View>
              <Icon name="edit" size={18} color={palette.accent} />
            </Press>
            <Expand open={isOpen}>
              <View style={{ gap: 12 }}>
                <ItemForm
                  fields={fields}
                  schema={spec.schema}
                  start={toValues(fields, item)}
                  rest={{ id: item.id }}
                  busy={busy}
                  onSave={(value) => put(value as Item)}
                  onCancel={close}
                />
                {spec.ordered && items.length > 1 ? (
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Button
                      kind="secondary"
                      label="Move up"
                      disabled={busy || i === 0}
                      onPress={() => move(i, i - 1)}
                      style={{ flex: 1 }}
                    />
                    <Button
                      kind="secondary"
                      label="Move down"
                      disabled={busy || i === items.length - 1}
                      onPress={() => move(i, i + 1)}
                      style={{ flex: 1 }}
                    />
                  </View>
                ) : null}
                <ConfirmButton
                  label="Remove"
                  question={`Remove ${name}?`}
                  confirmLabel="Remove"
                  busy={busy}
                  onConfirm={() => saveAll(items.filter((x) => x.id !== item.id))}
                />
              </View>
            </Expand>
          </Panel>
        );
      })}
      {adding !== null ? (
        <Panel>
          <Text accessibilityRole="header" style={[type.headline, { color: palette.ink }]}>
            {`Add ${spec.one}`}
          </Text>
          <ItemForm
            fields={fields}
            schema={spec.schema}
            start={{
              ...spec.blank(localDateOf(new Date(), MASJID.timeZone)),
              hidden: false,
            }}
            rest={{ id: adding }}
            busy={busy}
            onSave={(value) => put(value as Item)}
            onCancel={close}
          />
        </Panel>
      ) : (
        <View style={{ paddingHorizontal: 16, paddingTop: 16 }}>
          <Button
            icon="add"
            label={`Add ${spec.one}`}
            onPress={() => {
              setOpen(null);
              setAdding(newId());
            }}
          />
        </View>
      )}
    </>
  );
}

function SectionEditor({ section, state }: { section: Section; state: ContentState }) {
  const change = useSaveSection();
  // `isPending` only shows after a render, which is too late to stop a double tap.
  const sending = useRef(false);
  const [saved, setSaved] = useState(false);
  const save: Save = (value, onDone) => {
    if (sending.current) return;
    sending.current = true;
    setSaved(false);
    change.mutate(
      { section, version: state.versions[section], value },
      {
        onSuccess: () => {
          setSaved(true);
          onDone();
        },
        onSettled: () => {
          sending.current = false;
        },
      },
    );
  };
  const refused = contentRefusal(change.error);
  const { content } = state;
  return (
    <>
      <View aria-live="polite">
        {change.error ? (
          <Notice
            tone="bad"
            title={
              refused === 'changed'
                ? 'Another lead changed this first'
                : refused === 'not-lead'
                  ? 'Only leads can change this'
                  : 'That wasn\u2019t saved'
            }
            body={
              refused === 'changed'
                ? section === 'school'
                  ? 'What you typed is still here, and saving again replaces theirs. To see theirs first, go back and open this page again.'
                  : 'What you typed is still here. Check it against theirs, then save again.'
                : refused
                  ? undefined
                  : 'What you typed is still here. Check your connection and save again.'
            }
          />
        ) : saved ? (
          <Notice title="Saved" body="People will see it the next time they open the app." />
        ) : null}
      </View>
      {section === 'school' ? (
        <Panel>
          <ItemForm
            fields={SCHOOL.fields}
            schema={SCHOOL.schema}
            start={toValues(SCHOOL.fields, content.school)}
            busy={change.isPending}
            onSave={(value) => save(value as Content['school'], () => undefined)}
          />
        </Panel>
      ) : (
        <ItemList section={section} content={content} save={save} busy={change.isPending} />
      )}
    </>
  );
}

export default function ManageInfoScreen() {
  const auth = useAuth();
  const { section: asked } = useLocalSearchParams<{ section?: string }>();
  const section = SECTIONS.find((s) => s === asked);
  const state = useContentState();
  if (auth.status === 'signedOut') {
    return (
      <Page>
        <Notice
          title="Sign in to update this"
          action={{ label: 'Go to Services', onPress: () => router.push('/access' as Href) }}
        />
      </Page>
    );
  }
  if (contentRefusal(state.error) === 'not-lead') {
    return (
      <Page>
        <Notice title="Only leads can open this page." />
      </Page>
    );
  }
  return (
    <Page title={section ? specOf(section).label : TITLE}>
      {!state.data ? (
        state.isError ? (
          <Notice
            tone="bad"
            title={'This couldn\u2019t be loaded'}
            body="Check your connection and try again."
            action={{
              label: 'Try again',
              onPress: () => void state.refetch(),
              busy: state.isFetching,
            }}
          />
        ) : (
          <Loading label="Loading" />
        )
      ) : section ? (
        <SectionEditor key={section} section={section} state={state.data} />
      ) : (
        <RowGroup title="What people see">
          {ORDER.map((s) => {
            const { icon, label, detail } = specOf(s);
            return (
              <NavRow
                key={s}
                icon={icon}
                label={label}
                detail={detail}
                href={`/access/manage-info?section=${s}`}
              />
            );
          })}
        </RowGroup>
      )}
    </Page>
  );
}
