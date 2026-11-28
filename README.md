**English** · [Português](README.pt-BR.md)

# Gym Flow

A local-first workout app for phone and web: run your workouts, keep a full history,
track body measurements, manage an exercise library, back up your data and ship it as
an Android app with Capacitor. No backend, no account: everything stays on the device.

> The app UI is currently in Portuguese.

## Features

- Create and organize workout plans by weekday.
- Run a workout with an exercise checklist, sets, rest timers and time controls.
- Save a full workout history with a summary (duration, completed exercises and an
  estimated calorie count).
- Share a summary image of a workout or of your history.
- Log body measurements and track progress over time.
- Manage an exercise library (ships with a preloaded base).
- Export and import local JSON backups (merge or replace).
- Run as a PWA in the browser.
- Run as a native Android app via Capacitor.

## Tech stack

- React 19 + TypeScript
- Vite 8
- React Router DOM
- Dexie (IndexedDB)
- PWA with `vite-plugin-pwa`
- Capacitor 8 (Android)

## Prerequisites

- Node.js (current LTS recommended)
- npm (bundled with Node)
- Git

For Android (optional):

- Android Studio
- Android SDK configured
- A JDK compatible with your Gradle / Android Studio version

## Getting started

```bash
npm install
npm run dev
```

Open the URL shown in the terminal (usually `http://localhost:5173`).

## npm scripts

| Script | What it does |
|---|---|
| `npm run dev` | Starts the Vite dev server with hot reload |
| `npm run build` | Type-checks and builds the production bundle into `dist/` |
| `npm run preview` | Serves the production build locally |
| `npm run lint` | Runs ESLint |
| `npm run android:sync` | Builds the web app and syncs it into the Android project |
| `npm run android:open` | Opens the Android project in Android Studio |
| `npm run android:apk:debug` | Builds a debug APK locally (Windows, uses `gradlew.bat`) |

## Running on Android

```bash
npm install
npm run android:sync
npm run android:open
```

Then run it on an emulator or a device from Android Studio.

## Data and persistence

- All data is stored locally in IndexedDB via Dexie.
- Persisted data includes profile, plans, days, exercises, history, measurements,
  library and settings.
- The active workout session is also persisted locally, so it can be recovered.

## Backup and import

From the settings screen:

- **Export JSON**: creates a full backup of the local data.
- **Import and merge**: adds or updates data without wiping everything.
- **Import and replace**: clears local data and restores it from the file.

On Android, sharing and exporting use native plugins (Filesystem and Share).
An example plan to import is included: [`import-treino-fullbody-corrida.json`](import-treino-fullbody-corrida.json).

## Notifications, sound and vibration

- The app can request notification permission.
- Workout alerts can use sound and vibration according to user settings.
- On Android, native Capacitor APIs are used when available.

## PWA

The project is configured as a PWA and registers its service worker automatically:

- App manifest configured.
- Automatic service worker updates.
- Installable in compatible browsers.

## Project structure

```text
src/
  components/
  contexts/
  data/
  db/
  hooks/
  pages/
  services/
  types/
  utils/
android/
public/
```

## Notes

- The app does not need a backend for its core features.
- Since data is local, export a JSON backup regularly.
- To publish to an app store, configure Android release signing and the final app
  metadata.

## License

Distributed under the [MIT License](LICENSE).
