// The page around the maintenance, space, volunteer and feedback forms: who is sending, the send
// button, and what is said afterwards.
import { router, type Href } from 'expo-router';
import { useRef, useState, type RefObject } from 'react';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CASE_FORMS, isCase } from '../../../shared/cases';
import {
  caseDateProblems,
  dateProblem,
  ServiceFormSchema,
  type ServiceKind,
} from '../../../shared/services';
import { useAuth } from '../../auth';
import { useMemberHome } from '../../data/fobs';
import { serviceErrorMessage, serviceErrorReason, useSubmitService } from '../../data/services';
import { MASJID } from '../../config/masjid';
import { BackBar } from '../../ui/BackBar';
import { ChoiceField } from '../../ui/ChoiceField';
import { Button, Notice } from '../../ui/form';
import { ScreenBackground } from '../../ui/ScreenBackground';
import { ScreenHeader } from '../../ui/ScreenHeader';
import { Loading } from './AccessScreen';
import { CaseFields, caseMessage, caseOrder } from './CaseFields';
import type { Focusable } from './fields';
import { TextLink, useOnce } from './parts';
import { SERVICES } from './rows';
import { FeedbackForm, MaintenanceForm, SpaceForm, VolunteerForm } from './serviceForms';
import { SignInCard } from './SignedOut';

/** Who is sending. `email` is null for someone signed out, who may type one. */
export type Sender = { name: string; phone: string; email: string | null };

const MESSAGES: Record<string, string> = {
  name: 'Enter your name.',
  email: 'Enter an email address, like name@example.com.',
  phone: 'Enter a phone number with at least 7 digits.',
  details: 'Write a few words here.',
  location: 'Say where it is.',
  urgency: 'Choose how urgent it is.',
  photo: 'We couldn\u2019t use that photo. Try another one.',
  space: 'Choose a space.',
  use: 'Choose what it\u2019s for.',
  date: 'Choose a date.',
  start: 'Choose a start time.',
  end: 'Choose an end time at least 15 minutes after the start.',
  people: 'Enter a number from 1 to 2000.',
  session: 'Choose which Jumu\u2019ah.',
};

export type FormState = {
  send: (values: Record<string, unknown>, missing?: string[]) => void;
  errors: Partial<Record<string, string>>;
  /** Where the cursor goes when that field is wrong. */
  ref: (field: string) => RefObject<Focusable | null>;
};

/** Checks with the server's own rules and sends once. `order` is the order on screen. */
function useServiceForm(kind: ServiceKind, order: readonly string[], onSent: () => void) {
  const submit = useSubmitService();
  const [busy, once] = useOnce();
  const [errors, setErrors] = useState<FormState['errors']>({});
  const [refusal, setRefusal] = useState<string | null>(null);
  const [refs] = useState(() => new Map<string, RefObject<Focusable | null>>());

  const ref = (field: string) => {
    const known = refs.get(field) ?? { current: null };
    refs.set(field, known);
    return known;
  };
  const show = (bad: Map<string, string>) => {
    setErrors(Object.fromEntries(bad));
    const first = order.find((f) => bad.has(f));
    if (first) refs.get(first)?.current?.focus();
  };

  const send: FormState['send'] = (values, missing = []) =>
    void once(async () => {
      setRefusal(null);
      const checked = ServiceFormSchema.safeParse({ kind, ...values });
      const bad = new Map(
        [
          ...missing,
          ...(checked.error?.issues.map((i) =>
            i.path[0] === 'answers' ? i.path.join('.') : String(i.path[0]),
          ) ?? []),
        ].map((f) => [f, (isCase(kind) && caseMessage(kind, f)) || (MESSAGES[f] ?? 'Check this.')]),
      );
      if (checked.data?.kind === 'space' && dateProblem(checked.data, new Date())) {
        bad.set('start', 'Choose a time that hasn\u2019t passed.');
      }
      if (checked.data && 'answers' in checked.data) {
        for (const key of caseDateProblems(checked.data, new Date())) {
          bad.set(`answers.${key}`, 'Choose another day.');
        }
      }
      if (bad.size > 0 || !checked.success) {
        show(bad);
        return;
      }
      setErrors({});
      try {
        await submit.mutateAsync(checked.data);
        onSent();
      } catch (e) {
        const reason = serviceErrorReason(e);
        if (reason === 'bad-photo') show(new Map([['photo', MESSAGES.photo!]]));
        else if (reason === 'photo-limit') show(new Map([['photo', serviceErrorMessage(e)]]));
        else setRefusal(serviceErrorMessage(e));
      }
    });
  return { send, errors, ref, busy, refusal };
}

