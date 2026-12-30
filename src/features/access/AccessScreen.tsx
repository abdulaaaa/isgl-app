import { router, type Href } from 'expo-router';
import { ScrollView, View } from 'react-native';

import type { HomeReply } from '../../../shared/fobReplies';
import { useAuth } from '../../auth';
import { fobErrorMessage, fobErrorReason, useMemberHome } from '../../data/fobs';
import { Button, Notice } from '../../ui/form';
import { Glass } from '../../ui/Glass';
import { ScreenBackground } from '../../ui/ScreenBackground';
import { ScreenHeader } from '../../ui/ScreenHeader';
import { Bone, Skeleton } from '../../ui/Skeleton';
import { useTabBarClearance } from '../../ui/tabs';
import { listsDetail } from '../lists/words';
import { AskedInfo, InfoRows } from '../info/InfoRows';
import type { InfoPage } from '../info/words';
import { useIqamahIssues } from '../times-admin/useIqamahIssues';
import { Account } from './Account';
import { Earlier, RequestCard } from './cards';
import { actionsFor, splitRequests } from './items';
import { MyServices } from './MyServices';
import { useOnline } from './parts';
import { NavRow, RowGroup, ServiceRows } from './rows';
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

/** Says so here when an Iqamah needs changing, so that a lead doesn't have to go looking. */
function TimesRow() {
  const { issues } = useIqamahIssues();
  const n = issues?.length ?? 0;
  return (
    <NavRow
      icon={n > 0 ? 'warning' : 'today'}
      label="Iqamah times"
      detail={
        n > 0
          ? `${n} ${n === 1 ? 'time needs' : 'times need'} changing`
          : 'Check them against the Athan and sunrise'
      }
      href="/access/manage-times"
    />
  );
}

/** The ways in for managers: only those they have. */
function ManageRows({ areas, isLead }: { areas: HomeReply['managerAreas']; isLead: boolean }) {
  // Parking has a list, but nobody sends requests about it.
  const services = areas.some((a) => a !== 'fobs' && a !== 'parking');
  if (areas.length === 0) return null;
  return (
    <RowGroup title="For managers">
      {isLead ? <TimesRow /> : null}
      {areas.includes('fobs') ? (
        <NavRow
          icon="key"
          label="Manage key fobs"
          detail="Requests, fobs, visitors and managers"
          href="/access/manage"
        />
      ) : null}
      {services ? (
        <NavRow
          icon="services"
          label="Manage requests"
          detail="What people have sent you"
          href="/access/manage-services"
        />
      ) : null}
      <NavRow icon="document" label="Lists" detail={listsDetail(areas)} href="/access/lists" />
      {isLead ? (
        <NavRow
          icon="edit"
          label="Update information"
          detail="Announcements, links, school and more"
          href="/access/manage-info"
        />
      ) : null}
    </RowGroup>
  );
}

function Requests({ data, reload }: { data: HomeReply; reload: () => void }) {
  const { fobs, visits, earlier } = splitRequests(data.requests);
  const next = actionsFor(data.requests);
  return (
    <>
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

function SignedIn({ email, asked }: { email: string | null; asked?: InfoPage }) {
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
      {home.data ? <ManageRows areas={home.data.managerAreas} isLead={home.data.isLead} /> : null}
      {home.data ? <Requests data={home.data} reload={reload} /> : problem ? null : <Loading />}
      <ServiceRows />
      <InfoRows except={asked} />
      <MyServices quiet={problem !== null} />
      <Account email={email} />
    </>
  );
}

/** `asked` is the information a link to this page wants open. */
export function AccessScreen({ asked }: { asked?: InfoPage }) {
  const auth = useAuth();
  const clearance = useTabBarClearance();
  return (
    <ScreenBackground>
      <ScrollView contentContainerStyle={{ paddingBottom: clearance + 16 }}>
        <ScreenHeader title="Services" overline="Your masjid" />
        {asked ? <AskedInfo page={asked} /> : null}
        {auth.status === 'loading' ? (
          <Loading />
        ) : auth.status === 'signedOut' ? (
          <>
            <ServiceRows />
            <InfoRows except={asked} />
            <SignedOut />
          </>
        ) : (
          // Keyed by account, so nothing on screen carries over to another one.
          <SignedIn key={auth.user.uid} email={auth.user.email} asked={asked} />
        )}
      </ScrollView>
    </ScreenBackground>
  );
}
