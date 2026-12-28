# Deploying

**Merging to `main` puts nothing live.** Each part is deployed by hand, by someone with access to ISGL's Firebase project (named in `.firebaserc`). Use Node 22 or newer, and sign in once with `npx --prefix functions firebase login`.

## The website

Live at **https://isgl-prayer.web.app**, a separate site from ISGL's older portal.

Before you start:

1. Be on an up-to-date `main` with nothing uncommitted, and with its checks passing on GitHub.
2. Have a complete `.env.local`. A site built without it can't load any prayer times.
3. Run `npm install` here and in `functions/`.

Then, if only the app changed:

```bash
npm run build:web
npx --prefix functions firebase deploy --only hosting --project isgl-community-portal
```

If anything in `functions/` or `shared/` changed too, this builds and deploys the site together with the functions it uses:

```bash
npm run deploy:web
```

It leaves out `syncMasjidal`, the nightly sync. Deploy that as described below.

Afterwards, open the site and check that Today shows times and that each tab opens.

**To undo it:** Firebase console, Hosting, `isgl-prayer`, Release history, then "Roll back" on the release before. This restores the site only, not the functions.

## The server

```bash
cd functions && npm run deploy     # every function, including the nightly sync
```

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

### Firestore rules

The Firebase project is shared with other ISGL services. `firestore.rules` lets anyone read `schedules` and `meta`, and denies everything else.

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
