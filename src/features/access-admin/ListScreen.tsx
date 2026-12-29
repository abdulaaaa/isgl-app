// The managers' queue: requests, fobs and visitors, with search and filters.
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '../../auth';
import { useAdminList, useAdminRefresh } from '../../data/fobs';
import { BackBar } from '../../ui/BackBar';
import { Button, Notice, StatusPill, TextField } from '../../ui/form';
import { ScreenBackground } from '../../ui/ScreenBackground';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { fontFamily, useTheme } from '../../ui/theme';
import {
  emptyText,
  FILTERS,
  itemsFor,
  matches,
  parseView,
  VIEWS,
  type ListItem,
  type ViewKey,
} from './list';
import { Chips, gate, Loading, TestLabel } from './parts';

/** The second list a view needs: door updates and missing numbers cross requests and fobs. */
const ALSO: Record<ViewKey, ViewKey> = { requests: 'fobs', fobs: 'requests', visitors: 'visitors' };

function ItemRow({ item, first, last }: { item: ListItem; first: boolean; last: boolean }) {
  const { palette, type, tokens } = useTheme();
  const radius = tokens.radii.lg;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[item.name, item.pill.label, item.context, item.test && 'Test']
        .filter(Boolean)
        .join(', ')}
      onPress={() => router.push(`/access/manage/${item.id}`)}
      style={({ pressed }) => ({
        marginHorizontal: 16,
        paddingHorizontal: 16,
        paddingVertical: 10,
        minHeight: 60,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: pressed ? palette.glass : palette.glassStrong,
        borderBottomWidth: last ? 0 : tokens.hairline,
        borderBottomColor: palette.glassBorder,
        borderTopLeftRadius: first ? radius : 0,
        borderTopRightRadius: first ? radius : 0,
        borderBottomLeftRadius: last ? radius : 0,
        borderBottomRightRadius: last ? radius : 0,
      })}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[type.body, { color: palette.ink, fontFamily: fontFamily.semibold }]}>
          {item.name}
        </Text>
        <Text style={[type.callout, { color: palette.inkMuted }]}>{item.context}</Text>
        {item.test ? <TestLabel /> : null}
      </View>
      {/* The pill lines itself up with the top of its parent; this centres it in the row. */}
      <View>
        <StatusPill label={item.pill.label} tone={item.pill.tone} />
      </View>
    </Pressable>
  );
}

export default function ListScreen() {
  const { palette, type } = useTheme();
  const insets = useSafeAreaInsets();
  const auth = useAuth();
  const view = parseView(useLocalSearchParams<{ view?: string }>().view);
  const main = useAdminList(view);
  const also = useAdminList(ALSO[view]);
  const [chosen, setChosen] = useState<Partial<Record<ViewKey, string>>>({});
  const [query, setQuery] = useState('');
  const refresh = useAdminRefresh();

  const instead = gate(auth, main.error ?? also.error);
  if (instead) return instead;

  const data = { ...also.data, ...main.data };
  const loaded = main.data !== undefined && (view === 'visitors' || also.data !== undefined);
  const failed = main.isError || also.isError || refresh.isError;
  const filter = chosen[view] ?? FILTERS[view][0]!.key;
  const searched = itemsFor(view, data, new Date()).filter((item) => matches(item, query));
  const shown = loaded ? searched.filter((item) => item.filters.includes(filter)) : [];
  const doors = view === 'visitors' ? 0 : (data.fobs?.filter((f) => f.doorUpdate).length ?? 0);
  const retry = () => {
    refresh.reset();
    return Promise.all([main.refetch(), also.refetch()]);
  };

  const showDoors = () => {
    setQuery('');
    setChosen((c) => ({ ...c, fobs: 'door' }));
    router.setParams({ view: 'fobs' });
  };

  const header = (
    <View>
      <BackBar title="Key fobs" />
      <View style={{ paddingHorizontal: 16, paddingTop: 12, gap: 12 }}>
        <SegmentedControl
          accessibilityLabel="What to list"
          options={VIEWS}
          value={view}
          onChange={(next) => router.setParams({ view: next })}
        />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Button
            kind="secondary"
            icon="add"
            label="Hand over a fob"
            onPress={() => router.push('/access/manage/new')}
            style={{ flexGrow: 1 }}
          />
          <Button
            kind="secondary"
            icon="group"
            label="Managers"
            onPress={() => router.push('/access/manage/managers')}
            style={{ flexGrow: 1 }}
          />
          <Button
            kind="secondary"
            label="Refresh"
            busy={refresh.isPending}
            onPress={() => refresh.mutate(view)}
            style={{ flexGrow: 1 }}
          />
        </View>
        <TextField
          label="Search"
          hint="Name, email, phone or fob number"
          value={query}
          onChangeText={setQuery}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
        />
        <Chips
          label="Filter"
          value={filter}
          onChange={(key) => setChosen((c) => ({ ...c, [view]: key }))}
          options={FILTERS[view].map(({ key, label }) => ({
            key,
            label,
            count: loaded ? searched.filter((i) => i.filters.includes(key)).length : undefined,
          }))}
        />
        <Text aria-live="polite" style={[type.caption, { color: palette.inkMuted }]}>
          {query.trim() && loaded
            ? `${shown.length} ${shown.length === 1 ? 'match' : 'matches'}`
            : ''}
        </Text>
      </View>
      {doors > 0 && !(view === 'fobs' && filter === 'door') ? (
        <Notice
          tone="bad"
          title={doors === 1 ? '1 fob still opens the door' : `${doors} fobs still open the door`}
          action={{ label: doors === 1 ? 'Show it' : 'Show them', onPress: showDoors }}
        />
      ) : null}
      {failed ? (
        <Notice
          tone="bad"
          title={'The list couldn\u2019t be loaded'}
          body="Check your connection and try again."
          action={{ label: 'Try again', onPress: () => void retry(), busy: main.isFetching }}
        />
      ) : null}
      <View style={{ height: 12 }} />
    </View>
  );

  const empty = !loaded ? (
    failed ? undefined : (
      <Loading label="Loading the list" />
    )
  ) : query.trim() ? (
    <Notice
      title={`No match for \u201C${query.trim()}\u201D`}
      action={{ label: 'Clear', onPress: () => setQuery('') }}
    />
  ) : (
    <Text
      aria-live="polite"
      style={[type.body, { color: palette.inkMuted, textAlign: 'center', padding: 24 }]}
    >
      {emptyText(view, filter)}
    </Text>
  );

  return (
    <ScreenBackground sky>
      <FlatList
        data={shown}
        keyExtractor={(item) => item.key}
        renderItem={({ item, index }) => (
          <ItemRow item={item} first={index === 0} last={index === shown.length - 1} />
        )}
        // Elements, not components, so that the search box keeps focus while typing.
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        refreshing={refresh.isPending}
        onRefresh={() => refresh.mutate(view)}
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
      />
    </ScreenBackground>
  );
}
