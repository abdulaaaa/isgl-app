# Fast and fresh

## Goal

The app and web app show something immediately, animate smoothly, and check for new data every time the app or a screen is opened. The repo and downloads carry nothing unused.

Baseline (live site, 2026-12-24, compressed): JS 853 KB + CanvasKit 2,512 KB, all needed before the first paint. The icon font is a further 977 KB (uncompressed file) and the four logo PNGs total 587 KB.

## Non-goals

- Calling Masjidal when the app opens. Its docs say to call once per day, not on "every page load, screen refresh, or app open", and that excessive calls are blocked. A block would stop prayer times for everyone. The 2 AM Masjidal sync stays.
- No redesign: the living sky stays. No change to prayer-time calculation or reminders.
- No Firestore schema change for the existing documents (installed apps keep working).

## Approach

**Fresh data.** Show the saved copy at once, then check in the background. Every mount, foreground and reconnect re-reads Firestore, deduplicated within 30 s (today: 6 h). Weather and MSA events also re-check on open, with short limits (5 min and 1 min) to respect those services. Khateeb names come from a Google Sheet that has no once-a-day rule, so a new `refreshKhateebs` function re-reads the sheet when the app opens, at most once a minute for all users together, and updates Firestore if a name changed. The app then re-reads the month. Settings shows both when the app last checked and when ISGL's times last synced.

**Fast web.** The router starts without waiting for CanvasKit. A plain CSS gradient in the same palette stands in for the sky, and the Skia sky loads as a separate chunk after first paint and fades in. If it fails, the gradient stays. The live `backdrop-filter` blur is removed on web: it re-blurs every card each time the sky moves. Cards keep their translucent fill, which the contrast test already covers. Firestore moves to `firebase/firestore/lite` (the app only does single reads); T2 owns that change.

**Loading.** Web: a logo splash inside `index.html`, visible before any JS. Native: `expo-splash-screen` held until fonts are ready. Then skeleton rows shaped like the real prayer list, replacing the "Loading prayer times…" text (references: TickTick `ticktick-loading-splash`, Plane `plane-pages-loading`, both captured 2026-10-21).

## Tasks

### T1: Khateeb refresh on open (backend)

- Files: functions/src/khateebRefresh.ts, functions/src/khateebRefresh.test.ts, functions/src/sync.ts, functions/src/index.ts, functions/src/msaEvents.ts, functions/src/msaEvents.test.ts, functions/test/hosting.test.ts, firebase.json
- Work: `GET /api/refresh.json` (Hosting rewrite). A Firestore transaction claims a 60 s slot in a new `meta/khateebs` doc before the sheet is fetched; a second transaction applies names to the stored current and next months. Never calls Masjidal and never touches `lastSyncedAt`. The nightly sync commits in a transaction that re-reads the months: if `meta/khateebs` shows a sheet read newer than the sync's own, the stored khateebs are kept. Replies are cached by the CDN for 60 s (errors 30 s), and each instance answers from memory inside the slot, so repeated calls skip Firestore as well as the sheet. MSA relay CDN cache drops from 1 h to 5 min.
- Test: a changed name updates only that month's khateebs and hash; prayer times are unchanged; a second call within 60 s does not fetch the sheet; a sheet failure keeps stored names; Masjidal is never called; a nightly sync that read an older sheet and commits after a refresh does not undo the newer name; cache headers are set on success and failure; repeated calls inside the slot do no Firestore work.
- Depends on: none

### T2: Fresh data on every open (app)

- Files: src/data/queryClient.ts, src/data/useMonthSchedule.ts, src/data/refreshSource.ts, src/data/refreshSource.test.ts, src/data/scheduleSource.ts, src/data/scheduleSource.test.ts, src/data/firebase.ts, src/data/QueryProvider.tsx, src/data/data.test.tsx, src/hooks/useMsaEvents.ts, src/hooks/useMsaEvents.test.tsx, src/hooks/useWeather.ts, src/hooks/useWeather.test.tsx, src/ui/FocusedOnly.tsx, src/ui/FocusedOnly.test.tsx
- Work: as in Approach, including the whole `firestore/lite` move (`firebase.ts`, `scheduleSource.ts`). Switching to an already-mounted tab also triggers the check. Native calls the refresh URL on the hosted site; a refresh failure is silent.
- Test: a saved month renders at once and is then replaced by newer server data; foreground and tab focus refetch; several hooks on one screen cause one read; a failed refresh leaves times on screen. Schedule, weather and MSA events each have tests for their minimum interval, for foreground, reconnect and tab focus, and for keeping cached data when a re-check fails. The Lite source passes the existing schedule validation tests.
- Depends on: none (T1 only has to be deployed first)

