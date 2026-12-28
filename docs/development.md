# Development

For a first look, `npm install` and `npm run web:demo` are enough (see the [README](../README.md)). This page covers everything after that.

## Running the app

Use Node 22 or newer. With [nvm](https://github.com/nvm-sh/nvm), `nvm use` picks the right version from `.nvmrc`.

| To run                  | Command                | Needs                          |
| ----------------------- | ---------------------- | ------------------------------ |
| In a browser, demo data | `npm run web:demo`     | nothing                        |
| In a browser, live data | `npm run web`          | `.env.local`                   |
| On an iPhone simulator  | `npx expo run:ios`     | `.env.local`, a Mac with Xcode |
| On Android              | `npx expo run:android` | `.env.local`, Android Studio   |

The app uses native modules (MMKV and Skia), so it needs a **development build**. Expo Go can't run it. The `ios/` and `android/` folders are generated: change `app.json` instead.

## Settings

Make a file named `.env.local` in the main folder with these lines, and fill them in. The values come from the Firebase console (Project settings, Your apps) and are not secret. Git ignores the file.

```bash
EXPO_PUBLIC_FIREBASE_API_KEY=
EXPO_PUBLIC_FIREBASE_PROJECT_ID=
EXPO_PUBLIC_FIREBASE_APP_ID=
EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=
```

These are all the settings. The last three are only for development, so leave them out unless you need them.

| Name                               | What it is                                                                                        |
| ---------------------------------- | ------------------------------------------------------------------------------------------------- |
| `EXPO_PUBLIC_FIREBASE_API_KEY`     | Firebase web API key. Needed for live data.                                                       |
| `EXPO_PUBLIC_FIREBASE_PROJECT_ID`  | Firebase project. Needed for live data.                                                           |
| `EXPO_PUBLIC_FIREBASE_APP_ID`      | Firebase web app. Needed for live data.                                                           |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | Google sign-in on Android (Firebase console, Authentication, Google). iPhones sign in on the web. |
| `EXPO_PUBLIC_FIREBASE_EMULATORS`   | `1` uses the local emulators, in development builds and on localhost only.                        |
| `EXPO_PUBLIC_DEMO_SCHEDULE`        | `1` shows the recorded December 2026 times. Development only.                                     |
| `EXPO_PUBLIC_DEMO_WEATHER`         | Pretends it is, say, `snow:heavy`. Development only.                                              |

The server's secrets are not settings of the app: see [deploying.md](deploying.md#secrets).

## Commands

| Command                                 | What it does                                                              |
| --------------------------------------- | ------------------------------------------------------------------------- |
| `npm test`                              | App and shared tests. Add a path to run only some.                        |
| `npm run typecheck`, `lint`             | TypeScript and ESLint                                                     |
| `npm run format`                        | Formats everything with Prettier (`format:check` only looks)              |
| `npm run build:web`                     | Builds the website into `dist/` and checks its size                       |
| `npm --prefix functions test`           | Server tests                                                              |
| `npm --prefix functions run test:rules` | Firestore rules in the emulator. Needs Java 25 or newer.                  |
| `npm --prefix functions run test:fobs`  | The server functions end to end in the emulators. Needs Java 25 or newer. |

Run `npm install` in `functions/` once before the last three. The emulators hold invented people and never touch the real project.

`functions/scripts/probe.sh` makes one real Masjidal request to inspect the API. Masjidal blocks repeated calls, so use it sparingly; tests use recorded answers.

`node scripts/make-web-fonts.js` makes the smaller web fonts again. It is only needed if the fonts change.

## Adding things

- **A page:** a small file in `src/app/`, and the screen in `src/features/`.
- **A question on a form** (Nikah, housing and so on): edit `CASE_FORMS` in `shared/cases.ts`. The app and the server both follow it. Never give a stored key a new meaning.
- **A list for managers:** add an entry to `REGISTERS` in `shared/registers.ts`.
- **An icon:** add it to `src/ui/Icon.web.tsx`, and to the small icon font in `assets/fonts/`. A test fails if the font lacks it.
- **Something only the web needs:** put it in a file ending `.web.ts` or `.web.tsx` beside the normal one.
- **A package:** `npx @expo/agent-cli install <name>`, so its version suits the Expo SDK.

## When something goes wrong

| What you see                                          | Why, and what to do                                                                                                                                                      |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Seven "copy link" tests fail in `SettingsScreen.test` | Node is older than 22. Run `nvm use`.                                                                                                                                    |
| "Firebase CLI is incompatible with Node.js"           | The same: Node is older than 22.                                                                                                                                         |
| "Web bundle check failed"                             | Skia or Reanimated got into the web build, `public/canvaskit.wasm` is left over, or the first download grew too big. See [the web version](architecture.md#web-version). |
| "Prayer times could not be loaded"                    | `.env.local` is missing or incomplete. Restart after changing it.                                                                                                        |
| Old code still shows up                               | Restart with an empty cache: `npx expo start --clear`.                                                                                                                   |
