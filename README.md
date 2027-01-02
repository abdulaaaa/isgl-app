# ISGL

The app of the **Islamic Society of Greater Lafayette** (1022 1st Street, West Lafayette, IN): prayer times, calendar and masjid services for iOS, Android and the web, built with Expo.

**Open it: [isgl-prayer.web.app](https://isgl-prayer.web.app)**

<p>
  <img src="docs/images/today.jpg" width="230" alt="The Today page: a countdown to Dhuhr, the day's Athan and Iqamah times, and a drawing of the masjid" />
  <img src="docs/images/calendar.jpg" width="230" alt="The Calendar page with Gregorian and Hijri dates" />
  <img src="docs/images/services.jpg" width="230" alt="The Services page with requests, reports and ways to help" />
</p>

- [What it does](#what-it-does)
- [Try it in five minutes](#try-it-in-five-minutes)
- [How it fits together](#how-it-fits-together)
- [Find your way around](#find-your-way-around)
- [Checks](#checks)
- [Documentation](#documentation)
- [Contributing](#contributing)

## What it does

- **Today**: the current prayer period and a countdown to the next Athan or Iqamah, to the second, the day's five prayers on a rail that fills up to now, and the next Jumu'ah (tap it for the khateebs and topic). Sunrise, Duha, Islamic midnight and the last third of the night have a card of their own. All of it sits over a sky that follows the real sun and moon at the masjid. The page ends with a drawing of ISGL's own building that lights up after dark and gathers snow when it snows.
- **Month** (opened from Today or Calendar): the full timetable with Athan, Iqamah or both, Iqamah-change markers and Jumu'ah congregations.
- **Calendar**: Gregorian and Hijri month views with Islamic occasions, ISGL's own events, MSA events and Purdue dates.
- **Services**: report a maintenance issue, request a space or event, volunteer, and send feedback. Ask for a Nikah, a Janazah, temporary housing, a reimbursement or an announcement, or join the email list. Ask for a key fob or visitor access, see where a request stands, and report a lost fob. Find links for giving, Sunday School dates, documents, the magazine and announcements. Managers answer requests and keep track of fobs, and leads keep the information up to date. Key fobs, visits and spaces need a Google sign-in; the rest doesn't. Managers also keep private lists there: parking, housing, repairs and staff links.
- **Settings**: text size, colours (auto / light / dark), prayer reminders (Athan and/or Iqamah per prayer, up to an hour before), alerts when times change, Duha offset, night convention, Hijri adjustment.
- **Add to your calendar**: subscribe in Google, Apple or Outlook Calendar to a live feed of ISGL's times. The calendar updates itself when a time changes, so there's nothing to copy each month.
- Works offline from the last saved schedule, and says so when the data is old.

Official times come from ISGL's Masjidal account. The app never substitutes a calculated time for an official Athan or Iqamah. Values the app calculates itself (Duha, Islamic midnight, last third, Hijri dates when the masjid gives none or you adjust them) are labelled "calculated".

Khateeb names for each Jumu'ah come from ISGL's Khutbah schedule Google Sheet. Each Jumu'ah uses the sheet's column of the same name ("1st Jumu'ah", "2nd Jumu'ah"), and an empty cell shows "Unknown". A "Khutbah Topic" shows under both; without one the app doesn't mention a topic. Opening the app re-reads the sheet (at most once a minute for everyone together), so a sheet edit shows up within a minute or two. The prayer-time sync reads it too.

A time changed in Masjidal for today or tomorrow reaches the app at the next sync: 3 AM, 7 AM, 11 AM, 2 PM, 5 PM or 8 PM. Changes to later days arrive with the 3 AM one.

## Try it in five minutes

You need [Node 22 or newer](https://nodejs.org) and nothing else: no Firebase account, no keys.

```bash
git clone https://github.com/abdulaaaa/isgl-app.git
cd isgl-app
npm install
npm run web:demo
```

This opens the app in your browser with ISGL's real times for December 2026, recorded once. At any other time of year it shows the matching weekday in that month. Other months say they aren't published. Services that need ISGL's server don't work in the demo.

To run it on a phone or with live data, see [docs/development.md](docs/development.md).

## How it fits together

```
Masjidal API ─(6×/day, secret key)──▶ Cloud Function ──▶ Firestore  schedules/{YYYY-MM}, meta/sync
Khutbah sheet ─(6×/day + on open)──▶       │ (khateeb names added to Friday congregations)
                                                              │ public read, no client writes
                                                              ▼
                                                  App (persisted cache, works offline)
```

The Masjidal key never ships in the app. See [docs/architecture.md](docs/architecture.md).

## Find your way around

| Folder       | What is in it                                                                                        |
| ------------ | ---------------------------------------------------------------------------------------------------- |
| `src/app/`   | One small file per page (Expo Router). The screens themselves are in `src/features/`.                |
| `src/`       | The rest of the app: screens, prayer-time logic, data, reminders and design.                         |
| `shared/`    | Rules used by both the app and the server: record shapes, form questions, who may do what.           |
| `functions/` | The server (Firebase Cloud Functions): the prayer-time sync, the calendar feed and all the services. |
| `scripts/`   | Helpers for the web build.                                                                           |
| `public/`    | The web page the app starts in.                                                                      |
| `assets/`    | Logos, icons and fonts.                                                                              |
| `docs/`      | Documentation.                                                                                       |

Good first files to read: `src/features/today/TodayScreen.tsx` for a screen, `src/domain/countdown.ts` for the logic behind it, and `src/ui/skyline/drawing.ts` for the masjid drawing.

## Checks

```bash
npm run typecheck && npm run lint && npm run format:check && npm test    # app
cd functions && npm install && npm run typecheck && npm test             # server
```

GitHub runs the same on every push and pull request, plus the web build with its size limit and tests against the Firebase emulators.

## Documentation

| Read this                                    | For                                                       |
| -------------------------------------------- | --------------------------------------------------------- |
| [docs/development.md](docs/development.md)   | Running the app, settings, commands, tests, common errors |
| [docs/architecture.md](docs/architecture.md) | How every part works, and why                             |
| [docs/deploying.md](docs/deploying.md)       | Putting the website and server live, and undoing it       |
| [docs/api-notes.md](docs/api-notes.md)       | What the Masjidal API really returns                      |
| [docs/privacy.md](docs/privacy.md)           | What is stored about people, and who can see it           |
| [CONTRIBUTING.md](CONTRIBUTING.md)           | Ground rules and workflow                                 |

## Contributing

This is an open-source project, and students are especially welcome to learn from it and build on it. Start with [CONTRIBUTING.md](CONTRIBUTING.md).

## Contact

ISGL: [admin@masjidisgl.org](mailto:admin@masjidisgl.org) · (765) 233-2878 · [WhatsApp group](https://chat.whatsapp.com/JMx34hO6ULKJ9UBfGJNoxs) · [Facebook group](https://www.facebook.com/groups/isglmasjid) · [Instagram](https://www.instagram.com/isgllafayette/)

## License

[MIT](LICENSE) © 2026 Islamic Society of Greater Lafayette and contributors.
