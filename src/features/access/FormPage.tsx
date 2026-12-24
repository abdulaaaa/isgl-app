// The frame of the two request forms: it needs a signed-in person whose details have loaded.
import { Redirect, router, type Href } from 'expo-router';
import { useState, type ReactNode, type RefObject } from 'react';
import { KeyboardAvoidingView, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { HomeReply } from '../../../shared/fobReplies';
import { memberActionSchema, type MemberAction } from '../../../shared/fobs';
import { useAuth } from '../../auth';
import { fobErrorMessage, useMemberAction, useMemberHome } from '../../data/fobs';
import { BackBar } from '../../ui/BackBar';
import { ScreenBackground } from '../../ui/ScreenBackground';
import { ScreenHeader } from '../../ui/ScreenHeader';
import { Loading } from './AccessScreen';
import type { Focusable } from './fields';
import { useOnce } from './parts';

export function FormPage({
  title,
  children,
}: {
  title: string;
  children: (profile: HomeReply['profile']) => ReactNode;
}) {
  const auth = useAuth();
  const home = useMemberHome();
  const insets = useSafeAreaInsets();
  if (auth.status === 'signedOut' || (home.isError && !home.data)) {
    return <Redirect href={'/access' as Href} />;
  }
  return (
    <ScreenBackground sky>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
        >
          <BackBar />
          <ScreenHeader title={title} inset={false} />
          {home.data ? children(home.data.profile) : <Loading />}
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenBackground>
  );
}

type Errors = Partial<Record<string, string>>;

/**
 * Checks a form with the server's own rules, sends it once and returns to Access. `order` is the
 * order of the fields on screen, so that the first bad one is focused.
 */
export function useSubmit(
  messages: Record<string, string>,
  order: readonly string[],
  fields: Partial<Record<string, RefObject<Focusable | null>>>,
) {
  const action = useMemberAction();
  const [busy, once] = useOnce();
  const [errors, setErrors] = useState<Errors>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const submit = (values: unknown) =>
    void once(async () => {
      if (sent) return;
      setRefusal(null);
      const checked = memberActionSchema.safeParse(values);
      if (!checked.success) {
        const bad = new Set(checked.error.issues.map((i) => String(i.path[0])));
        setErrors(Object.fromEntries([...bad].map((name) => [name, messages[name]])));
        const first = order.find((name) => bad.has(name));
        if (first) fields[first]?.current?.focus();
        return;
      }
      setErrors({});
      try {
        await action.mutateAsync(
          checked.data as Extract<MemberAction, { action: 'requestFob' | 'requestVisit' }>,
        );
      } catch (e) {
        setRefusal(fobErrorMessage(e));
        return;
      }
      setSent(true);
      if (router.canGoBack()) router.back();
      else router.replace('/access' as Href);
    });

  return { submit, busy: busy || sent, errors, refusal };
}
