# Architecture

## Data flow

1. **`functions/src/index.ts` (`syncMasjidal`)** runs six times a day, at 3 AM, 7 AM, 11 AM, 2 PM, 5 PM and 8 PM masjid time (`syncRun.ts`). Each run makes **one** Masjidal request (`GET /timings`) with the key from Secret Manager (`MASJIDAL_SERVER_KEY`). The daytime runs ask for today and tomorrow only, because Masjidal asks for small ranges and blocks calls that come too often. If it refuses a request (HTTP 4xx), `meta/masjidal` puts the daytime runs on hold until a 3 AM run works again. The rest of this paragraph is about the 3 AM run. Its range covers today to the end of the month, and never crosses into another month. When the current month isn't stored yet, the range starts on the 1st. In the last 7 days, every other night asks for the whole next month instead, until it is stored; if that fails, the nights between still update the current month. Before those last 7 days, the nights of the 7th, 14th and 21st ask for the first of the next three months that isn't stored yet. Only its Athan times are kept (`athanOnly`), because ISGL may still change the Iqamah; the whole month replaces it in the last 7 days.
2. **`normalize.ts`** converts the response into `shared/schema.ts` documents:
   - times as `HH:mm` wall-clock strings
   - "N/A" becomes `null`
   - Jumu'ah congregations only on Fridays
   - Hijri dates kept as the masjid gives them
3. **`khateebs.ts`** fetches the Khutbah schedule sheet's CSV export (URL in the `KHUTBAH_SHEET_CSV_URL` secret), once per run:
   - Columns are found by header text: the last row containing "1st Jumu'ah" and "2nd Jumu'ah" (or, if there is none, the older "First Khutbah" and "Second Khutbah"), plus a "Topic" column in that row.
   - Dates are `M/D/YYYY` or `M/D/YY`; only Fridays are kept, and a repeated date takes the later row.
   - `sync.ts` sets `khateeb` on each Friday congregation by order (1st, 2nd, later ones get null). A Friday with no row gets null, which the app shows as "Unknown". The topic goes on every congregation that day, and the field is left out when the sheet has none.
   - If the fetch or parse fails, a warning is logged, stored names are kept, and prayer times sync as usual.
4. **`sync.ts`** merges the result into `schedules/{YYYY-MM}` and `meta/sync` in a single transaction, with a content hash so unchanged months aren't rewritten. `retryCount` is 0, so a failure never turns into repeated API calls.
5. **`khateebRefresh.ts` (`refreshKhateebs`, served at `/api/refresh.json`)** runs when someone opens the app. It re-reads only the Khutbah sheet, at most once per 60 s across all users (a slot claimed in `meta/khateebs`), and updates the current and next month if a name or topic changed. It never calls Masjidal. If it overlaps the prayer-time sync, the newer sheet read wins.
6. **`prayerCalendar.ts` (`prayerCalendar`, served at `/api/prayer-times.ics`)** turns the stored months (last, this and next) into an iCalendar feed that people subscribe to from their calendar app. The builder, `src/domain/calendarFeed.ts`, is shared with the app, which uses it to make the subscription links. Event UIDs are stable (`<date>-<prayer>@isgl-prayer.web.app`), so when ISGL changes a time the subscribed event moves instead of being duplicated. It reads Firestore only and is cached by the CDN for an hour; with nothing stored it answers 503 so calendars keep their last copy.
7. **The app** reads those documents: the saved copy shows at once, then `meta/sync`, a small list of versions, is re-read on mount, foreground, tab focus and reconnect (at most every 5 minutes), and a month is downloaded again only if its version changed. A failed re-read keeps what is on screen. `firestore.rules` makes them public-read; clients can't write.

Masjidal's raw fields are documented in [api-notes.md](api-notes.md).

## App layers (`src/`)

