// The managers' queue of requests, one kind at a time: what needs doing, then what is finished.
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { ServiceOverviewReply, ServiceRow } from '../../../shared/serviceReplies';
import type { ServiceKind } from '../../../shared/services';
import { useAuth } from '../../auth';
import { serviceErrorMessage, useServiceList, useServiceOverview } from '../../data/services';
import { BackBar } from '../../ui/BackBar';
import { Button, Notice, StatusPill, TextField } from '../../ui/form';
import { Icon } from '../../ui/Icon';
import { ScreenBackground } from '../../ui/ScreenBackground';
import { fontFamily, useTheme } from '../../ui/theme';
import { Chips, Loading, Page } from '../access-admin/parts';
import { Bookings } from './Bookings';
import { gate, TITLE } from './parts';
import {
  byline,
  datePassed,
  isSafety,
  KIND_LABEL,
  matches,
  rowTitle,
  split,
  statusPill,
} from './words';

const MAX_KINDS = 5;

type Entry =
  | { key: string; request: ServiceRow; first: boolean; last: boolean }
  | { key: 'upcoming' }
  | { key: 'earlier'; count: number };

const entries = (rows: ServiceRow[]): Entry[] =>
  rows.map((request, i) => ({
    key: request.id,
    request,
    first: i === 0,
    last: i === rows.length - 1,
  }));

function RequestRow({
  request: r,
  first,
  last,
}: {
  request: ServiceRow;
  first: boolean;
  last: boolean;
}) {
  const { palette, type, tokens } = useTheme();
  const now = new Date();
  const radius = tokens.radii.lg;
  const title = rowTitle(r, now);
  const who = byline(r, now);
  const pill = statusPill(r.status);
  const safety = isSafety(r);
  const passed = datePassed(r, now);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[
        title,
        pill.label,
        safety && 'Safety concern',
        passed && 'Date passed',
        who,
      ]
        .filter(Boolean)
        .join(', ')}
      onPress={() => router.push(`/access/manage-services/${r.id}` as Href)}
      style={({ pressed }) => ({
        marginHorizontal: 16,
        paddingHorizontal: 16,
        paddingVertical: 12,
        minHeight: 60,
        gap: 6,
        backgroundColor: pressed ? palette.glass : palette.glassStrong,
        borderBottomWidth: last ? 0 : tokens.hairline,
        borderBottomColor: palette.glassBorder,
        borderTopLeftRadius: first ? radius : 0,
        borderTopRightRadius: first ? radius : 0,
        borderBottomLeftRadius: last ? radius : 0,
        borderBottomRightRadius: last ? radius : 0,
      })}
    >
      <Text
        testID="request-title"
        style={[type.body, { color: palette.ink, fontFamily: fontFamily.semibold }]}
      >
        {title}
      </Text>
      <Text style={[type.callout, { color: palette.inkMuted }]}>{who}</Text>
      {/* Under the text, so that long titles keep the full width on narrow phones. */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        <StatusPill label={pill.label} tone={pill.tone} />
        {safety ? <StatusPill label="Safety concern" tone="bad" /> : null}
        {passed ? <StatusPill label="Date passed" tone="bad" /> : null}
      </View>
    </Pressable>
  );
}

