import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { MASJID } from '../../config/masjid';
import { preloadAuth, signInAvailability, signInWithGoogle, type AuthErrorCode } from '../../auth';
import { Button, Notice } from '../../ui/form';
import { Glass } from '../../ui/Glass';
import { useTheme } from '../../ui/theme';
import { TextLink, useOnce } from './parts';

const WEB_PAGE = 'https://isgl-prayer.web.app/access';
const VISITOR_PAGE = 'https://isgl-community-portal.web.app/traveller.html';

const ERRORS: Record<AuthErrorCode, string> = {
  'popup-blocked':
    'Your browser blocked the sign-in window. Allow pop-ups for this site and try again.',
  network: 'Check your connection and try again.',
  unavailable: 'Sign-in isn\u2019t available right now.',
  unknown: 'Sign-in didn\u2019t work. Try again.',
};

/** Google sign-in, or where to find it when this version of the app has none. */
export function SignInCard({ text }: { text: string }) {
  const { palette, type } = useTheme();
  const availability = signInAvailability();
  const [busy, once] = useOnce();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void preloadAuth();
  }, []);

  // signInWithGoogle is called straight from the tap: browsers block later popups.
  const signIn = () =>
    void once(async () => {
      setError(null);
      try {
        await signInWithGoogle();
      } catch (e) {
        const code = (e as { code?: string }).code as AuthErrorCode;
        setError(ERRORS[code] ?? ERRORS.unknown);
      }
    });

  return (
    <>
      <Glass strong style={{ marginHorizontal: 16, padding: 20, gap: 12 }}>
        <Text style={[type.body, { color: palette.ink }]}>{text}</Text>
        {availability === 'ready' ? (
          <Button label="Continue with Google" onPress={signIn} busy={busy} />
        ) : (
          <View>
            <Text style={[type.callout, { color: palette.inkMuted }]}>
              {availability === 'use-web'
                ? 'For now, sign in on the web to use this page.'
                : 'Sign-in isn\u2019t available in this version of the app.'}
            </Text>
            <TextLink label="Open isgl-prayer.web.app/access" url={WEB_PAGE} />
          </View>
        )}
      </Glass>
      {error ? <Notice tone="bad" title={error} /> : null}
    </>
  );
}

export function SignedOut() {
  const { palette, type } = useTheme();
  return (
    <>
      <SignInCard
        text={'Sign in to request a key fob or a space, or to get in while you\u2019re visiting.'}
      />
      <View style={{ paddingHorizontal: 32, paddingTop: 16 }}>
        <TextLink
          label={'No Google account? Visitors can use the email code page'}
          url={VISITOR_PAGE}
        />
        <Text style={[type.callout, { color: palette.inkMuted, paddingTop: 12 }]}>
          Members can ask the office
        </Text>
        <TextLink
          label={`Call ${MASJID.contact.phoneDisplay}`}
          url={`tel:${MASJID.contact.phoneE164}`}
        />
        <TextLink label={`Email ${MASJID.contact.email}`} url={`mailto:${MASJID.contact.email}`} />
      </View>
    </>
  );
}
