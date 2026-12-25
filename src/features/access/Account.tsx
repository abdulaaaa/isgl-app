import { useState } from 'react';
import { Text, View } from 'react-native';

import { signOut } from '../../auth';
import { fobErrorMessage, useMemberAction } from '../../data/fobs';
import { Button, Notice } from '../../ui/form';
import { useTheme } from '../../ui/theme';
import { ConfirmButton, useOnce } from './parts';

export function Account({ email }: { email: string | null }) {
  const { palette, type } = useTheme();
  const action = useMemberAction();
  const [leaving, onceLeaving] = useOnce();
  const [deleting, onceDeleting] = useOnce();
  const [error, setError] = useState<string | null>(null);

  const leave = () =>
    void onceLeaving(async () => {
      setError(null);
      try {
        await signOut();
      } catch {
        setError('Sign-out didn\u2019t work. Try again.');
      }
    });

  const remove = () =>
    void onceDeleting(async () => {
      setError(null);
      try {
        await action.mutateAsync({ action: 'deleteAccount', confirm: 'DELETE' });
      } catch (e) {
        setError(fobErrorMessage(e));
        return;
      }
      try {
        await signOut();
      } catch {
        setError('Your account was deleted. Close the app to finish signing out.');
      }
    });

  return (
    <View style={{ marginTop: 24 }}>
      <View style={{ paddingHorizontal: 32, gap: 2 }}>
        <Text accessibilityRole="header" style={[type.overline, { color: palette.inkMuted }]}>
          Account
        </Text>
        {email ? <Text style={[type.callout, { color: palette.ink }]}>{email}</Text> : null}
      </View>
      <View style={{ paddingHorizontal: 16, paddingTop: 12, gap: 8 }}>
        <Button kind="secondary" label="Sign out" onPress={leave} busy={leaving} />
        <ConfirmButton
          label="Delete my account"
          question="Delete your account?"
          detail={
            'This removes your sign-in and your details, and cancels spaces you have booked. If you ' +
            'still hold a fob, its record stays until the fob is returned.'
          }
          busy={deleting}
          onConfirm={remove}
        />
      </View>
      {error ? <Notice tone="bad" title={error} /> : null}
    </View>
  );
}