const FORMS = {
  maintenance: MaintenanceForm,
  space: SpaceForm,
  volunteer: VolunteerForm,
  friday: FeedbackForm,
  general: FeedbackForm,
};
const needsSignIn = (kind: ServiceKind) =>
  kind === 'space' || (isCase(kind) && CASE_FORMS[kind].needsSignIn);
const ORDER = [
  ...['location', 'space', 'use', 'eventName', 'date', 'start', 'end', 'session'],
  ...['urgency', 'details', 'photo', 'people', 'organization', 'name', 'email', 'phone'],
];

function Form({ kind, sender, onSent }: { kind: ServiceKind; sender: Sender; onSent: () => void }) {
  const form = useServiceForm(kind, isCase(kind) ? caseOrder(kind) : ORDER, onSent);
  const values = useRef<() => void>(() => undefined);
  const shared = { sender, form, submitRef: values };
  const Fields = isCase(kind) ? null : FORMS[kind];
  return (
    <>
      {isCase(kind) ? (
        <CaseFields kind={kind} {...shared} />
      ) : Fields ? (
        <Fields kind={kind} {...shared} />
      ) : null}
      <View style={{ paddingHorizontal: 16, paddingTop: 20 }}>
        <Button label="Send" onPress={() => values.current()} busy={form.busy} />
      </View>
      {form.refusal ? (
        <>
          <Notice tone="bad" title={form.refusal} />
          <View style={{ paddingHorizontal: 16 }}>
            <TextLink
              label={`Call the office: ${MASJID.contact.phoneDisplay}`}
              url={`tel:${MASJID.contact.phoneE164}`}
            />
          </View>
        </>
      ) : null}
    </>
  );
}

const THANKS: Record<ServiceKind, string> = {
  maintenance: 'The maintenance team will look into it.',
  space:
    'This is a request, so the space isn\u2019t reserved yet. A manager will answer, and you\u2019ll see it under Services.',
  volunteer: 'Someone will get in touch with you.',
  friday: 'It helps make Jumu\u2019ah better.',
  general: 'We read everything we get.',
  nikah: 'This is a request, so nothing is booked yet. ISGL will contact you.',
  janazah: 'ISGL will contact you as soon as it can. If it is urgent, please call the office too.',
  housing: 'This doesn\u2019t promise a room. ISGL will contact you.',
  reimbursement:
    'The accounting team will look at it, and you\u2019ll see the answer under Services.',
  media: 'The media team will look at it, and you\u2019ll see the answer under Services.',
  emailList: 'The list is changed by hand, so it can take a few days.',
};

function done() {
  if (router.canGoBack()) router.back();
  else router.replace('/access' as Href);
}

const ABOUT = [
  { key: 'general', label: 'Anything' },
  { key: 'friday', label: 'Jumu\u2019ah' },
] as const;

function Body({ kind: asked }: { kind: ServiceKind }) {
  const [kind, setKind] = useState(asked);
  const auth = useAuth();
  const home = useMemberHome();
  const [sent, setSent] = useState(false);
  if (sent) {
    return (
      <Notice
        title={kind === 'janazah' ? 'Sent' : 'Sent. Jazak Allahu khayran'}
        body={THANKS[kind]}
        action={{ label: 'Done', onPress: done }}
      />
    );
  }
  if (auth.status === 'loading') return <Loading />;
  // One form for both kinds of feedback. What was typed stays when this changes.
  const about =
    kind === 'friday' || kind === 'general' ? (
      <View style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
        <ChoiceField label="What is it about?" options={ABOUT} value={kind} onChange={setKind} />
      </View>
    ) : null;
  if (auth.status === 'signedOut') {
    return needsSignIn(kind) ? (
      <SignInCard
        text={
          kind === 'space'
            ? 'Sign in to ask for a space, so that we can answer you and you can change your plans.'
            : 'Sign in to send this, so that we know who is asking and can answer you.'
        }
      />
    ) : (
      <>
        {about}
        <Form
          kind={kind}
          sender={{ name: '', phone: '', email: null }}
          onSent={() => setSent(true)}
        />
      </>
    );
  }
  // Their details only save typing, so failing to load them stops nothing.
  if (home.isPending) return <Loading />;
  const { name, phone } = home.data?.profile ?? { name: auth.user.name ?? '', phone: '' };
  return (
    <>
      {about}
      <Form
        key={auth.user.uid}
        kind={kind}
        sender={{ name, phone, email: auth.user.email ?? '' }}
        onSent={() => setSent(true)}
      />
    </>
  );
}

export function ServiceScreen({ kind }: { kind: ServiceKind }) {
  const insets = useSafeAreaInsets();
  return (
    <ScreenBackground sky>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
        >
          <BackBar />
          <ScreenHeader
            title={SERVICES[kind === 'friday' ? 'general' : kind].label}
            inset={false}
          />
          <Body kind={kind} />
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenBackground>
  );
}
