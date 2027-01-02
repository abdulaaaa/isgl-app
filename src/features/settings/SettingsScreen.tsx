import Constants from 'expo-constants';
import { formatInTimeZone } from 'date-fns-tz';
import { useState } from 'react';
import { Linking, ScrollView, Text, View } from 'react-native';

import { MASJID } from '../../config/masjid';
import { useMonthSchedule } from '../../data/useMonthSchedule';
import { formatHijri, hijriFor } from '../../domain/hijri';
import { localDateOf, monthOf } from '../../domain/time';
import { useNow } from '../../hooks/useNow';
import { ensurePermission } from '../../notifications/permissions';
import { buildPlanInputs, replan } from '../../notifications/replan';
import { remindersSupported } from '../../notifications/support';
import {
  LEAD_MINUTES,
  PRAYERS,
  useSettings,
  type PrayerKey,
  type PrayerNotification,
  type SettingsData,
} from '../../state/settings';
import { ScreenBackground } from '../../ui/ScreenBackground';
import { LogoLink } from '../../ui/Logo';
import { ScreenHeader } from '../../ui/ScreenHeader';
import { useTabBarClearance } from '../../ui/tabs';
import { useTheme } from '../../ui/theme';
import { FollowLinks } from '../info/InfoRows';
import { CalendarFeedSection } from './CalendarFeedSection';
import { FoldRow, LinkRow, Row, Section, Segmented, SwitchRow, StepperRow } from './controls';
import { useAppearanceTaps } from './useAppearanceTaps';
import { Press } from '../../ui/motion/Press';

const centered = { textAlign: 'center' } as const;
const LEADS = LEAD_MINUTES;
const JUMUAH_LEADS = [0, 5, 10, 15, 30, 60] as const;
const PRAYER_NAMES: Record<PrayerKey, string> = {
  fajr: 'Fajr',
  dhuhr: 'Dhuhr',
  asr: 'Asr',
  maghrib: 'Maghrib',
  isha: 'Isha',
};

const stamp = (at: Date) => formatInTimeZone(at, MASJID.timeZone, 'MMM d, h:mm a');

/** "+1 day", "0 days", "\u22122 days" */
const dayText = (d: number) =>
  `${d > 0 ? '+' : d < 0 ? '\u2212' : ''}${Math.abs(d)} ${Math.abs(d) === 1 ? 'day' : 'days'}`;

const leadText = (m: number) => (m === 0 ? 'At the time' : `${m} min before`);

/** What a prayer reminds of, in a few words: "At the Athan · 10 min before Iqamah". */
function reminderSummary(n: PrayerNotification): string {
  const one = (name: string, lead: number) =>
    lead === 0 ? `At the ${name}` : `${lead} min before ${name}`;
  const parts = [
    n.athan ? one('Athan', n.athanLeadMinutes) : null,
    n.iqamah ? one('Iqamah', n.iqamahLeadMinutes) : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' \u00b7 ') : 'No reminder';
}

function step<T extends number>(values: readonly T[], current: T, dir: 1 | -1): T {
  const i = values.indexOf(current);
  return values[Math.min(values.length - 1, Math.max(0, i + dir))]!;
}

function PrayerRows({ prayer }: { prayer: PrayerKey }) {
  const n = useSettings((s) => s.notifications.prayers[prayer]);
  const update = useSettings((s) => s.updatePrayerNotification);
  const name = PRAYER_NAMES[prayer];
  const parts = (kind: 'athan' | 'iqamah') => {
    const lead = kind === 'athan' ? n.athanLeadMinutes : n.iqamahLeadMinutes;
    const leadKey = kind === 'athan' ? 'athanLeadMinutes' : 'iqamahLeadMinutes';
    const label = kind === 'athan' ? 'Athan' : 'Iqamah';
    return (
      <>
        <SwitchRow
          label={`${name} ${label}`}
          value={n[kind]}
          onValueChange={(v) => update(prayer, { [kind]: v })}
          testID={`switch-${prayer}-${kind}`}
        />
        {n[kind] ? (
          <StepperRow
            indent={32}
            label={`${name} ${label} reminder`}
            testID={`lead-${prayer}-${kind}`}
            valueText={leadText(lead)}
            canDecrement={LEADS.indexOf(lead) > 0}
            canIncrement={LEADS.indexOf(lead) < LEADS.length - 1}
            onDecrement={() => update(prayer, { [leadKey]: step(LEADS, lead, -1) })}
            onIncrement={() => update(prayer, { [leadKey]: step(LEADS, lead, 1) })}
          />
        ) : null}
      </>
    );
  };
  return (
    <FoldRow label={name} detail={reminderSummary(n)} testID={`fold-${prayer}`}>
      {parts('athan')}
      {parts('iqamah')}
    </FoldRow>
  );
}