### T3: Web starts without CanvasKit

- Files: index.web.ts, src/ui/sky/LazySky.tsx, src/ui/sky/LazySky.web.tsx, src/ui/sky/LazySky.web.test.tsx, src/ui/sky/SkyBackdrop.tsx, src/ui/Glass.tsx, src/ui/Glass.test.tsx
- Test: the gradient renders before Skia resolves; the Skia sky replaces it afterwards; a load failure keeps the gradient. The exported entry chunk contains no Skia code.
- Depends on: none

### T4: Smaller icons and logos

- Files: src/ui/Icon.web.tsx, src/ui/Icon.test.tsx, assets/fonts/icons-subset.ttf, assets/brand/*.png
- Work: a subset icon font with only the icons in `ICONS`; logos resized to 3x their largest displayed size and compressed.
- Test: every web icon name in `ICONS` has a glyph in the subset; logo aspect ratios are unchanged.
- Depends on: none

### T5: Logo link and centred About

- Files: src/ui/TopBar.tsx, src/ui/TopBar.test.tsx, src/features/settings/SettingsScreen.tsx, src/features/settings/SettingsScreen.test.tsx
- Work: on web only, the top logo is a real link to masjidisgl.org (44 px target, labelled). All About text is centred; the Source code row keeps the same layout as the other link rows. Adds "Checked …" beside "Last synced …".
- Test: the logo is a link on web and a plain image on iOS/Android; About text is centred; "Checked" shows the last successful Firestore read and does not move after a failed one.
- Depends on: T2

### T6: Loading screens

- Files: public/index.html, app.json, package.json, package-lock.json, src/app/_layout.tsx, **tests**/rootLayout.test.tsx, src/ui/Skeleton.tsx, src/ui/Skeleton.test.tsx, src/features/today/TodayScreen.tsx, src/features/today/TodayScreen.test.tsx, src/features/day/DayScreen.tsx, src/features/day/DayScreen.test.tsx, src/features/month/MonthScreen.tsx
- Test: with no saved data, Today and Day show a labelled skeleton and never a made-up time; with saved data, no skeleton appears; the splash hides once fonts load or fail; reduced motion stops the pulse.
- Depends on: T3, T4

### T7: Clean-up

- Files: docs/plans/*, assets/splash-icon.png (if T6 does not use it), needless `export` keywords and unused types reported by knip, package.json, package-lock.json, README.md, docs/architecture.md, docs/privacy.md
- Work: delete finished plan documents (kept in git history) and anything confirmed unused; add `refreshKhateebs` to the `deploy:web` script; update docs that say names arrive the next morning.
- Test: typecheck, lint, format check and both test suites pass; knip reports nothing unexplained.
- Depends on: T1, T2, T3, T4, T5, T6

### T8: Measure

- Files: none
- Test: production build compared with the baseline for bytes before first paint and total bytes; first-paint time under a throttled connection; screenshots of every tab at phone and desktop width; long tasks and frame rate while scrolling.
- Depends on: T7

## Risks

- A public refresh URL could be spammed: the 60 s slot caps sheet reads. CDN caching and the in-memory slot cut most of the function and Firestore cost. `maxInstances` only limits concurrency, so varied URLs could still cause some invocations; that remaining cost is small.
- The nightly sync and a refresh overlap: both commit in transactions, and the newer sheet read wins (tested in T1).
- More Firestore reads (a few small documents per open): deduplicated within 30 s; T8 records the reads per open.
- `expo-splash-screen` is native, so phones need a new build. The web gets everything on deploy.
- `firestore/lite` has no offline cache; the app already keeps its own saved copy.
- Deploying is not part of this plan and needs a separate go-ahead.

## Results (T8, 2026-12-24)

Median of 3 runs, production builds of `main` and this branch, Chrome at 390×844, 10 Mbps, 60 ms latency, 4× CPU slowdown:

|                                         | Before   | After  |
| --------------------------------------- | -------- | ------ |
| Something on screen                     | 4.9 s    | 0.1 s  |
| App usable                              | 4.9 s    | 1.6 s  |
| Downloaded before usable                | 4.5 MB   | 0.9 MB |
| JavaScript in the first download (gzip) | 1,044 KB | 666 KB |
| Frame rate scrolling Settings           | 60 fps   | 60 fps |

With ISGL's real data on an unthrottled connection, times showed 1.2 s after a first open and 0.65 s after a second, with one read each for the current month, next month and sync status. Not tested on a phone: this machine has no Xcode.
