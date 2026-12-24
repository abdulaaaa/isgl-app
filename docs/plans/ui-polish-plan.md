# UI and user-flow polish across the app

## Goal

Every screen (Today, Month, Calendar, Settings, Day, Jumu'ah) reads more clearly at phone size and
behaves consistently, guided by real products in the Screenrove library. When this is done:

- the tab bar and settings rows have icons
- "today" and "now" are marked the same way everywhere
- tappable rows look tappable
- the three segmented controls are one component with a short sliding thumb that respects reduced
  motion

## Non-goals

- No change to colours, fonts, the sky header art, or any wording beyond labels named here.
- No new features except one: a "Directions" link on the Jumu'ah screen.
- No change to data, notifications logic, the backend or hosting.
- No native device verification (no builds yet). Checks run on the web build at 390 px wide in
  both light and dark.

## References (Screenrove, observed on their capture dates)

- `todoist-product-settings` (2026-10-02): a leading icon on every settings row, muted helper text
  directly under a control, one accent colour.
- `anydo-product-calendar` (2026-10-21): today shown as a filled accent circle behind the day
  number (not a box), small uppercase weekday header, a "Today" pill beside the month arrows.
- `ticktick-product-countdown` (2026-10-21): number-first hierarchy, with the remaining time large
  and the label small.
- `ticktick-product-today` and `ticktick-product-next-7-days` (2026-10-21): compact agenda rows
  with a date column, and past items muted.
- Motion: `interior-segmented-control` / `interior-tabs` (a thumb that slides between segments).
  Kept short and disabled under reduced motion.

We take patterns only, never another product's copy, logos or colours.

## Approach

- **Icons** come from `expo-symbols` (Expo's module: SF Symbols on iOS, Material Symbols on
  Android and web; it's in Expo Go). It's installed with `npx @expo/agent-cli install`.
- A small `src/ui/Icon.tsx` maps our own names (`today`, `month`, `calendar`, `settings`,
  `chevron`, `external`, `mail`, `phone`, `chat`, `group`, `camera`, `code`, `directions`, `info`)
  to per-platform symbol names. Icons are decorative: hidden from screen readers, with the label
  carried by the row.
- **One `src/ui/SegmentedControl.tsx`** replaces the three copies (Settings, Month, Calendar). It
  keeps `tablist`/`tab` roles and the 44 px targets. The thumb slides in about 180 ms with
  Reanimated, and jumps instantly when reduce-motion is on.
- **"Today" marker:** a filled accent circle on the day number in the Calendar, and an accent bar
  plus bolder text on the Month row. The Month table scrolls to today when it opens on the current
  month.
- **Tappable rows** (the Jumu'ah link, "Monthly timetable", contact links, source code) all use
  one row style: a leading icon where it helps, the label in ink, and a trailing chevron (in-app) or
  external glyph (opens a website or app). There's no more all-orange link text.
- **Settings** sections become inset grouped cards (surface background, rounded), with helper text
  muted under each control.

## Tasks

### T1: Icon component and dependency

- Files: package.json, package-lock.json, app.json (only if the installer changes it),
  src/ui/Icon.tsx, src/ui/Icon.test.tsx
- Test: `<Icon name="settings" />` renders a symbol with the given size and tint, is hidden from
  accessibility, and every name in the map has ios, android and web entries.
- Depends on: none

### T2: Month: today row and scroll-to-today

- Files: src/features/month/MonthScreen.tsx, src/features/month/MonthRowView.tsx,
  src/features/month/MonthScreen.test.tsx
- Test: on the current month, the today row has the "today" marker (testID and accessibility
  label "Today") and the list is asked to scroll to it. Other months have no marker and don't
  scroll.
- Depends on: none

### T3: Calendar: today circle and agenda lists

- Files: src/features/calendar/CalendarScreen.tsx, src/features/calendar/CalendarScreen.test.tsx
- Test: today's cell shows a filled circle (testID `today-${date}`) instead of the border. Section
  headers use the smaller headline style. Purdue and occasion rows show a date column ("12 Dec",
  "14–19 Dec") on the left, and rows that ended before today are marked muted (testID suffix `-past`).
  Cases: an event that ended yesterday is muted, while one ending today or still running (started
  earlier, ends later) is not.
- Depends on: none

### T4: Tab bar icons

- Files: src/ui/tabs.tsx (new: tab list and `tabBarIcon` builder), src/ui/tabs.test.tsx (new),
  src/app/(tabs)/_layout.tsx (uses them). No test files go inside `src/app/`, since every file
  there is a route.
- Test: each tab's `tabBarIcon` renders the mapped Icon with the focused/unfocused tint. Labels are
  unchanged, so existing navigation tests still pass.
- Depends on: T1

### T5: Settings polish

- Files: src/features/settings/SettingsScreen.tsx, src/features/settings/controls.tsx,
  src/features/settings/SettingsScreen.test.tsx
- Test: contact and source rows render a leading icon and a trailing external glyph, and keep
  `accessibilityRole="link"` with their existing labels. Sections render inside grouped cards
  (testID `settings-group-<name>`). All existing Settings tests pass.
- Depends on: T1

### T6: Today, Day and Jumu'ah polish

- Files: src/features/today/components/SkyHeader.tsx,
  src/features/today/components/JumuahSection.tsx, src/features/today/TodayScreen.tsx,
  src/features/jumuah/JumuahScreen.tsx, src/features/day/DayScreen.tsx, src/config/masjid.ts,
  src/features/today/TodayScreen.test.tsx, src/features/jumuah/JumuahScreen.test.tsx
- Test:
  - The countdown chip renders the remaining time in a larger, separate text from the label, and
    the accessibility text is unchanged.
  - The compact Jumu'ah row and "Monthly timetable" row show a trailing chevron.
  - The Jumu'ah screen has a "Directions" link (role link) that opens the maps URL for the masjid
    address.
- Depends on: T1

### T7: Shared segmented control with sliding thumb

- Files: src/ui/SegmentedControl.tsx, src/ui/SegmentedControl.test.tsx,
  src/features/settings/controls.tsx, src/features/month/MonthScreen.tsx,
  src/features/calendar/CalendarScreen.tsx
- Test: it renders a tablist with one selected tab, and pressing a tab calls `onChange`. With
  reduce motion on, no animation is started. Settings, Month and Calendar use it, and their
  existing tests pass unchanged.
- Depends on: T2, T3, T5

## Verification

Each task runs:

- `npx jest --ci`, `npx tsc --noEmit`, `npx eslint src`, `npx prettier --check .`
- `npx @expo/agent-cli typecheck` and `lint`

Then, on the merged branch:

- a web build checked at 390×844 in light and dark: a screenshot of every screen, compared with
  the "before" screenshots
- a network check that the icons load from our own bundle (no request to Google Fonts)

## Risks

- **expo-symbols on web may fetch Material Symbols from the network, or add weight:** checked
  in T1. If it fetches from Google, it falls back to bundling the font via expo-font, or to a few
  inline Skia/SVG icons.
- **The sliding thumb causes layout jank or breaks tests:** Reanimated is already used by the
  sky; tests check the reduce-motion path; animation is limited to the thumb.
- **Scroll-to-today misfires** on short months or slow loads: it scrolls only after rows render,
  and only once per visit.
- **Native look is unverified** without device builds: the changes use the same primitives as
  today, and native gets checked at the first device build.