export function SettingsScreen() {
  const { palette, type, tokens } = useTheme();
  const clearance = useTabBarClearance();
  const s = useSettings();
  const chooseAppearance = useAppearanceTaps();
  const now = useNow(60_000);
  const [denied, setDenied] = useState(false);
  const today = localDateOf(now, MASJID.timeZone);
  const month = useMonthSchedule(monthOf(today), { prefetchNext: false });
  const doc = month.status === 'ready' ? month.month : null;
  const lastSync = month.status === 'ready' ? month.lastSyncedAt : null;
  const checkedAt = month.status === 'ready' ? month.checkedAt : null;
  const masjidHijri = doc?.days.find((d) => d.date === today)?.hijri ?? null;
  const hijriToday = formatHijri(hijriFor(today, masjidHijri, s.hijriOffsetDays));
  const version = Constants.expoConfig?.version;

  const replanNow = () => {
    const st = useSettings.getState();
    const { days, extras } = buildPlanInputs(doc ? [doc] : [], st, new Date());
    return replan({ now: new Date(), settings: st.notifications, days, extras }).catch(() => {});
  };

  const onToggleReminders = async (on: boolean) => {
    if (!on) {
      setDenied(false);
      s.setNotificationsEnabled(false);
      await replanNow();
      return;
    }
    const result = await ensurePermission();
    if (result !== 'granted') {
      setDenied(true);
      s.setNotificationsEnabled(false);
      return;
    }
    setDenied(false);
    s.setNotificationsEnabled(true);
    await replanNow();
  };

  const n = s.notifications;
  const jl = n.jumuah.leadMinutes;
  const supported = remindersSupported();

  const reminders = (
    <Section title="Reminders" name="reminders">
      {!supported ? (
        <Text
          style={[
            type.callout,
            { color: palette.inkMuted, paddingHorizontal: 16, paddingVertical: 10 },
          ]}
        >
          Prayer reminders are available in the ISGL app for iPhone and Android.
        </Text>
      ) : (
        <>
          <SwitchRow
            label="Prayer reminders"
            value={n.enabled}
            onValueChange={(v) => void onToggleReminders(v)}
            testID="switch-reminders"
          />
          {denied ? (
            <View style={{ padding: 16, gap: 8 }}>
              <Text style={[type.callout, { color: palette.danger }]}>
                Notifications are turned off for ISGL in your device settings. Allow them there to
                get prayer reminders.
              </Text>
              <Press
                accessibilityRole="button"
                accessibilityLabel="Open Settings"
                onPress={() => void Linking.openSettings()}
                style={{ minHeight: 44, justifyContent: 'center' }}
              >
                <Text style={[type.callout, { color: palette.accent }]}>Open Settings</Text>
              </Press>
            </View>
          ) : null}
          {n.enabled ? (
            <>
              {PRAYERS.map((p) => (
                <PrayerRows key={p} prayer={p} />
              ))}

              <FoldRow
                label={'Jumu\u2019ah'}
                detail={n.jumuah.enabled ? leadText(jl) : 'No reminder'}
                testID="fold-jumuah"
              >
                <SwitchRow
                  label={'Jumu\u2019ah reminder'}
                  value={n.jumuah.enabled}
                  onValueChange={(v) => s.updateJumuah({ enabled: v })}
                  testID="switch-jumuah"
                />
                {n.jumuah.enabled ? (
                  <>
                    <StepperRow
                      indent={32}
                      label={'Jumu\u2019ah reminder lead time'}
                      testID="lead-jumuah"
                      valueText={leadText(jl)}
                      canDecrement={JUMUAH_LEADS.indexOf(jl) > 0}
                      canIncrement={JUMUAH_LEADS.indexOf(jl) < JUMUAH_LEADS.length - 1}
                      onDecrement={() =>
                        s.updateJumuah({ leadMinutes: step(JUMUAH_LEADS, jl, -1) })
                      }
                      onIncrement={() => s.updateJumuah({ leadMinutes: step(JUMUAH_LEADS, jl, 1) })}
                    />
                    <SwitchRow
                      indent={32}
                      label="Each congregation"
                      detail={'Remind for every Jumu\u2019ah, not just the first'}
                      value={n.jumuah.perCongregation}
                      onValueChange={(v) => s.updateJumuah({ perCongregation: v })}
                      testID="switch-jumuah-each"
                    />
                  </>
                ) : null}
              </FoldRow>
              <FoldRow
                label="More reminder choices"
                detail="Time changes, sunrise, Duha, night, sound"
                testID="fold-more"
              >
                <SwitchRow
                  label="When times change"
                  detail={
                    'The evening before an Iqamah or Jumu\u2019ah time moves, and whenever ' +
                    'ISGL updates an upcoming time'
                  }
                  value={n.timeChanges}
                  onValueChange={s.setTimeChanges}
                  testID="switch-time-changes"
                />

                <SwitchRow
                  label="Sunrise"
                  value={n.extras.sunrise}
                  onValueChange={(v) => s.updateExtras({ sunrise: v })}
                  testID="switch-sunrise"
                />
                <SwitchRow
                  label="Duha"
                  detail="Calculated"
                  value={n.extras.duha}
                  onValueChange={(v) => s.updateExtras({ duha: v })}
                  testID="switch-duha"
                />
                <SwitchRow
                  label="Last third of the night"
                  detail="Calculated"
                  value={n.extras.lastThird}
                  onValueChange={(v) => s.updateExtras({ lastThird: v })}
                  testID="switch-lastThird"
                />

                <View style={{ paddingTop: 12 }}>
                  <Text style={[type.callout, { color: palette.ink, paddingHorizontal: 16 }]}>
                    Sound
                  </Text>
                  <Segmented<SettingsData['notifications']['sound']>
                    label="Sound"
                    testIDPrefix="sound"
                    value={n.sound}
                    onChange={s.setSound}
                    options={[
                      { key: 'default', label: 'Default' },
                      { key: 'silent', label: 'Silent' },
                    ]}
                  />
                </View>
              </FoldRow>
            </>
          ) : null}
        </>
      )}
    </Section>
  );

  const prayerTimes = (
    <Section name="times">
      <FoldRow
        label="Adjust dates and times"
        detail="Hijri date, Islamic midnight, Duha"
        testID="fold-adjust"
      >
        <StepperRow
          label="Hijri date"
          detail={`Today: ${hijriToday}`}
          testID="stepper-hijri"
          valueText={dayText(s.hijriOffsetDays)}
          canDecrement={s.hijriOffsetDays > -2}
          canIncrement={s.hijriOffsetDays < 2}
          onDecrement={() => s.setHijriOffset(s.hijriOffsetDays - 1)}
          onIncrement={() => s.setHijriOffset(s.hijriOffsetDays + 1)}
        />
        <Text style={[type.callout, { color: palette.ink, padding: 16, paddingBottom: 0 }]}>
          Islamic midnight
        </Text>
        <Segmented<SettingsData['nightConvention']>
          label="Islamic midnight convention"
          testIDPrefix="night"
          value={s.nightConvention}
          onChange={s.setNightConvention}
          options={[
            { key: 'maghrib-fajr', label: 'Maghrib \u2192 Fajr' },
            { key: 'sunset-sunrise', label: 'Sunset \u2192 Sunrise' },
          ]}
        />
        <Text
          style={[
            type.caption,
            {
              color: palette.inkMuted,
              paddingHorizontal: 16,
              paddingBottom: 12,
              borderBottomWidth: tokens.hairline,
              borderBottomColor: palette.glassBorder,
            },
          ]}
        >
          {s.nightConvention === 'maghrib-fajr'
            ? 'The night runs from Maghrib to Fajr. The last third of the night is counted from that.'
            : 'The night runs from sunset to sunrise. The last third of the night is counted from that.'}
        </Text>
        <StepperRow
          label="Duha"
          detail="after sunrise"
          testID="stepper-duha"
          valueText={`${s.duhaOffsetMinutes} min`}
          canDecrement={s.duhaOffsetMinutes > 10}
          canIncrement={s.duhaOffsetMinutes < 30}
          onDecrement={() => s.setDuhaOffset(s.duhaOffsetMinutes - 5)}
          onIncrement={() => s.setDuhaOffset(s.duhaOffsetMinutes + 5)}
        />
      </FoldRow>
    </Section>
  );

  const appearance = (
    <Section title="Text and colours" name="appearance">
      <Text style={[type.body, { color: palette.ink, paddingHorizontal: 16, paddingTop: 14 }]}>
        Text size
      </Text>
      <Segmented<SettingsData['textSize']>
        label="Text size"
        testIDPrefix="text-size"
        value={s.textSize}
        onChange={s.setTextSize}
        options={[
          { key: 'normal', label: 'Normal' },
          { key: 'large', label: 'Larger' },
        ]}
      />
      <Text style={[type.body, { color: palette.ink, paddingHorizontal: 16, paddingTop: 6 }]}>
        Colours
      </Text>
      <Segmented<SettingsData['appearance']>
        label="Appearance"
        testIDPrefix="appearance"
        value={s.appearance}
        onChange={chooseAppearance}
        options={[
          { key: 'auto', label: 'Auto' },
          { key: 'light', label: 'Light' },
          { key: 'dark', label: 'Dark' },
        ]}
      />
      <Text
        style={[
          type.caption,
          { color: palette.inkMuted, paddingHorizontal: 16, paddingBottom: 12 },
        ]}
      >
        {s.purdue
          ? 'Purdue colours are on. Tap Auto, Light or Dark to leave them.'
          : 'Auto follows the sky at the masjid.'}
      </Text>
    </Section>
  );

  const contact = (
    <Section title="Contact ISGL" name="contact">
      <LinkRow
        icon="home"
        label="Directions"
        detail="Open in maps"
        url={MASJID.gettingHere.mapUrl}
        accessibilityLabel="Directions to ISGL"
      />
      <LinkRow
        icon="mail"
        label="Email"
        detail={MASJID.contact.email}
        url={`mailto:${MASJID.contact.email}`}
        accessibilityLabel="Email ISGL"
      />
      <LinkRow
        icon="phone"
        label="Phone"
        detail={MASJID.contact.phoneDisplay}
        url={`tel:${MASJID.contact.phoneE164}`}
        accessibilityLabel="Call ISGL"
      />
      <FollowLinks />
    </Section>
  );

  const about = (
    <Section name="about">
      <FoldRow icon="info" label="About this app" testID="fold-about">
        <View
          style={{
            alignItems: 'center',
            paddingTop: tokens.spacing[5],
            paddingBottom: tokens.spacing[2],
          }}
        >
          <LogoLink variant="full" height={88} testID="about-logo" />
        </View>
        <Row>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={[type.body, centered, { color: palette.ink }]}>{MASJID.name}</Text>
            <Text
              accessibilityRole="link"
              onPress={() => void Linking.openURL(MASJID.gettingHere.mapUrl).catch(() => undefined)}
              style={[
                type.callout,
                centered,
                { color: palette.accent, textDecorationLine: 'underline', paddingVertical: 12 },
              ]}
            >
              {MASJID.address}
            </Text>
          </View>
        </Row>
        <Row>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={[type.callout, centered, { color: palette.ink }]}>
              Times from ISGL via Masjidal
            </Text>
            {lastSync ? (
              <Text style={[type.caption, centered, { color: palette.inkMuted }]}>
                {`Times updated ${stamp(new Date(lastSync))}`}
              </Text>
            ) : null}
            {checkedAt ? (
              <Text style={[type.caption, centered, { color: palette.inkMuted }]}>
                {`Last checked ${stamp(new Date(checkedAt))}`}
              </Text>
            ) : null}
          </View>
        </Row>
        <Row>
          <Text style={[type.caption, centered, { color: palette.inkMuted, flex: 1 }]}>
            Calculated values (Duha, last third of the night, calculated Hijri dates) are labelled.
          </Text>
        </Row>
        <Row>
          <Text style={[type.caption, centered, { color: palette.inkMuted, flex: 1 }]}>
            No tracking. You only need an account for key fobs and visits. Settings stay on this
            device.
          </Text>
        </Row>
        <LinkRow
          icon="code"
          label="Source code"
          detail="Open source (MIT). Students welcome to contribute."
          url={MASJID.sourceCode}
          accessibilityLabel="Source code on GitHub"
        />
        {version ? (
          <Row>
            <Text style={[type.caption, centered, { color: palette.inkMuted, flex: 1 }]}>
              {`Version ${version}`}
            </Text>
          </Row>
        ) : null}
      </FoldRow>
    </Section>
  );

  // Most important first. Reminders do nothing on the web, so there their note waits its turn.
  return (
    <ScreenBackground>
      <ScrollView contentContainerStyle={{ paddingBottom: clearance + 16 }}>
        <ScreenHeader title="Settings" />
        {supported ? reminders : null}
        {appearance}
        {supported ? null : reminders}
        {contact}
        <CalendarFeedSection />
        {prayerTimes}
        {about}
      </ScrollView>
    </ScreenBackground>
  );
}
