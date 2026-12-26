// Signing in with a code sent by email: first the address, then the code.
import { Redirect, router, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, KeyboardAvoidingView, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '../../auth';
import { cleanEmail, codeErrorMessage, sendCode, signInWithCode } from '../../data/visitorCode';
import { BackBar } from '../../ui/BackBar';
import { Button, Notice } from '../../ui/form';
import { ScreenBackground } from '../../ui/ScreenBackground';
import { ScreenHeader } from '../../ui/ScreenHeader';
import { useTheme } from '../../ui/theme';
import { Field, type Focusable } from './fields';
import { useOnce } from './parts';

/** The server sends one code a minute to an address. */
const WAIT = 60;

/** Seconds until another code may be sent. */
function useCountdown() {
  const [until, setUntil] = useState(0);
  const [now, setNow] = useState(0);
  const left = Math.max(0, Math.ceil((until - now) / 1000));
  useEffect(() => {
    if (left === 0) return;
    const timer = setTimeout(() => setNow(Date.now()), 1000);
    return () => clearTimeout(timer);
  }, [left, now]);
  const start = () => {
    setNow(Date.now());
    setUntil(Date.now() + WAIT * 1000);
  };
  return { left, start };
}

type Sent = { id: string; email: string };

function EmailStep({ first, onSent }: { first: string; onSent: (sent: Sent) => void }) {
  const { palette, type } = useTheme();
  const [email, setEmail] = useState(first);
  const [error, setError] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [busy, once] = useOnce();
  const ref = useRef<Focusable>(null);
  const send = () =>
    void once(async () => {
      setRefusal(null);
      const address = cleanEmail(email);
      setError(address ? null : 'Enter an email address, like name@example.com.');
      if (!address) {
        ref.current?.focus();
        return;
      }
      try {
        onSent({ id: await sendCode(address), email: address });
      } catch (e) {
        setRefusal(codeErrorMessage(e));
      }
    });
  return (
    <>
      <View style={{ paddingHorizontal: 16, gap: 16 }}>
        <View style={{ gap: 8 }}>
          <Text style={[type.body, { color: palette.ink }]}>
            {
              'For visitors without a Google account. We\u2019ll email you a 6-digit code to sign in with.'
            }
          </Text>
          <Text style={[type.callout, { color: palette.inkMuted }]}>
            To ask for a key fob, sign in with Google instead.
          </Text>
        </View>
        <Field
          inputRef={ref}
          label="Email"
          value={email}
          onChangeText={setEmail}
          error={error}
          autoComplete="email"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={180}
          onEnter={send}
        />
        <Button label="Email me a code" onPress={send} busy={busy} />
      </View>
      {refusal ? <Notice tone="bad" title={refusal} /> : null}
    </>
  );
}

function CodeStep({
  sent,
  onSent,
  onChangeEmail,
}: {
  sent: Sent;
  onSent: (sent: Sent) => void;
  onChangeEmail: () => void;
}) {
  const { palette, type } = useTheme();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [checking, onceChecking] = useOnce();
  const [sending, onceSending] = useOnce();
  const { left, start } = useCountdown();
  const ref = useRef<Focusable>(null);

  // Starts on arrival: a code has just been sent.
  useEffect(() => {
    start();
    ref.current?.focus();
    AccessibilityInfo.announceForAccessibility(`We emailed a code to ${sent.email}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sent.id]);

  const check = () =>
    void onceChecking(async () => {
      setRefusal(null);
      setError(code.length === 6 ? null : 'Enter the 6 digits from the email.');
      if (code.length !== 6) {
        ref.current?.focus();
        return;
      }
      try {
        // The screen leaves by itself once they are signed in.
        await signInWithCode(sent.id, sent.email, code);
      } catch (e) {
        setRefusal(codeErrorMessage(e));
      }
    });
  const again = () =>
    void onceSending(async () => {
      setRefusal(null);
      try {
        onSent({ ...sent, id: await sendCode(sent.email) });
        setCode('');
      } catch (e) {
        setRefusal(codeErrorMessage(e));
      }
    });
  return (
    <>
      <View style={{ paddingHorizontal: 16, gap: 16 }}>
        <Text style={[type.body, { color: palette.ink }]}>
          {`We emailed a code to ${sent.email}. It works for 10 minutes. If you don\u2019t see it, look in your spam folder.`}
        </Text>
        <Field
          inputRef={ref}
          label="6-digit code"
          value={code}
          // Codes are often pasted with a space.
          onChangeText={(text) => setCode(text.replace(/\D/g, '').slice(0, 6))}
          error={error}
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          keyboardType="number-pad"
          onEnter={check}
        />
        <Button label="Sign in" onPress={check} busy={checking} />
        <Button
          kind="secondary"
          label={left > 0 ? `Send a new code in ${left}s` : 'Send a new code'}
          onPress={again}
          busy={sending}
          disabled={left > 0}
        />
        <Button kind="quiet" label="Use a different email" onPress={onChangeEmail} />
      </View>
      {refusal ? <Notice tone="bad" title={refusal} /> : null}
    </>
  );
}

/** Back to what they were doing, for example asking for a space. */
function Leave() {
  const back = router.canGoBack();
  useEffect(() => {
    if (back) router.back();
  }, [back]);
  return back ? null : <Redirect href={'/access' as Href} />;
}

export function CodeScreen() {
  const auth = useAuth();
  const insets = useSafeAreaInsets();
  const [sent, setSent] = useState<Sent | null>(null);
  const [email, setEmail] = useState('');
  if (auth.status === 'signedIn') return <Leave />;
  return (
    <ScreenBackground sky>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
        >
          <BackBar />
          <ScreenHeader title={sent ? 'Check your email' : 'Sign in by email'} inset={false} />
          {sent ? (
            <CodeStep
              sent={sent}
              onSent={setSent}
              onChangeEmail={() => {
                setEmail(sent.email);
                setSent(null);
              }}
            />
          ) : (
            <EmailStep first={email} onSent={setSent} />
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenBackground>
  );
}
