import { Link, router, type Href } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';

import type { HomeReply } from '../../../shared/fobReplies';
import { useAuth } from '../../auth';
import { fobErrorMessage, fobErrorReason, useMemberHome } from '../../data/fobs';
import { Button, Notice } from '../../ui/form';
import { Glass } from '../../ui/Glass';
import { Icon } from '../../ui/Icon';
import { ScreenBackground } from '../../ui/ScreenBackground';
import { ScreenHeader } from '../../ui/ScreenHeader';
import { Bone, Skeleton } from '../../ui/Skeleton';
import { useTabBarClearance } from '../../ui/tabs';
import { fontFamily, useTheme } from '../../ui/theme';
import { Account } from './Account';
import { Earlier, RequestCard } from './cards';
import { actionsFor, splitRequests } from './items';
import { useOnline } from './parts';
import { SignedOut } from './SignedOut';

export function Loading() {
  return (
    <Skeleton label="Loading">
      <Glass style={{ marginHorizontal: 16, marginTop: 16, padding: 20, gap: 16 }}>
        <Bone width="35%" />
        <Bone width="70%" height={20} />
        <Bone width="90%" />
      </Glass>
    </Skeleton>
  );
}

function ManageRow() {
  const { palette, type } = useTheme();
  return (
    <Glass style={{ marginHorizontal: 16 }}>
      <Link href={'/access/manage' as Href} asChild>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel="Manage key fobs"
          accessibilityHint="Requests, fobs, visitors and managers"
          style={{
            minHeight: 68,
            paddingHorizontal: 20,
            paddingVertical: 12,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <Icon name="key" size={22} color={palette.accent} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[type.body, { color: palette.ink, fontFamily: fontFamily.semibold }]}>
              Manage key fobs
            </Text>
            <Text style={[type.callout, { color: palette.inkMuted }]}>
              Requests, fobs, visitors and managers
            </Text>
          </View>
          <Icon name="chevron" size={16} color={palette.inkMuted} />
        </Pressable>
      </Link>
    </Glass>
  );
}

function Requests({ data, reload }: { data: HomeReply; reload: () => void }) {
  const { fobs, visits, earlier } = splitRequests(data.requests);
  const next = actionsFor(data.requests);
  return (
    <>
      {data.isManager ? <ManageRow /> : null}
      {[...fobs, ...visits].map((r) => (
        <RequestCard
          key={r.id}
          request={r}
          pinToday={data.canViewPinToday === r.id}
          onRefused={reload}
        />
      ))}
      <View style={{ paddingHorizontal: 16, paddingTop: 16, gap: 12 }}>
        {next.fob ? (
          <Button
            label={next.fob === 'new' ? 'Request a key fob' : 'Request a replacement'}
            kind={next.fob === 'new' ? 'primary' : 'secondary'}
            onPress={() =>
              router.push(
                (next.fob === 'new' ? '/access/request' : '/access/request?reason=lost') as Href,
              )
            }
          />
        ) : null}
        {next.visit ? (
          <Button
            kind="secondary"
            label={'I\u2019m visiting'}
            onPress={() => router.push('/access/visit' as Href)}
          />
        ) : null}
      </View>
      {earlier.length > 0 ? <Earlier requests={earlier} /> : null}
    </>
  );
}

function SignedIn({ email }: { email: string | null }) {
  const home = useMemberHome();
  const online = useOnline();
  const reload = () => void home.refetch();
  const retry = { label: 'Try again', onPress: reload, busy: home.isFetching };
  const problem = !online
    ? {
        title: 'You\u2019re offline',
        body: home.data
          ? 'This may be out of date.'
          : 'Connect to the internet to see your requests.',
      }
    : home.isError
      ? {
          title: 'We couldn\u2019t load your requests',
          body: fobErrorReason(home.error)
            ? fobErrorMessage(home.error)
            : 'Check your connection and try again.',
        }
      : null;
  return (
    <>
      {problem ? (
        <Notice tone="bad" title={problem.title} body={problem.body} action={retry} />
      ) : null}
      {home.data ? <Requests data={home.data} reload={reload} /> : problem ? null : <Loading />}
      <Account email={email} />
    </>
  );
}

export function AccessScreen() {
  const auth = useAuth();
  const clearance = useTabBarClearance();
  return (
    <ScreenBackground>
      <ScrollView contentContainerStyle={{ paddingBottom: clearance + 16 }}>
        <ScreenHeader title="Access" overline="Key fobs and visits" />
        {auth.status === 'loading' ? (
          <Loading />
        ) : auth.status === 'signedOut' ? (
          <SignedOut />
        ) : (
          // Keyed by account, so nothing on screen carries over to another one.
          <SignedIn key={auth.user.uid} email={auth.user.email} />
        )}
      </ScrollView>
    </ScreenBackground>
  );
}