| Layer            | What it holds                                                                                                                                                                       |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app/`           | Expo Router routes only (tabs: Today, Calendar, Services, Settings; plus `month`, `day/[date]`, `access/` and `display`; `jumuah` only sends old links to Today).                   |
| `features/`      | Screens and their pure view-models. `access` is what members see under Services; `access-admin`, `services-admin`, `info-admin` and `lists` are for managers.                       |
| `domain/`        | Pure logic with no React: time zones (`time.ts`), countdown, calculated times, Hijri and occasions, sky state, weather, how busy the masjid is (`crowd.ts`), and the calendar feed. |
| `data/`          | Firestore source, TanStack Query with a persisted cache (MMKV), `useMonthSchedule` / `useDaySchedule`, and the callable functions' queries.                                         |
| `hooks/`         | The clock, sky, weather and events as React hooks.                                                                                                                                  |
| `auth/`          | Google sign-in and calls to the callable functions. Firebase Auth loads only when the Services tab needs it.                                                                        |
| `notifications/` | Planner (pure), scheduler (only touches its own requests), permission, background top-up, and the sync hook that replans.                                                           |
| `state/`         | Zustand settings persisted to MMKV, validated with zod and migrated by version.                                                                                                     |
| `config/`        | Facts about the masjid (address, coordinates, time zone) and Purdue's academic dates.                                                                                               |
| `ui/`            | Theme tokens, light, dark and 11 sky palettes (WCAG AA checked in tests), form fields, the sky, and `skyline/`: ISGL's building at the end of Today.                                |

A file ending in `.web.ts` or `.web.tsx` replaces the one beside it on the web.

## Key fobs and visitor access

`shared/fobs.ts` holds the record shapes, the allowed status changes and the actions the app can send. `shared/fobReplies.ts` holds what the server answers.

- **Two callable functions** do everything: `fobMember` for a person's own requests and `fobAdmin` for managers. Each checks the caller's token and validates the action. The app never reads or writes the fob collections; `firestore.rules` denies them to every client.
- **Managers** are checked on every admin call. Each looks after one or more areas (key fobs, maintenance, spaces, volunteers, feedback), and every action needs its area; a lead has all of them. The app's own list (`fobManagers`, by email) decides first; the portal's access list only decides for people the app's list has never named. Leads add and remove managers on the Managers page, and a portal Super Admin counts as a lead. Changes take effect at once. Nobody can change their own access, so a lead always remains.
- **Collections:** `fobRequests` (one per request), `fobs` (one per fob number, which is what stops a number being given out twice), `fobEvents` (append-only history), `fobBlocks` and `fobState`.
- **Portal records** are read from the Realtime Database and copied into Firestore when someone opens the Services tab: at most once an hour for members, every 15 minutes for managers, and at once when a manager presses Refresh. Once someone changes a record in the app, the copy leaves it alone. The app never writes to portal records.
- **Emails** go into the queue that the portal's script sends from. The app can't tell whether one was delivered, so it never says so.
- **The door system isn't connected.** Marking a fob lost or revoked doesn't switch it off. The record stays flagged until a manager confirms they removed the number at the door.
- **Visitor PIN:** the server returns today's PIN only for a visit that covers today and is approved, or for a same-day visit within the limits. The app holds it in memory while it is on screen.

## Service requests

Maintenance reports, space and event requests, offers to volunteer, and Friday and general feedback. `shared/services.ts` holds the shapes, choices and status changes, and `shared/serviceReplies.ts` the answers. The server side is `functions/src/services/`.

- **Two callable functions**: `serviceMember` (send, see your own, cancel a space) and `serviceAdmin`. A space request needs a verified sign-in; everything else can be sent signed out. Feedback is stored without a name, email or account unless the person chooses to share them, even when they are signed in.
- **Collections**, all closed to clients: `serviceRequests`, `servicePhotos`, `serviceEvents` (history; only its notes are ever cleared, when the person's details are), `spaceDays` and `serviceLimits`.
- **Double booking:** approving a space reads and writes `spaceDays/{date}` in the same transaction as the request, so of two approvals at once the second sees the first and is refused. Bookings in the older portal are read just before. That read can't be part of the transaction, so a booking made in the portal at the same moment isn't caught. If the portal can't be read, the manager has to say they checked it, and the history records that.
- **Spam limits** (`limits.ts`): 10 an hour from one network and 100 a day in total when signed out, with separate allowances for Janazah and safety concerns, so that nothing else can use them up; 20 photos a day signed out; 10 a day per account when signed in; 5 space requests waiting at once; 5 fob or visit requests a day per account. Sending the same form again after a lost connection stores it once. Addresses and accounts are stored only as hashes with a salt that changes daily, and expired counters are deleted as new requests arrive.
- **Photos** are shrunk to a JPEG of at most 700 KB on the device. The server copies only the parts needed to draw the picture, which drops the location, the date and anything hidden after it. Only maintenance managers can open one. A repair's photo is deleted 90 days after the repair is finished; receipts stay until a manager removes them.
- **Emails** use the same queue as key fobs. Managers of the area get a notice that names nobody, at most 20 a day per area and then one an hour. Janazah and safety concerns are counted apart. A typed email address isn't proof of who owns it, so for those the manager decides each time whether to write.
- **Deleting an account** clears these requests in batches of 100, then the sign-in last, so a failure part way can be tried again.

### Forms made of questions

Nikah, Janazah, temporary housing, reimbursements, announcement requests and the email list share one record shape. `CASE_FORMS` in `shared/cases.ts` lists their questions: the server checks answers against it, the app draws the form from it, and managers read the answers with its labels. To change a form, change the list; a stored key must never change its meaning.

- **Private areas:** `ceremonies`, `housing`, `accounting` and `media` are given out only by a lead in this app. No portal permission opens them, except that a Super Admin there is a lead here.
- **Sign-in** is needed for reimbursements and announcements only.
- **`erase`** removes the personal details of a finished request, for ones sent signed out, which no account deletion would reach. It works on anything finished except a space booking.
- **No identity documents** are taken: there is no private file storage yet. A receipt photo uses the same path as a maintenance photo.

### Events

- **`meta/events`** is the public list: approved bookings that are events and whose owner agreed to have them listed, plus events managers add themselves. It holds the name, group, place, day and time, never who asked. The Calendar and `/display`, the page for the screen in the building, read it straight from Firestore.
- It changes in the same transaction as the booking (`functions/src/services/listing.ts`), so cancelling an event or deleting the account behind it takes it off the list at once. Events more than a month old drop off at the next change.
- An event a manager adds is a space request that starts as approved, so it goes through the same check for double booking.
- **Booking calendar:** the `bookings` action gives managers of spaces a month of the app's bookings and the older portal's.

## Lists managers keep

Allowed vehicles, parking violations, rooms, stays, repairs and staff links. `REGISTERS` in `shared/registers.ts` describes each one: who keeps it and its fields. The server checks records against it (`functions/src/registers/`) and the app draws the lists and forms from it (`src/features/lists/`), so a new list is mostly a new entry there.

- **`registerAdmin`** (`list`, `save`, `remove`) checks the manager's area on every call. Every manager may read staff links and only leads change them. `parking`, like the other private areas, is given out only by a lead in this app.
- **Collections**, closed to clients: `registers/{register}/records` and `registerEvents`, which says who changed which list and when, never what it held. Removing a record deletes it.
- **Versions:** a change names the version it was made from, so two managers can't overwrite each other unseen. New ids are chosen by the app, so sending again after a lost reply can't add twice.
- **One vehicle, one record:** a vehicle's id is its state and plate. They can't be edited, only removed and added again.
- **Rooms:** saving a stay reads the room's other stays and writes to the room in one transaction, so two saves at once can't both take it. Someone may arrive on the day another leaves. A room that has stays can't be removed.
- A list sends its 2,000 most recently changed records and says so when there are more.
- **The older portal's lists** are copied when a manager who may see a list opens it, at most once a minute per list (`portalCopy.ts`). The portal is only read. Later changes there keep arriving until someone changes the record here; from then on the app's version stays. A record removed here never comes back. Rows that wouldn't pass the app's own checks are left out and the list says how many. `registerCopies` remembers what was copied as hashes.
- New stays are checked only against stays that haven't ended, because the portal's history has some that overlap.

## Information from the masjid

Giving links, Sunday School, documents, the magazine, announcements and the team page. The rules are in `shared/content.ts`, the function in `functions/src/content/`, the pages in `src/features/info/` and `src/features/info-admin/`.

The Sunday School dates do more than show on their page. Each Sunday inside a term is on the calendar, and the 3 AM sync stores its Dhuhr iqamah as 2:10 PM if it would be before 2:00 PM, marked `dhuhrForSchool` so every screen, reminder and calendar feed can say why (`shared/school.ts`). A date changed by a lead reaches the calendar at once and the iqamah after the next sync that covers that day.

- **`meta/content`** is the published copy. Everyone reads it straight from Firestore, one read when the app opens, and it is kept for offline use. Until a lead first saves something it doesn't exist, and the app shows `DEFAULT_CONTENT`.
- **`content/current`** is what leads edit, with what is hidden. It is closed to clients, like `contentEvents`, the record of who changed what.
- **`contentAdmin`** (`read`, `save`) is for leads only. A save replaces one section and writes all three in one transaction. It names the version it was edited from, so two leads can't overwrite each other unseen.
- `published()` alone decides what goes out. An announcement whose last day has passed is hidden by the app at once and leaves the published copy at the next save. One with a later first day is already in the published copy, so it isn't secret.
- Links must be plain `https`. The Give page waits for the current links rather than showing older ones, because they take money.
- Documents and magazine issues are links to files kept elsewhere, such as Google Drive. There is no file storage.
- The history keeps no copy of the team section, so removing a person really removes them.

## Time handling

- Times are stored as local wall-clock `HH:mm` and resolved per day into instants in `America/Indiana/Indianapolis`.
- In a DST spring-forward gap the time shifts forward. In a fall-back overlap it takes the earlier instant.
- Countdowns are computed from instants each second, never by decrementing a timer, so they stay correct after sleep or backgrounding.

## Calculated values

- **Duha** is sunrise + offset (default 20 min, 10 to 30 in Settings).
- **Islamic midnight** and **the last third** use Maghrib to Fajr by default; Sunset to Sunrise is an option.
- **Hijri** uses Umm al-Qura with an adjustment of −2 to +2 days. The masjid's own Hijri date is the starting point where it publishes one, our calculation otherwise. The adjustment moves both, on every screen; an adjusted date is labelled "calculated".

All of these are labelled "calculated" in the UI.

## Offline and staleness

The query cache is persisted, and gc is set to Infinity for schedules. If data comes from the cache, the device is offline, or the last sync is over 36 h old, screens show "Showing saved times · updated …". A month that isn't published shows a message, never invented times. One with only its Athan times says that the Iqamah times aren't out yet, and stays out of the calendar feed.

## Notifications

The planner builds up to 60 reminders ahead, plus a "keep reminders coming" notice after the last one. Replanning happens:

- on launch
- on foreground
- when settings or schedule data change
- from a background task about every 12 h

If no schedule data is available, existing reminders are kept rather than replaced. Permission is requested only from the Settings toggle.

Time changes (`src/notifications/timeChanges.ts`, on by default, "When times change" in Settings):

- **Heads-up:** at 8 PM the evening before an Iqamah moves, or a Jumu'ah time differs from the Friday before, a scheduled notification says what changes ("Fajr Iqamah 7:05 AM → 7:15 AM"). It is planned like any reminder, so it arrives with the app closed.
- **Revision:** the app keeps the upcoming Iqamah and Jumu'ah times it last saw (MMKV, `notifications.timesSeen`). When a fresh read shows ISGL edited one, it shows one notification right away. The first run only records.
- Shifts under 5 minutes are ignored (`src/domain/timeShift.ts`): Maghrib's Iqamah follows sunset and moves a minute most days.

`src/notifications/foreground.ts` sets the notification handler, so a reminder that fires while the app is open is still shown.

## The masjid and campus drawing

The drawing in `src/ui/skyline/` is SVG text, so phones and the web show the same picture.

![The Today page on a wide screen, with the masjid and the campus around it](images/wide.jpg)

| File                                                 | What it does                                                          |
| ---------------------------------------------------- | --------------------------------------------------------------------- |
| `drawing.ts`                                         | Puts the layers together; draws the ground, the gazebo and the street |
| `masjid.ts`                                          | The masjid                                                            |
| `campus.ts`                                          | Honors College, Windsor, Mackey and the other neighbours              |
| `cars.ts`                                            | The parked cars, and where they park                                  |
| `colors.ts`                                          | The colours by day, at golden hour and at night                       |
| `brush.ts`                                           | The shapes all of these are made of                                   |
| `motion.ts`, `SkylineScroll.tsx`, `SkylineImage.tsx` | Movement, and showing it on screen                                    |

- **Layers:** five still pictures, back to front: the far campus, the masjid, the trees behind, the gazebo and street, and the tree in front. The far campus rises a little as it scrolls into view (not in Safari, which then drew it in front of the masjid), and the tree layers sway. On the web that is CSS (`SkylineImage.web.tsx`); on phones it is Reanimated and Skia, and only the small tree layers are redrawn, only while they are in sight. Everything stays still when reduce motion is on.
- **Places:** compass directions come from OpenStreetMap. The comment at the top of `drawing.ts` says what was moved to fit.
- **Cars:** the green RAV4 is always in the first spot beside the masjid. For everyone else `park()` picks new places every time the app is opened from two spots facing the masjid, two side-on behind each other and a slanted row beside it, plus the street, and never blocks the two ways in or their yellow curbs. How many are there follows the prayer times (`crowdAt()` in `src/domain/crowd.ts`): most at Maghrib, Isha and Jumu'ah, some at Dhuhr and Asr, very few at Fajr, and almost none at night. The code ships to everyone, so it holds shapes and colours only: never a plate, a model or a name.

## Web version

The first download is kept small so the page opens quickly on a slow phone.

1. `public/index.html` shows a logo until the app is ready. `scripts/preload-web.js` lists the fonts and the first page's scripts there, so they download alongside the main scripts. It also adds a small script that asks Firestore for this month's and next month's times at once; `src/data/earlySchedule.web.ts` hands the answers to the app's first read, which checks them as usual and asks again if anything is wrong.
2. The sky is drawn on a plain browser canvas (`src/ui/sky/Sky.web.tsx`, `skyCanvas.ts` and `paintSky.ts`), over a CSS gradient in the same colours. Phones draw it with Skia (`Sky.tsx`). Both take what to show from `look.ts` and the shapes from `shapes.ts`, so change those rather than one renderer.
3. Skia and Reanimated are not used on the web at all; they would add about 2.7 MB. Movements there use CSS, and swiping between the tabs uses the browser's own scrolling: every part in `src/ui/motion` and `src/ui/pager` has a `.web.tsx` twin, and so has `DigitColumn`.

`metro.config.js` leaves out code the web never runs, such as phone notifications.

`scripts/check-web-bundle.js` fails the web build if Skia or Reanimated returns, or if the first download grows too big. The web uses smaller copies of the fonts, made by `scripts/make-web-fonts.js`, and a small icon font with only the icons it needs (`src/ui/Icon.web.tsx`).

`src/data/demoSource.ts` is a source for development only, fed by recorded times. `demoClock.ts` beside it keeps the demo inside the recorded month.
