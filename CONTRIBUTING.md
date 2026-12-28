# Contributing

Thank you for helping ISGL. Students and first-time contributors are welcome: this project is meant to be learned from and built on.

**New here?** You don't need any Firebase access to start. `npm install`, then `npm run web:demo` runs the app in your browser with a recorded month of real ISGL times. Run `npm test` to see the test suite, then pick an open issue or suggest an improvement.

## Ground rules

- **Never commit secrets.** The Masjidal key belongs in Secret Manager. For local probing use `functions/.secret.local`, which is gitignored. `.env.local` holds only the public Firebase web config.
- **Don't invent data.** Official Athan, Iqamah and Jumu'ah times come only from ISGL's Masjidal data. Anything the app computes must be labelled "calculated", and missing data must say so instead of guessing.
- **Don't hammer Masjidal.** It blocks repeated calls. Tests use the recorded fixtures in `functions/test/fixtures/`.

## Setup

Node 22+, then `npm install` (and `npm install` in `functions/` for backend work). See [docs/development.md](docs/development.md) for running the app, its settings and common errors, and [docs/architecture.md](docs/architecture.md) for how it works.

## Workflow

1. Branch from `main`.
2. Write a failing test first for logic changes (`src/domain`, view-models, `functions/src`). UI changes need behavioural tests with React Native Testing Library.
3. Before pushing:
   ```bash
   npm run typecheck && npm run lint && npm run format:check && npm test
   cd functions && npm run typecheck && npm test
   ```
4. Open a pull request. CI must pass.

## Conventions

- Routes live in `src/app/` only; everything else goes in `features/`, `domain/`, `data/` and so on.
- Install packages with `npx @expo/agent-cli install <pkg>` so versions match the Expo SDK.
- Native config goes in `app.json` and config plugins. `ios/` and `android/` are generated, so never edit them.
- Accessibility:
  - touch targets of 44 pt or more
  - every control labelled
  - state never shown by colour alone
  - Dynamic Type respected (capped at 1.6×)
  - new colour pairs added to the contrast test
