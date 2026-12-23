# ISGL Mobile App — v1

## Goal

An Expo (iOS + Android) app for the Islamic Society of Greater Lafayette that shows the masjid's official Athan/Iqamah and Jumu'ah schedule (daily and full month), a live next-prayer countdown, a time-accurate dynamic sky, a Hijri/Gregorian calendar, and local prayer notifications, working offline from cached data. The Masjidal key never leaves the server.

## Non-goals (v1)

Qibla, Salah tracker, announcements, events, donations, widgets, watch apps, Arabic/RTL, multi-masjid, accounts, analytics. The architecture leaves room for them (feature folders, a `masjid` config object), but nothing is built for them.

## Verified facts that shape the design

- Masjidal API (help.masjidal.com/knowledge-base/prayer-times-api): one endpoint, `GET https://api.masjidal.com/timings?start_date=YYYY-MM-DD&end_date=YYYY-MM-DD`, headers `Accept: application/vnd.masjidal.com.v1+json` and `x-api-key: msj_sk_…`. The key identifies the masjid. **The key is secret and must not ship in a mobile app.** Excessive or repeated calls are blocked (no numbers published); the docs recommend caching and calling about once a day.
- **Schema now known (T0, see docs/api-notes.md):** times are wall-clock strings in `data.timezone`; Hijri comes from the masjid; Jumu'ah = `iqamah.jummah1..3` ("N/A" = none), no separate khutbah time.
- ~~The response schema is not documented~~ (no field names for athan, iqamah, sunrise, jumuah or hijri, and nothing on time zone or format). T0 records one real response as a fixture, and the parser is written against that fixture, not guesses.
- Masjid location: 1022 1st St, West Lafayette, IN (geocode in T0; America/Indiana/Indianapolis time zone).

## Approach

**Data flow.** `Masjidal → Firebase scheduled Cloud Function → Firestore → app`. A scheduled function (key in Secret Manager) runs **once a day** at 02:00 masjid time, as the docs recommend. It makes **one request**, covering today through the end of the current month; during the last 7 days of a month the range also covers all of next month. It normalizes the response into our own schema and writes the changed months plus `meta/sync` (lastSyncedAt, per-month hash) in **one atomic batch**, and only when a hash has changed. Months are kept forever, so past months stay viewable. A month not yet published shows "not yet published" (with Hijri dates and occasions still visible) and never made-up times. Every user reads Firestore, so Masjidal sees one call a day no matter how many people install the app. Trade-off: changes the admins publish reach the app within 24 h. If ISGL needs faster updates, we ask Masjidal what cadence they allow. Firestore rules: public read, no client writes. Firebase needs the **Blaze plan** for outbound HTTP to Masjidal.

**App layers** (feature-based, `src/`):

