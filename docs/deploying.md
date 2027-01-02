# Deploying

**Merging to `main` puts nothing live.** Each part is deployed by hand, by someone with access to ISGL's Firebase project (named in `.firebaserc`). Use Node 22 or newer, and sign in once with `npx --prefix functions firebase login`.

## The website

Live at **https://isgl-prayer.web.app**, a separate site from ISGL's older portal.

Before you start:

1. Be on an up-to-date `main` with nothing uncommitted, and with its checks passing on GitHub.
2. Have a complete `.env.local`. A site built without it can't be relied on to load prayer times, and nobody can sign in.
3. Run `npm install` here and in `functions/`.

Both commands below check the first two for you and stop if something is missing (`scripts/check-deploy.js`). Afterwards they look at the live site and say whether it opens, is the new version, and has this month's times (`npm run check:live` does the same at any time).

Then, if only the app changed:

```bash
npm run deploy:site
```

If anything in `functions/` or `shared/` changed too, this builds and deploys the site together with the functions it uses:

```bash
npm run deploy:web
```

It leaves out `syncMasjidal`, the prayer-time sync. Deploy that as described below.

Afterwards, open the site too, and check that Today shows times and that each tab opens. Try signing in after a change to `firebase.json`.

**While testing**, use `npm run web:demo` or the emulators, not the live site. Nothing they load counts towards Firebase's download allowance.

**To undo it:** Firebase console, Hosting, `isgl-prayer`, Release history, then "Roll back" on the release before. This restores the site only, not the functions.

## The server

```bash
cd functions && npm run deploy     # every function, including the prayer-time sync
```

The Firebase project is shared with other ISGL services. If this asks whether to delete functions that aren't in this repo, answer **No**.

### Secrets

These are kept in Google Secret Manager and never in a file that is committed.

| Secret                  | What it is                                                                                                                                                                                                                                                                     |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `MASJIDAL_SERVER_KEY`   | The key for ISGL's Masjidal account                                                                                                                                                                                                                                            |
| `KHUTBAH_SHEET_CSV_URL` | `https://docs.google.com/spreadsheets/d/<sheet id>/export?format=csv&gid=<tab id>`. The sheet must be shared as "anyone with the link can view". This repo is public and the sheet has other tabs, so the link is treated as a secret. An empty value turns khateeb names off. |

```bash
cd functions && npx firebase functions:secrets:set MASJIDAL_SERVER_KEY
```

Deploy the functions again after changing one.

### When the prayer-time sync fails

Leads get an email when prayer times haven't updated for two nights, when next month's are still missing as the month ends, or when Masjidal sends a day whose times are blank or out of order. Such a day is left out, and the times already stored for it stay. They are also told about rows in the khutbah sheet that aren't on a Friday. Each kind of email comes at most once every three days.

If the log says a run "waits for tonight", Masjidal refused an earlier request. The daytime runs start again by themselves after a 3 AM run works. If it keeps happening, make `SYNC_SCHEDULE` in `functions/src/syncRun.ts` less frequent, or ask Masjidal to allow more calls.

### Firestore rules

The Firebase project is shared with other ISGL services. `firestore.rules` lets anyone read one month of `schedules` at a time and three documents in `meta` (`sync`, `content` and `events`), and denies everything else.

**Before deploying rules, look at the live ones in the Firebase console.** If another service has added rules, merge this file's `schedules` and `meta` blocks into them instead of replacing them. Test first with `npm --prefix functions run test:rules`.

## The phone apps

They are built with Expo's build service. A website deploy does not change them.

```bash
npx eas-cli@latest build --profile preview --platform all
```

| Profile       | For                                              |
| ------------- | ------------------------------------------------ |
| `development` | Working on the app                               |
| `preview`     | Testers. On Android it makes an installable APK. |
| `production`  | The app stores                                   |

Try a build on a real iPhone and Android phone before releasing it.
