# Living Sky redesign

## Goal

The whole app is redesigned around a full-screen living sky. It shows the real sun position, the true moon phase, and the current weather at the masjid (rain, snow, clouds, fog, thunder). Content sits on frosted-glass cards over the sky. A 24-hour sky dial replaces the curved day arc. Every screen (Today, Month, Calendar, Day, Jumu'ah, Settings, the tab bar) uses the new design system.

## Non-goals

- No change to prayer-time data, notifications logic, the Firestore schema or Cloud Functions.
- No use of the user's location. Weather is fetched for the masjid's fixed coordinates only.
- No weather forecasts or a weather screen. Weather is atmosphere plus one small chip.
- No hand-edited `ios/` or `android/` (CNG).
- The masjid logo goes in T9. It runs only if the user supplies the file.

## Approach

Keep the existing pure sky model (`src/domain/sky.ts`, suncalc) and its phase palettes. Add a pure weather model (WMO weather code mapped to condition and intensity) and an Open-Meteo source behind React Query: 20-minute stale time. The cache is memory-only (not added to the persister allowlist): a stale weather reading after a restart is worse than none. Clear sky on error or when offline. Skia draws everything in one canvas, with new layers for the cloud deck, rain, snow, fog and lightning. Particles come from pure, tested generators drawn inside the existing `Sky` canvas and driven by its clock, which is passed to each layer as an explicit prop, so there's no per-frame React work. Reduced motion freezes the particles but keeps the look. Weather also shifts the palette: overcast greys the sky, and storms darken it.

The sky moves from a 40% header to a full-bleed backdrop behind the Today scroll view. It fades and parallaxes slightly as you scroll. Glass cards are `expo-glass-effect` on iOS 26+, with a translucent surface plus hairline border fallback everywhere else, including web. That means no extra native blur module. Large ExtraLight numerals (Plus Jakarta 200, already installed) carry the countdown, using a rolling-digit spring (Screenrove motion "motion-primitives-sliding-number": stiffness 280, damping 18, mass 0.3). The 24-hour Sky Dial is a Skia ring: night, dawn, day and dusk segments come from real sun times, five prayer markers sit on the rim, a sun or moon "hand" points at now, and the passed portion is filled. Each prayer card shows its Arabic name. `EXPO_PUBLIC_DEMO_WEATHER=rain|snow|…` forces a condition so every effect can be previewed.

## Tasks

### T1: Weather model and data

- Files: src/domain/weather.ts, src/domain/weather.test.ts, src/data/weatherSource.ts, src/data/weatherSource.test.ts, src/hooks/useWeather.ts, docs/privacy.md
- Test: every WMO code Open-Meteo documents maps to a condition and intensity (table-driven test over 0,1,2,3,45,48,51–57,61–67,71–77,80–82,85–86,95–99, with freezing drizzle/rain treated as rain plus an icy tint). Unknown codes fall back to cloud cover (clear, partly cloudy or overcast). A malformed Open-Meteo response is rejected by zod. The demo env override wins. The weather query is not persisted.
- Depends on: none

### T2: True moon phase

- Files: src/domain/moonPhase.ts, src/domain/moonPhase.test.ts, src/ui/sky/Moon.tsx, src/ui/sky/geometry.ts, src/ui/sky/geometry.test.ts
- Test: the suncalc phase fraction maps to the 8 named phases ("Waxing crescent", "Full moon"…), with the boundaries tested. The terminator path for 0, 0.5 and 1 illumination keeps its existing guarantees. Moon adds earthshine on the dark limb, maria/crater texture and a soft halo.
- Depends on: none

### T3: Weather layers (Skia)

- Files: src/ui/sky/weather/particles.ts, src/ui/sky/weather/particles.test.ts, src/ui/sky/weather/Rain.tsx, src/ui/sky/weather/Snow.tsx, src/ui/sky/weather/Fog.tsx, src/ui/sky/weather/Lightning.tsx, src/ui/sky/weather/CloudDeck.tsx
- Test: the particle generator is deterministic for a seed, the count scales with intensity and is capped (performance), positions wrap inside the canvas for any clock value, and lightning flashes stay rare (≤1 per ~8 s) and are off under reduced motion.
- Depends on: none

### T4: Design system refresh

- Files: package.json, package-lock.json, src/ui/theme/tokens.ts, src/ui/theme/typography.ts, src/ui/theme/palettes.ts, src/ui/theme/contrast.ts, **tests**/contrast.test.ts, src/ui/Glass.tsx, src/ui/Glass.test.tsx, src/app/_layout.tsx (font map)
- Test: the new glass surface colours keep ink on glass at ≥4.5:1 contrast for every sky phase. Installing `expo-glass-effect` with `npx @expo/agent-cli install` and running `status` are part of this task. Glass renders its fallback when the glass effect is unavailable. The new type styles (numeral, display) exist and load the 200/300 weights.
- Depends on: none

### T5: Sky Dial (built, then replaced at the user's request)

- Outcome: the user found the dial over-complicated. It was removed and replaced by a time rail in the prayer card (solid to now, a glowing dot in the current period) and a simpler hero (prayer name, large rolling countdown, moon chip). See commit "Today: replace the 24-hour dial…".
- Files: src/ui/dial/dialGeometry.ts, src/ui/dial/dialGeometry.test.ts, src/ui/dial/SkyDial.tsx, src/ui/dial/SkyDial.test.tsx
- Test: instant→angle covers 24h with midnight at the bottom and noon at the top. The segments come from sun times (sunrise, sunset, civil/astronomical twilight) and are ordered without gaps. The passed fraction is correct before Fajr, between prayers and after Isha. The accessibility label names the passed and next prayers. Null or missing prayer times are skipped as markers and never counted as passed, and a fully empty schedule renders only the sun segments.
- Depends on: T4

### T6: Sky composition and backdrop

- Files: src/ui/sky/Sky.tsx, src/ui/sky/Sky.test.tsx, src/ui/sky/Clouds.tsx, src/ui/sky/weatherLook.ts, src/ui/sky/weatherLook.test.ts, src/ui/sky/SkyBackdrop.tsx, src/hooks/useSkyState.ts
- Test: weatherLook darkens or greys the palette for overcast or storm and leaves clear unchanged. Contrast of ink on glass stays ≥4.5:1 for every phase × weather variant (including bright snow). Sky renders the rain/snow/fog layers for those conditions and none for clear. The moon shows at night with its phase. Reduced motion stops the frame callback.
- Depends on: T1, T2, T3

### T7: Today screen rebuild

- Files: src/features/today/TodayScreen.tsx, src/features/today/TodayScreen.test.tsx, src/features/today/components/Hero.tsx (replaces SkyHeader.tsx), src/features/today/components/PrayerList.tsx, src/features/today/components/DateSwitcher.tsx, src/features/today/components/JumuahSection.tsx, src/features/today/components/RollingNumber.tsx, src/features/today/viewModel.ts, src/features/today/viewModel.test.ts, src/ui/sky/DayArc.tsx (deleted)
- Test: the hero shows the current period, the rolling countdown, a weather chip (temperature and condition) and a moon chip (phase name, % lit). The dial replaces the arc. Prayer cards show English and Arabic names, the current card is highlighted, and passed cards are dimmed. All existing Today behaviours (browse days, Friday card, staleness banner, a11y announce) still pass.
- Depends on: T4, T5, T6

### T8: Other screens and navigation

- Files: src/app/(tabs)/_layout.tsx, src/ui/tabs.tsx, src/ui/tabs.test.tsx, src/ui/BackBar.tsx, src/ui/SegmentedControl.tsx, src/features/month/*, src/features/calendar/CalendarScreen.tsx, src/features/day/DayScreen.tsx, src/features/jumuah/JumuahScreen.tsx, src/features/settings/SettingsScreen.tsx, src/features/settings/controls.tsx (+ their tests)
- Test: there's a floating glass tab bar, and every screen sits on a sky-tinted gradient built from the theme palette (a plain LinearGradient, not the Skia SkyBackdrop, which stays Today-only) with glass grouped cards. Existing screen tests still pass, the selected tab is announced, and touch targets stay ≥44.
- Depends on: T4

### T9: Masjid logo (only if supplied)

- Files: assets/brand/logo.png (user-supplied), src/ui/Logo.tsx, Hero.tsx, SettingsScreen.tsx, app.json (icon/splash only if the user wants)
- Test: the logo renders in the hero and in Settings → About with an accessibility label.
- Depends on: T7, T8

## Risks

- Particles on low-end Android: count capped by intensity, 20 fps shared clock, paused in background and under reduced motion.
- Glass legibility over a bright sky or snow: contrast test per phase, a scrim under the hero text, and a translucent-fill fallback.
- Open-Meteo down or rate-limited: cached via React Query, failure means a clear sky and no chip, so it never blocks prayer times.
- `expo-glass-effect` is a new native module, so it needs a new dev or EAS build: it falls back cleanly when missing, and the web demo is unaffected.
- Many existing tests reference SkyHeader/DayArc: T7 updates them in the same task.
- No Xcode on this machine: verify visually through `npm run web:demo` screenshots.

## Changes after the build (user requests)

- All tabs share Today's format: the living sky is drawn once by the tab layout behind every tab (tab pages are transparent; only the focused tab is displayed), and Day and Jumu'ah draw the same sky. This replaces T8's per-screen palette gradients. Headers are a logo row, an overline and a display title on every tab.
- Calendar shows Purdue MSA events live from BoilerLink (public events only); web reads them through our own site (`msaEvents` function), demo mode replays a recorded reply.
- Settings adds the official website and YouTube, with consistent link labels.
