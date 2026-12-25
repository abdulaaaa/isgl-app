// Giving a fob to someone who is standing there, without a request from them first.
import { router } from 'expo-router';
import { useState } from 'react';

import { GENDERS, type Gender } from '../../../shared/fobs';
import { useAuth } from '../../auth';
import { fobErrorMessage, fobErrorReason, useAdminOverview } from '../../data/fobs';
import { ChoiceField } from '../../ui/ChoiceField';
import { Button, Notice, TextField } from '../../ui/form';
import { check, type FieldErrors } from './check';
import { Panel } from './DetailActions';
import { NO_END, resolveEndDate, type EndDateInput } from './endDate';
import { EndDateField, gate, Loading, Page } from './parts';
import { useSend } from './useSend';

const BLANK = { name: '', fobNumber: '', email: '', phone: '', note: '' };

export default function HandOverScreen() {
  const auth = useAuth();
  // Asked only to hear whether the server counts this person as a manager.
  const overview = useAdminOverview();
  const [form, setForm] = useState(BLANK);
  const [gender, setGender] = useState<Gender | null>(null);
  const [end, setEnd] = useState<EndDateInput>(NO_END);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [done, setDone] = useState(false);
  const { send, busy, failure } = useSend((reply) => {
    setDone(true);
    router.replace(`/access/manage/${reply.row.request.id}`);
  });

  const instead = gate(auth, overview.error ?? failure?.error);
  if (instead) return instead;

  if (!overview.data) {
    return (
      <Page title="Hand over a fob">
        {overview.isError ? (
          <Notice
            tone="bad"
            title={fobErrorMessage(overview.error)}
            action={{ label: 'Try again', onPress: () => void overview.refetch() }}
          />
        ) : (
          <Loading label="Loading" />
        )}
      </Page>
    );
  }

  const submit = () => {
    const date = resolveEndDate(end, new Date());
    const optional = (text: string) => text.trim() || undefined;
    const raw = {
      action: 'createForPerson',
      name: form.name,
      fobNumber: form.fobNumber,
      email: optional(form.email),
      phone: optional(form.phone),
      gender: gender ?? undefined,
      note: optional(form.note),
      expiresAt: 'date' in date ? (date.date ?? undefined) : undefined,
    };
    if (!('error' in date)) return setErrors(send(raw));
    // With a bad end date nothing may be sent, so the other fields are only checked.
    const checked = check(raw);
    setErrors({ ...('errors' in checked && checked.errors), expiresAt: date.error });
  };

  const numberRefused =
    failure && ['fob-held', 'bad-number'].includes(fobErrorReason(failure.error) ?? '');
  const field = (key: keyof typeof BLANK) => ({
    value: form[key],
    onChangeText: (text: string) => setForm((f) => ({ ...f, [key]: text })),
  });

  return (
    <Page title="Hand over a fob">
      {failure && !numberRefused ? (
        <Notice tone="bad" title={fobErrorMessage(failure.error)} />
      ) : null}
      <Panel>
        <TextField label="Name" error={errors.name} maxLength={100} {...field('name')} />
        <TextField
          label="Fob number"
          error={errors.fobNumber ?? (numberRefused ? fobErrorMessage(failure.error) : null)}
          keyboardType="number-pad"
          maxLength={40}
          {...field('fobNumber')}
        />
        <TextField
          label="Email (optional)"
          hint={'If they sign in with this email they\u2019ll see the fob in the app.'}
          error={errors.email}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={254}
          {...field('email')}
        />
        <TextField
          label="Phone (optional)"
          error={errors.phone}
          keyboardType="phone-pad"
          maxLength={20}
          {...field('phone')}
        />
        <ChoiceField
          label="Gender (optional)"
          options={GENDERS}
          value={gender}
          onChange={setGender}
          onClear={() => setGender(null)}
        />
        <EndDateField value={end} onChange={setEnd} error={errors.expiresAt} />
        <TextField
          label="Note (optional)"
          hint="Only managers see notes."
          error={errors.note}
          maxLength={1000}
          multiline
          {...field('note')}
        />
        <Button label="Hand over" onPress={submit} busy={busy} disabled={done} />
      </Panel>
    </Page>
  );
}
