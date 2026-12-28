# ISGL

Prayer times app for the **Islamic Society of Greater Lafayette** (1022 1st Street, West Lafayette, IN). iOS and Android, built with Expo.

- **Today**: current prayer period, live countdown to the next Athan or Iqamah, the day's schedule, Sunrise, Duha, Islamic midnight and the last third of the night, and the next Jumu'ah, over a sky that follows the real sun and moon at the masjid.
- **Month**: the full timetable with Athan, Iqamah or both, Iqamah-change markers and Jumu'ah congregations.
- **Calendar**: Gregorian and Hijri month views with Islamic occasions, ISGL's own events, MSA events and Purdue dates.
- **Services**: report a maintenance issue, request a space or event, volunteer, and send feedback. Ask for a Nikah, a Janazah, temporary housing, a reimbursement or an announcement, or join the email list. Ask for a key fob or visitor access, see where a request stands, and report a lost fob. Find links for giving, Sunday School dates, documents, the magazine and announcements. Managers answer requests and keep track of fobs, and leads keep the information up to date. Key fobs, visits and spaces need a Google sign-in; the rest doesn't. Managers also keep private lists there: parking, housing, repairs and staff links.
- **Settings**: appearance (auto / light / dark), prayer reminders (Athan and/or Iqamah per prayer, up to an hour before), alerts when times change, Duha offset, night convention, Hijri adjustment.
- **Add to your calendar**: subscribe in Google, Apple or Outlook Calendar to a live feed of ISGL's times. The calendar updates itself when a time changes, so there's nothing to copy each month.
- Works offline from the last saved schedule, and says so when the data is old.

Official times come from ISGL's Masjidal account. The app never substitutes a calculated time for an official Athan or Iqamah. Values the app calculates itself (Duha, Islamic midnight, last third, Hijri dates when the masjid gives none) are labelled "calculated".

Khateeb names for each Jumu'ah come from ISGL's Khutbah schedule Google Sheet. Each Jumu'ah uses the sheet's column of the same name ("1st Jumu'ah", "2nd Jumu'ah"), and an empty cell shows "Unknown". A "Khutbah Topic" shows under both; without one the app doesn't mention a topic. Opening the app re-reads the sheet (at most once a minute for everyone together), so a sheet edit shows up within a minute or two. The nightly sync reads it too.

## How it fits together

```
Masjidal API ──(daily, secret key)──▶ Cloud Function ──▶ Firestore  schedules/{YYYY-MM}, meta/sync
Khutbah sheet ─(daily + on open)───▶       │ (khateeb names added to Friday congregations)
                                                              │ public read, no client writes
                                                              ▼
                                                  App (persisted cache, works offline)
```

The Masjidal key never ships in the app. See [docs/architecture.md](docs/architecture.md).

## Getting started

Requires Node 22+. MMKV and Skia are native modules, so the app runs in a **development build**, not Expo Go.

```bash
npm install
cp .env.example .env.local      # then fill in the Firebase web config (not secret)
npx expo run:ios                # or: npx expo run:android, or an EAS development build
```

### Quick preview in a browser

```bash
npm run web:demo
```

This serves the app on the web with a **dev-only** recorded December 2026 schedule, so you can look at the UI without Firebase. It is enabled only when `__DEV__` and `EXPO_PUBLIC_DEMO_SCHEDULE=1`; release builds never use it. Notifications and background refresh don't run on web.

### Trying key fobs locally

Everything runs against local emulators with invented people, never the real project. It needs Java 25 or newer.

```bash
npm --prefix functions run test:fobs        # end-to-end tests of the functions in the emulators
```

To sign in with Google in a build, set `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` in `.env.local` to the Firebase project's web client id (Firebase console, Authentication, Google; not secret). `EXPO_PUBLIC_FIREBASE_EMULATORS=1` points a development build, or a web page on localhost, at the emulators. On iPhone the app sends people to the web version to sign in.

## Checks

```bash
npm run typecheck && npm run lint && npm test          # app
cd functions && npm run typecheck && npm test          # Cloud Function (unit tests)
```

CI runs the same on every push and pull request (`.github/workflows/ci.yml`).

## Backend (Firebase)

**How fresh the data is.** The app shows its saved copy at once and re-reads Firestore on every open, screen change and reconnect. Prayer times reach Firestore once a day (02:00), because [Masjidal's rules](https://help.masjidal.com/knowledge-base/prayer-times-api/) say to call once per day, never on app open, and block excessive calls.

The function and Firestore live in ISGL's Firebase project (`.firebaserc`).

1. Store the Masjidal key as a secret (never in a file that's committed):
   `cd functions && npx firebase functions:secrets:set MASJIDAL_SERVER_KEY`
2. Store the Khutbah sheet's CSV export URL as a secret. The repo is public and the sheet has other tabs, so the link stays out of the code:
   `cd functions && npx firebase functions:secrets:set KHUTBAH_SHEET_CSV_URL`
   The value has the form `https://docs.google.com/spreadsheets/d/<sheet id>/export?format=csv&gid=<schedule tab id>`, and the sheet must be shared as "anyone with the link can view". An empty value turns khateeb names off.
3. Store the mailbox the app sends email from, as its address, a space, then a Google app password (the account needs 2-Step Verification). Deploying fails without it:
   `cd functions && npx firebase functions:secrets:set MAIL_LOGIN`
4. Deploy the function only: `cd functions && npm run deploy`

> **Firestore rules:** the project is shared with other ISGL services. The Firestore database was created for this app (Dec 2026), and `firestore.rules` denies everything except public reads of `schedules` and `meta`. **Before any rules deploy, check the live rules in the Firebase console.** If another service has added rules, merge this file's `schedules` and `meta` blocks into them instead of overwriting.
>
> Test the rules locally with `cd functions && npm run test:rules` (needs Java 25+; the emulator runs on port 8085).

`functions/scripts/probe.sh` makes a single Masjidal request for inspecting the API. Masjidal blocks repeated calls, so use it sparingly.

## Web version

A web build is live at **https://isgl-prayer.web.app** (a separate Firebase Hosting site; the portal's site is untouched). Prayer reminders need the phone app.

```bash
npm run build:web     # static export to dist/
npm run deploy:web    # build, check its size, then deploy the site with its functions, including the callable ones
```

The prayer-times calendar feed is served at `https://isgl-prayer.web.app/api/prayer-times.ics`, with options in the query string (`p=fajr,dhuhr,asr,maghrib,isha,jumuah&at=iqamah&before=5&len=30`). It is built from Firestore only, never Masjidal, and the CDN caches each set of options for an hour.

## Builds

`eas.json` has three profiles: `development` (dev client, internal), `preview` (internal; APK on Android) and `production`.

```bash
npx eas-cli@latest build --profile preview --platform all
```

## Contributing

This is an open-source project, and students are especially welcome to learn from it and build on it. See [CONTRIBUTING.md](CONTRIBUTING.md). Privacy: [docs/privacy.md](docs/privacy.md).

## Contact

ISGL: [admin@masjidisgl.org](mailto:admin@masjidisgl.org) · (765) 233-2878 · [WhatsApp group](https://chat.whatsapp.com/JMx34hO6ULKJ9UBfGJNoxs) · [Facebook group](https://www.facebook.com/groups/isglmasjid) · [Instagram](https://www.instagram.com/isgllafayette/)

## License

[MIT](LICENSE) © 2026 Islamic Society of Greater Lafayette and contributors.