function EarlierToggle({
  count,
  open,
  onPress,
}: {
  count: number;
  open: boolean;
  onPress: () => void;
}) {
  const { palette, type, tokens } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Earlier, ${count}`}
      accessibilityState={{ expanded: open }}
      aria-expanded={open}
      onPress={onPress}
      style={{
        marginHorizontal: 16,
        marginTop: 12,
        marginBottom: 8,
        paddingHorizontal: 16,
        minHeight: tokens.minTouchTarget,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
      }}
    >
      <Text style={[type.overline, { color: palette.inkMuted }]}>{`Earlier ${count}`}</Text>
      <View style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }}>
        <Icon name="chevron" size={16} color={palette.inkMuted} />
      </View>
    </Pressable>
  );
}

function Queue({
  kinds,
  kind,
  refetchKinds,
  startWithBookings,
}: {
  kinds: ServiceOverviewReply['kinds'];
  kind: ServiceKind;
  refetchKinds: () => Promise<unknown>;
  startWithBookings: boolean;
}) {
  const { palette, type } = useTheme();
  const insets = useSafeAreaInsets();
  const auth = useAuth();
  const list = useServiceList(kind);
  const [query, setQuery] = useState('');
  const [earlierOpen, setEarlierOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [bookings, setBookings] = useState(startWithBookings);
  // More would push the list off a phone's screen, so the ones with nothing waiting are put away.
  const [everyKind, setEveryKind] = useState(kinds.length <= MAX_KINDS);
  const shownKinds = everyKind ? kinds : kinds.filter((k) => k.open > 0 || k.kind === kind);

  const instead = gate(auth, list.error);
  if (instead) return instead;

  const now = new Date();
  const searching = query.trim() !== '';
  const { open, upcoming, earlier } = split(
    (list.data?.requests ?? []).filter((r) => matches(r, query, now)),
    now,
  );
  // A search looks through finished requests too, so it shows what it finds there.
  const expanded = earlierOpen || searching;
  const data: Entry[] = [
    ...entries(open),
    ...(upcoming.length > 0 ? [{ key: 'upcoming' as const }, ...entries(upcoming)] : []),
    ...(earlier.length > 0 ? [{ key: 'earlier' as const, count: earlier.length }] : []),
    ...(expanded ? entries(earlier) : []),
  ];
  const found = open.length + upcoming.length + earlier.length;
  const retry = () => Promise.all([refetchKinds(), list.refetch()]);

  const header = (
    <View>
      <BackBar title={TITLE} />
      <View style={{ paddingHorizontal: 16, paddingTop: 12, gap: 12 }}>
        {kinds.length > 1 ? (
          <Chips<ServiceKind | 'all'>
            label="Kind of request"
            value={kind}
            onChange={(next) =>
              next === 'all' ? setEveryKind(true) : router.setParams({ kind: next })
            }
            options={[
              ...shownKinds.map((k) => ({
                key: k.kind,
                label: KIND_LABEL[k.kind],
                count: k.open,
              })),
              ...(shownKinds.length < kinds.length
                ? [{ key: 'all' as const, label: 'All kinds' }]
                : []),
            ]}
          />
        ) : (
          <Text accessibilityRole="header" style={[type.headline, { color: palette.ink }]}>
            {KIND_LABEL[kind]}
          </Text>
        )}
        <TextField
          label="Search"
          hint="Name or details"
          value={query}
          onChangeText={setQuery}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
        />
        <Text aria-live="polite" style={[type.caption, { color: palette.inkMuted }]}>
          {searching && list.data ? `${found} ${found === 1 ? 'match' : 'matches'}` : ''}
        </Text>
      </View>
      {list.isError ? (
        <Notice
          tone="bad"
          title={'The list couldn\u2019t be loaded'}
          body={serviceErrorMessage(list.error)}
          action={{ label: 'Try again', onPress: () => void retry(), busy: list.isFetching }}
        />
      ) : null}
      {list.data && !searching && open.length === 0 ? (
        <Text
          aria-live="polite"
          style={[type.body, { color: palette.inkMuted, textAlign: 'center', padding: 24 }]}
        >
          Nothing needs doing.
        </Text>
      ) : null}
      {kind === 'space' && list.data && !searching ? (
        <View style={{ paddingHorizontal: 16, gap: 12 }}>
          <Button
            kind="secondary"
            icon="calendar"
            label={bookings ? 'Hide all bookings' : 'See all bookings'}
            expanded={bookings}
            onPress={() => setBookings(!bookings)}
          />
          <Button
            kind="secondary"
            icon="add"
            label="Add an event"
            onPress={() => router.push('/access/manage-services/new' as Href)}
          />
        </View>
      ) : null}
      {kind === 'space' && bookings && !searching ? <Bookings /> : null}
      <View style={{ height: 12 }} />
    </View>
  );

  const empty = !list.data ? (
    list.isError ? undefined : (
      <Loading label="Loading the list" />
    )
  ) : searching ? (
    <Notice
      title={`No match for \u201C${query.trim()}\u201D`}
      action={{ label: 'Clear', onPress: () => setQuery('') }}
    />
  ) : undefined;

  return (
    <ScreenBackground sky>
      <FlatList
        data={data}
        keyExtractor={(item) => item.key}
        renderItem={({ item }) =>
          'request' in item ? (
            <RequestRow request={item.request} first={item.first} last={item.last} />
          ) : !('count' in item) ? (
            <Text
              accessibilityRole="header"
              style={[
                type.overline,
                {
                  color: palette.inkMuted,
                  paddingHorizontal: 32,
                  paddingTop: 24,
                  paddingBottom: 8,
                },
              ]}
            >
              Coming up
            </Text>
          ) : (
            <EarlierToggle
              count={item.count}
              open={expanded}
              onPress={() => setEarlierOpen((v) => !v)}
            />
          )
        }
        // Elements, not components, so that the search box keeps focus while typing.
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        refreshing={refreshing}
        onRefresh={() => {
          setRefreshing(true);
          void retry().finally(() => setRefreshing(false));
        }}
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
      />
    </ScreenBackground>
  );
}

export default function ListScreen() {
  const auth = useAuth();
  const { kind: asked, bookings } = useLocalSearchParams<{ kind?: string; bookings?: string }>();
  const overview = useServiceOverview();

  const instead = gate(auth, overview.error);
  if (instead) return instead;

  const kinds = overview.data?.kinds;
  const kind = (
    kinds?.find((k) => k.kind === asked) ??
    kinds?.find((k) => k.open > 0) ??
    kinds?.[0]
  )?.kind;
  if (!kinds || !kind) {
    return (
      <Page title={TITLE}>
        {overview.isError ? (
          <Notice
            tone="bad"
            title={'The list couldn\u2019t be loaded'}
            body={serviceErrorMessage(overview.error)}
            action={{
              label: 'Try again',
              onPress: () => void overview.refetch(),
              busy: overview.isFetching,
            }}
          />
        ) : (
          <Loading label="Loading the list" />
        )}
      </Page>
    );
  }
  return (
    <Queue
      // Following an old bookings link opens them even if this page is already showing.
      key={bookings}
      kinds={kinds}
      kind={kind}
      refetchKinds={overview.refetch}
      startWithBookings={bookings === 'open'}
    />
  );
}
