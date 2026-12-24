# Khateeb names for each Jumu'ah

## Goal

Next to each Jumu'ah time, the app shows the khateeb for that congregation, taken from ISGL's
Khutbah schedule Google Sheet. 1st Jumu'ah uses the sheet's "First Khutbah" column and
2nd Jumu'ah uses "Second Khutbah". A congregation with no name shows "Unknown". The sheet is read
once a day by the existing 02:00 sync. Also: app pages stop being cached for an hour after a deploy.

## Non-goals

- No editing of the sheet from the app, and no Google sign-in anywhere.
- No new Firestore collection and no change to the Firestore security rules.
- No khateeb names in the Month table (space is too tight); no topics or titles.
- No more-frequent sync (user chose once a day).

## Approach

The sync function already writes each day's Jumu'ah congregations into `schedules/{YYYY-MM}`.
It will also fetch the sheet's public CSV export (one GET per run) and add an optional
`khateeb: string | null` to each Friday congregation, by order: congregation 1 gets "First Khutbah",
congregation 2 gets "Second Khutbah", any later one gets null. Zod's default `z.object` strips unknown
keys, so the field is optional and backward compatible: older app copies ignore it, and
`SCHEMA_VERSION` stays 1.

- **Parsing is header-driven, not fixed-column.** The parser finds the last row whose cells contain
  "First Khutbah" and "Second Khutbah" and uses those column indexes, so a re-laid-out sheet keeps
  working or fails loudly. If either header is missing, parsing throws. Dates in column A are
  `M/D/YYYY` or `M/D/YY` (a two-digit year means 20YY), optionally followed by text (e.g. "5/27/26
  Eid"). Impossible dates (2/30/2027) and unparseable cells are skipped. If a date appears twice, the
  later row wins. Names are trimmed and inner spaces collapsed; empty means null. Only Fridays are
  used.
- **A Friday with no row in the sheet gets null ("Unknown").** This follows the user's rule: no name
  means Unknown. Stored values are carried over only when the whole fetch or parse fails.
- **Sheet failures never break prayer times.** If the fetch or parse fails, the sync logs a warning
  and keeps each congregation's existing `khateeb` from the stored doc. The Masjidal part runs exactly
  as today.
- **The sheet URL is not committed.** The repo is public, and the sheet has other tabs. The CSV URL
  lives in a new Firebase secret, `KHUTBAH_SHEET_CSV_URL`. If the secret is empty, khateeb lookup is
  skipped.
- **App:** `ResolvedDay.jumuah[]` gains `khateeb: string | null`. The view model maps a missing or
  null value to "Unknown". The UI shows "Khateeb: <name>" under each congregation's time on the
  Friday card (Today), the Jumu'ah screen, and the Jumu'ah sub-rows in the Today/Day prayer list.
  Screen-reader labels include it.
- **Cache fix:** in `firebase.json` hosting headers, extensionless routes (`**/!(*.*)`) and `/` get
  `Cache-Control: no-cache`; the hashed `/_expo/static/**` assets keep their 1-year immutable header.

## Tasks

### T1: Schema field

- Files: shared/schema.ts, shared/schema.test.ts (create if absent)
- Test: a day doc with `jumuah[i].khateeb` set to a name, to null, or absent all parse, and
  `khateeb: ''` is rejected.
- Depends on: none

### T2: Sheet parser and fetcher (functions)

- Files: functions/src/khateebs.ts, functions/src/khateebs.test.ts
- Test: on a synthetic CSV fixture (made-up names, two header blocks, a "5/27/26 Eid" row, blank
  rows, trailing spaces), `parseKhateebCsv` returns a `Map<YYYY-MM-DD, {first, second}>` for Fridays
  only, with the column indexes taken from the last header block. Two-digit years map to 20YY;
  "2/30/2027" and "TBD" date cells are skipped; a duplicated date takes the later row; names over 80
  characters are cut. A CSV with no header, or with only one of the two headers, throws.
  `fetchKhateebs(url, fetch)` throws on a non-200 response or a non-CSV content type.
- Depends on: none

### T3: Hosting cache headers

- Files: firebase.json
- Test: a small node check (in functions/test or a script under scripts/) asserts the header rules:
  `/` and extensionless routes are no-cache, and `/_expo/static/**` is immutable.
- Depends on: none

### T4: Sync attaches khateebs

- Files: functions/src/sync.ts, functions/src/sync.test.ts, functions/src/index.ts
- Test: `syncSchedules` with a `fetchKhateebs` stub sets `khateeb` on Friday congregations by
  order: first name on congregation 1, second on 2, null when missing. When the stub throws, existing
  khateeb values are carried over, a warning is logged, and prayer times still sync. Without
  `fetchKhateebs`, behaviour is unchanged. `index.ts` wires the secret.
- Depends on: T1, T2

### T5: App domain and view model

- Files: src/domain/types.ts, src/domain/time.ts, src/domain/time.test.ts,
  src/features/today/viewModel.ts, src/features/today/viewModel.test.ts, src/data/demoSource.ts
- Test: resolving a Friday doc carries `khateeb` through to `ResolvedDay.jumuah`. View-model
  congregations get `khateeb: 'Unknown'` when it's null or absent, and the name otherwise.
- Depends on: T1

### T6: UI

- Files: src/features/today/components/JumuahSection.tsx, src/features/today/components/PrayerList.tsx,
  src/features/jumuah/JumuahScreen.tsx, plus their tests (TodayScreen.test.tsx,
  JumuahScreen.test.tsx, DayScreen.test.tsx)
- Test: the Friday card, the Jumu'ah screen and the Day screen's Jumu'ah sub-rows show
  "Khateeb: <name>" for 1st and "Khateeb: Unknown" for 2nd when the fixture has only a first name.
  The screen-reader labels of those rows include "khateeb <name>".
- Depends on: T5

### T7: Docs

- Files: README.md, docs/architecture.md
- Test: n/a (docs). Describe the sheet source, the secret, and the column rule.
- Depends on: T4

## Rollout (after merge, each step needs the user's approval)

1. Set secret `KHUTBAH_SHEET_CSV_URL` (the CSV export URL for the schedule tab).
2. Deploy `syncMasjidal` and give the compute service account access to the new secret.
3. Run the sync once from Cloud Scheduler (one Masjidal call, same as a normal night).
4. `npm run deploy:web` (also ships the cache-header fix).

## Risks

- **Someone renames or moves the header columns:** parsing is header-driven. If no header is found
  it throws, and stored names are kept, with a warning in the logs.
- **The sheet stops being link-shared:** the fetch returns non-200 or an HTML login page. That's
  treated as a failure (content-type must be text/csv), so names are kept and a warning is logged.
- **Free text in name cells (notes, "Guest Khateeb", topics in parentheses):** shown as written. A
  length cap of 80 characters stops a pasted paragraph from breaking the layout.
- **Masjidal failure skips the khateeb update for that night:** acceptable for a daily job.