- `domain/`: pure TypeScript types and logic with no React. `DaySchedule`, `PrayerEvent`, and `JumuahCongregation[]` (a separate type, never folded into Dhuhr). Also the countdown engine, extra times (sunrise and solar noon via the `adhan` library for the masjid's coordinates; Islamic midnight and last third from that day's Maghrib Athan to the next day's Fajr Athan, the convention used by adhan's `SunnahTimes`; Duha start = sunrise + a configurable offset), Hijri conversion (Umm al-Qura via a tabular library, with a user ±day adjustment, labelled "calculated"), and sky state (sun altitude from solar position; moon phase and rise/set via `suncalc`).
- `data/`: Firestore reads, zod validation, a TanStack Query hook per month, and query persistence to MMKV (offline: last good data plus lastSyncedAt; we never invent times).
- `state/`: a Zustand store with MMKV persistence for settings (appearance, notifications, Hijri offset, Duha offset).
- `notifications/`: a pure planner (schedule + settings → list of triggers, capped at iOS's 64 pending; we keep about 60, nearest first) plus a thin expo-notifications adapter. It re-plans on launch, on foreground, on schedule hash change, on settings change and on time-zone change.
- `ui/`: the design system (tokens, type scale, palettes for day/night/light/dark) and components.
- `app/`: Expo Router screens. Tabs: **Today**, **Month**, **Calendar**, **Settings**. Stack screens: Day detail (any date) and Jumu'ah detail.

**Time.** Every event is stored as an absolute instant computed in the masjid's IANA zone with `date-fns-tz`. The countdown is `event − Date.now()`, recomputed each second and on AppState resume, never decremented. DST is handled because instants are zone-resolved.

**Design direction** (from `inspo/`): airy sky-to-white gradient header with a soft sun, a prayer arc showing day progress, a large current-period title with an "x until y" pill, a date switcher with Hijri underneath, and a borderless list of times with hairline dividers (past rows muted, current row outlined, plus a text/icon marker so state is never shown by color alone), and a "show more" row for night times. Our own identity: deep navy ink, a warm terracotta accent, a geometric sans for headings with tabular numerals for times, and a faint girih pattern at the horizon. Automatic mode drives the palette from sky state; Light and Dark modes are fixed palettes.

**Stack.** Expo SDK 58 (dev client, because Skia and MMKV are native), TypeScript strict, Expo Router, Reanimated 4, Skia 2, TanStack Query 5, Zustand 5, react-native-mmkv 4, expo-notifications, expo-localization, firebase JS SDK 13, zod, date-fns(-tz), adhan, suncalc. Jest (jest-expo) + RNTL. Firebase Functions v2 (Node 22) + firebase-functions-test. ESLint/Prettier, GitHub Actions CI (typecheck, lint, test).

## Tasks

### T0: Discovery: real API response + location (orchestrator, needs your key)

- Files: functions/scripts/probe.ts, functions/test/fixtures/masjidal-*.json, docs/api-notes.md
- Test: the probe script reads the key from an env var (never printed or committed), makes **one** month request, saves it as a redacted fixture and derives the one-day fixture from it. The notes record the field names, time format, time zone, Jumu'ah shape and whether Hijri is present.
- Depends on: none (blocks T5, T6)

### T1: Scaffold app + tooling

- Files: package.json, app.json, tsconfig.json, babel.config.js, jest.config.js, eslint/prettier config, src/app/_layout.tsx, src/app/(tabs)/_layout.tsx with 4 empty tab screens, .gitignore, .env.example
- Test: `npx tsc --noEmit`, `npx jest` (smoke test renders the root layout), `npx expo-doctor` all pass.
- Depends on: none

### T2: Design system tokens + palettes

- Files: src/ui/theme/{tokens,palettes,typography}.ts, src/ui/theme/ThemeProvider.tsx, tests
- Test: every text/background pair in each palette meets WCAG AA contrast (computed in the test).
- Depends on: T1

### T3: Domain types + time utilities

- Files: shared/schema.ts (zod; **single owner of the schedule contract** used by both functions/ and the app), src/domain/types.ts, src/domain/time.ts, tests
- Test: wall-clock time "06:42" on 2026-03-08 and 2026-11-01 in America/Indiana/Indianapolis resolves to correct instants; a nonexistent spring-forward time (02:30 on 2026-03-08) moves forward to 03:30; an ambiguous fall-back time (01:30 on 2026-11-01) resolves to the earlier (EDT) instant; month day counts are right, including Feb 2028 (leap year).
- Depends on: T1

### T4: Extra Islamic times

- Files: src/domain/extraTimes.ts, tests
- Test: for fixed dates, sunrise and solar noon match adhan reference values within 1 minute; midnight = Maghrib + (next Fajr − Maghrib)/2 and last third = Maghrib + 2/3 of the night, including when the night crosses a DST change; Duha = sunrise + offset.
- Depends on: T3

### T5: Firebase function: fetch, normalize, write

- Files: functions/src/{masjidal,normalize,sync,index}.ts, firestore.rules, firebase.json, functions tests
- Test: normalize(fixture) produces the shared schema (zod-validated); the request range is today→month end, extended to the end of next month only in the last 7 days; sync writes only when the hash changes; months + meta are committed in one batch, so an injected failure leaves Firestore unchanged; a malformed response throws and writes nothing; rules deny client writes (emulator test).
- Depends on: T0, T3

### T5b: Jumu'ah source — DROPPED (T0: Masjidal provides jummah1..3; see docs/api-notes.md)

- Files: shared/schema.ts (Jumuah part), firestore.rules, docs/admin-jumuah.md, functions tests
- Test: a `config/jumuah` doc (congregations: label, khutbah?, iqamah, notes?, effective date range for seasonal or Ramadan schedules), edited by ISGL admins in the Firebase console, validates with zod; the rules allow public read and no client writes; the app resolves the right schedule for a given Friday.
- Depends on: T5

### T6: App data layer

- Files: src/data/{firestore,schedule,queryClient,persist}.ts, src/data/useMonthSchedule.ts, tests
- Test: with a mocked Firestore, a month loads and validates; invalid docs show up as an error state, not as times; after a restart with the network off, the persisted month is served together with lastSyncedAt; next month is prefetched; a persisted cache that is corrupt or from an older schema version fails validation and is thrown away (it is never shown) and data is refetched; past months load from Firestore on demand; a month that is not published yet returns a typed `unpublished` state.
- Depends on: T0, T3

### T7: Countdown engine

- Files: src/domain/countdown.ts, src/hooks/useNow.ts, src/hooks/useCountdown.ts, tests
- Test: before Dhuhr Athan, the target is Dhuhr Athan; between Athan and Iqamah, it is Dhuhr Iqamah; after Isha Iqamah, it is tomorrow's Fajr Athan; on Friday the target is the first Jumu'ah congregation (khutbah if provided) and never Dhuhr Iqamah; the current period is correct at boundaries.
- Depends on: T3

### T8: Hijri + Islamic occasions

- Files: src/domain/hijri.ts, src/domain/occasions.ts, tests
- Test: known Umm al-Qura dates convert correctly; a ±1 adjustment shifts them; occasions (1 Ramadan, 1 Shawwal, 9–10 Dhul-Hijjah, 1 Muharram, 10 Muharram, plus the others listed in the doc) map to Gregorian dates and are flagged `calculated` unless the masjid has confirmed them.
- Depends on: T3

### T9: Settings store

- Files: src/state/settings.ts, tests
- Test: defaults (Automatic appearance, notifications off until opted in) persist and rehydrate through MMKV (mocked); migrations are versioned.
- Depends on: T1

### T10: Sky state model

- Files: src/domain/sky.ts, tests
- Test: for the masjid's coordinates, sun altitude and azimuth give the right phase (pre-dawn → last third, 11 states) at sample instants; moon illumination and phase come from suncalc; the automatic palette is picked from the phase.
- Depends on: T3, T4

### T11: Notification planner

- Files: src/notifications/{planner,scheduler,permissions,backgroundTask}.ts, tests
- Test: the planner returns ≤60 triggers, nearest first, with only enabled events and correct offsets; Friday produces Jumu'ah/khutbah triggers instead of Dhuhr Iqamah; replanning after a schedule change cancels the old IDs; past times are skipped; the last trigger is an "Open ISGL to keep reminders coming" notice placed just before the planned window runs out. Rolling top-up: replan on launch and foreground, plus an `expo-background-task` job (iOS BGTask / Android WorkManager, best effort with no guaranteed timing) that refills the queue; a test simulates the window being half used and checks the replan extends it.
- Depends on: T7, T9

### T12: Dynamic sky component (Skia)

- Files: src/ui/sky/{Sky,Sun,Moon,Stars,Clouds,Horizon}.tsx
- Test (light TDD): it renders for every phase without crashing; with reduced motion on there are no running animations; it pauses when the app is backgrounded. Plus visual inspection on a simulator.
- Depends on: T2, T10

### T13: Today screen

- Files: src/app/(tabs)/index.tsx, src/features/today/*
- Test: RNTL with fixture data: the current, next, completed and future rows have the right accessibility labels/state; date arrows and "Today" work; the Jumu'ah card shows the upcoming Friday's congregations; the offline/stale banner shows lastSyncedAt.
- Depends on: T6, T7, T8, T12

### T14: Monthly timetable

- Files: src/app/(tabs)/month.tsx, src/features/month/*
- Test: renders 28/29/30/31 rows; the Athan/Iqamah/Both segment switches columns; Fridays are marked and expandable to their congregations; Iqamah-change days are marked; today is highlighted; a row's accessibility label reads the date and its times; tapping a row opens Day detail.
- Depends on: T6, T8

### T15: Day detail + Jumu'ah detail screens

- Files: src/app/day/[date].tsx, src/app/jumuah.tsx, src/features/day/*
- Test: the screens render the schedule for a route param date, and Jumu'ah congregations with the khutbah time when provided.
- Depends on: T13

### T16: Calendar screen

- Files: src/app/(tabs)/calendar.tsx, src/features/calendar/*
- Test: Hijri/Gregorian toggle; month and year navigation; occasions marked with "calculated"/"confirmed"; tapping a date opens Day detail.
- Depends on: T8, T15

### T17: Settings screen + notification wiring

- Files: src/app/(tabs)/settings.tsx, src/features/settings/*, src/app/_layout.tsx (replan hooks)
- Test: toggles update the store; enabling notifications requests permission and replans; the appearance switch changes the theme; the about/masjid info renders.
- Depends on: T9, T11

### T18: Production readiness

- Files: README.md, docs/{architecture,privacy}.md, CONTRIBUTING.md, .github/workflows/ci.yml, eas.json
- Test: CI passes typecheck, lint and tests; the accessibility audit checklist passes on iOS and Android simulators; `eas build --profile preview` config validates.
- Depends on: all

**Parallel waves:** {T0, T1} → {T2, T3, T9} → {T4, T7, T8, T5*, T6*} → {T5b?, T10, T11} → {T12} → {T13, T14} → {T15} → {T16, T17} → T18. (* needs T0.)

## Open decisions (defaults chosen; tell me to change them)

1. **Duha start:** sunrise + 20 min by default, adjustable 10–30 in Settings. Scholars differ on this, so ISGL's imam should confirm.
2. **Islamic midnight:** Maghrib → Fajr (as in adhan's SunnahTimes). Sunset→sunrise is offered as an option.
3. **Hijri:** calculated Umm al-Qura with ±2-day adjustment and a "calculated" label. If the Masjidal data includes Hijri dates, those win.
4. **Jumu'ah data:** if Masjidal does not carry Jumu'ah congregations (T0 will tell), T5b adds an admin-edited `config/jumuah` Firestore doc.

## Risks

- Masjidal blocks month-range requests: the probe (T0) checks this. Fallback: the function fetches day by day, spread over the day, on a slower cadence.
- Response schema unknown: T0 fixtures come before any parser code; zod validation rejects drift loudly.
- Blaze plan / Firebase access: confirm before T5 deploy. Deploying to ISGL's Firebase is outward-facing, so I'll ask before each deploy.
- Node 20 locally vs Expo 58 / Functions Node 22: check in T1 and ask you to upgrade if required.
- iOS 64 pending-notification cap and Android exact-alarm restrictions: planner cap + replan on foreground; documented limits.
- Skia battery and low-end Android performance: static render when motion is reduced, frame-rate cap, pause when backgrounded.
