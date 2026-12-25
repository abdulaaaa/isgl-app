import { useRef, useState } from 'react';
import { Text, View } from 'react-native';

import type { HomeReply } from '../../../shared/fobReplies';
import { GENDERS, type RequestReason } from '../../../shared/fobs';
import { ChoiceField } from '../../ui/ChoiceField';
import { Button, Notice } from '../../ui/form';
import { useTheme } from '../../ui/theme';
import { Field, type Focusable } from './fields';
import { FormPage, useSubmit } from './FormPage';

const NOTE_MAX = 500;
const COUNT_FROM = 400;

const MESSAGES = {
  name: 'Enter your name.',
  phone: 'Enter a phone number with at least 7 digits.',
  gender: 'Choose male or female.',
  note: 'Keep the note to 500 characters.',
};

function Form({ profile, reason }: { profile: HomeReply['profile']; reason: RequestReason }) {
  const { palette, type } = useTheme();
  const [name, setName] = useState(profile.name);
  const [phone, setPhone] = useState(profile.phone);
  const [gender, setGender] = useState(profile.gender ?? null);
  const [note, setNote] = useState('');
  const nameRef = useRef<Focusable>(null);
  const phoneRef = useRef<Focusable>(null);
  const genderRef = useRef<Focusable>(null);
  const noteRef = useRef<Focusable>(null);
  const { submit, busy, errors, refusal } = useSubmit(
    MESSAGES,
    ['name', 'phone', 'gender', 'note'],
    {
      name: nameRef,
      phone: phoneRef,
      gender: genderRef,
      note: noteRef,
    },
  );
  const send = () => submit({ action: 'requestFob', name, phone, gender, reason, note });

  return (
    <>
      <View style={{ paddingHorizontal: 16, gap: 16 }}>
        {reason === 'lost' ? (
          <Text style={[type.body, { color: palette.ink }]}>
            If you have an active fob, sending this reports it as lost.
          </Text>
        ) : null}
        <Field
          inputRef={nameRef}
          label="Name"
          value={name}
          onChangeText={setName}
          error={errors.name}
          autoComplete="name"
          maxLength={100}
          onEnter={send}
        />
        <Field
          inputRef={phoneRef}
          label="Phone"
          value={phone}
          onChangeText={setPhone}
          error={errors.phone}
          autoComplete="tel"
          keyboardType="phone-pad"
          maxLength={20}
          onEnter={send}
        />
        <ChoiceField
          inputRef={genderRef}
          label="Gender"
          options={GENDERS}
          value={gender}
          onChange={setGender}
          error={gender ? null : errors.gender}
        />
        <Field
          inputRef={noteRef}
          label="Note (optional)"
          value={note}
          onChangeText={setNote}
          error={errors.note}
          hint={note.length > COUNT_FROM ? `${note.length} of ${NOTE_MAX} characters` : undefined}
          maxLength={NOTE_MAX}
          multiline
        />
        <Button label="Send request" onPress={send} busy={busy} />
      </View>
      {refusal ? <Notice tone="bad" title={refusal} /> : null}
    </>
  );
}

export function RequestScreen({ reason }: { reason: RequestReason }) {
  return (
    <FormPage title={reason === 'lost' ? 'Replace your key fob' : 'Request a key fob'}>
      {(profile) => <Form profile={profile} reason={reason} />}
    </FormPage>
  );
}
