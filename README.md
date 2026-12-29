# RepLog

**RepLog** is a local-first, offline strength-training tracker built with Expo and React Native. It helps you log workouts, follow templates, review progress with detailed charts, back up your data locally, and stay motivated without accounts, ads, or a backend.

> RepLog celebrates showing up, not just lifting heavier.

## Features

- **Active workout logging**
  - Start or resume a workout, add exercises, and log sets with weight, reps, or timed holds.
  - Rest timer, exercise notes, set duplication, reordering, and workout notes.
  - Discard unfinished workouts or save completed sessions to history.

- **Exercise library**
  - Built-in starter exercises with weighted, reps, and timed tracking modes.
  - Create custom exercises, favorite exercises, filter by muscle group, and archive entries.

- **Workout templates**
  - Build reusable workout plans with planned sets, target reps, and target weights.
  - Start a workout directly from a template.

- **History & progress**
  - Browse completed workouts and review saved session details.
  - Deep workout analysis with pure React Native charts for volume, reps, time, and personal records.
  - Exercise-level progress tracking and training goals.

- **Motivation & encouragement**
  - Curated library of 56 messages across 7 categories: Discipline, Consistency, Mental well-being, Appreciation, Confidence, Recovery, and Encouragement.
  - Post-workout appreciation modal shown once after a workout is saved, with available session stats.
  - Optional local motivational notifications with app-managed reminder times, frequency, and Android notification channel.
  - Users simply turn daily motivation on or off; RepLog chooses when to send reminders.
  - Skips reminders on days with a saved workout and avoids repeating recent messages.
  - All preferences and message history are stored locally in SQLite.

- **Local data & backups**
  - Everything is stored on-device using SQLite and AsyncStorage.
  - Export and import JSON backups for training data, templates, goals, and core preferences.

- **Customizable settings**
  - kg/lb display preference, default rest interval, daily motivation toggle, workout appreciation toggle, and notification permission controls.

## Tech Stack

- **Expo SDK 58** / **React Native 0.88** / **React 19**
- **expo-sqlite** for the local relational database
- **expo-notifications** for local scheduled notifications
- **@react-native-async-storage/async-storage** for lightweight app preferences
- **expo-file-system**, **expo-document-picker**, **expo-sharing** for local backup export/import
- **react-native-safe-area-context** and **@expo/vector-icons**
- Pure React Native chart components (no native chart dependency)

## Getting Started

### Prerequisites

- Node.js and npm
- EAS CLI (`npm install -g eas-cli`) and an Expo account
- Expo Go for quick UI testing (notifications are not testable in Expo Go)
- Android Studio / Xcode for local native builds and simulators (optional)

### Install

```bash
npm install
```

### Run

```bash
npm start        # Start Expo dev server
npm run android  # Run on Android
npm run ios      # Run on iOS
npm run web      # Run in the browser
```

### Building a Test Build (EAS)

`expo-notifications` includes native code and an Expo config plugin, so it cannot be tested in Expo Go. Build a new native binary with EAS:

```bash
# Android test APK (internal distribution, "preview" profile)
eas build --platform android --profile preview

# iOS test build (requires the device to be registered with EAS)
eas build --platform ios --profile preview
```

Build profiles are defined in `eas.json`:

- `preview`: internal distribution with an Android APK, used for device testing.
- `production`: release build profile.

Important notes:

- The existing preview APK (built before `expo-notifications` was added) cannot be used to test notifications. Create a **new native build**; an over-the-air update against an older binary without the native module will not work.
- Commit or save your changes before building so the build includes the latest code and schema migration v6.
- Notifications are local device notifications only; no push server or account is required.
- Web builds work for the core tracker, but local notifications are unavailable on web.
- The project does not include an automated test script; use `npx expo export --platform android` or `web` for bundle checks.

### Testing Notifications on a Device

After installing the new build:

1. Open **Settings → Motivation & Notifications** and enable daily motivation, allowing notification permission when prompted.
2. Confirm the schedule preview, active reminder count, and recent history appear.
3. Confirm reminders are scheduled automatically by the app; refresh the schedule and background the app to verify delivery.
4. Save a workout and confirm the appreciation modal appears once and uses the saved session stats.
5. Save a workout earlier in the day and confirm that day's remaining reminders are skipped.
6. Revoke notification permission in system settings and confirm the app stays usable and shows permission guidance.

## Project Structure

```text
App.js                          App entry, database startup, notification sync
app.json                        Expo configuration and plugins
index.js                        Expo entry point
src/
  components/
    AppShell.js                 Navigation shell and keyboard-aware scrolling
    Button.js                   Shared button component
    Charts.js                   Pure React Native chart components
    MotivationSettingsSection.js Motivation & notifications settings UI
    OverflowMenu.js             Action menu
    WorkoutAnalysisModal.js     Workout analysis charts and stats
    WorkoutAppreciationModal.js Post-workout appreciation modal
  constants/
    motivationMessages.js       Categorized motivational message library
    theme.js                    Colors, spacing, typography
    exerciseFilters.js          Muscle-group filter helpers
  db/
    database.js                 SQLite schema, migrations, base preferences
    motivationRepository.js     Motivation preference/history queries
  screens/
    HomeScreen.js               Dashboard and quick actions
    ActiveWorkoutScreen.js      Active workout logging and finish flow
    HistoryScreen.js            Completed workout history
    ProgressScreen.js           Progress charts and goals
    TemplatesScreen.js          Workout template management
    ExerciseLibraryScreen.js    Exercise library
    SettingsScreen.js           Settings, backup, and motivation controls
  services/
    workoutService.js           Workout, set, template, and goal operations
    analysisService.js          Workout and progress analysis calculations
    backupService.js            JSON backup export/import
    motivationPlanner.js        Pure scheduling, quiet-hours, and message selection logic
    motivationService.js        Motivation preferences, history, and appreciation claims
    notificationService.js      Local notification permission, scheduling, and cancellation
```

## Data & Storage

- Database: local SQLite database managed in `src/db/database.js`.
- Current schema version: **6**.
  - **v6** adds `motivation_preferences` (single row, `id = 1`) and `motivation_message_history`, with a unique partial index on `(trigger_type, reference_id)` to prevent duplicate scheduled slots and repeated workout appreciation.
- Lightweight preferences (weight unit, default rest interval) are stored in AsyncStorage.
- Backups are versioned JSON files containing exercises, workout sessions, workout exercises, sets, templates, template exercises, training goals, and core preferences.
- Motivation preferences and message history are intentionally excluded from the v1 backup format.

## Motivation & Notifications Behavior

- Defaults: daily motivation enabled, 7:00 AM / 2:00 PM / 5:30 PM, up to 3 notifications per day, workout appreciation enabled, quiet hours disabled (22:00–07:00 window available internally).
- Reminder timing and frequency are managed by the app; users only need to enable or disable daily motivation (and workout appreciation).
- Up to 14 days of reminders are scheduled ahead using local DATE triggers, with pending history reused across resyncs.
- Scheduling respects the app-chosen times, saved workouts for the day, and duplicate prevention.
- Settings changes, backup imports, successful workout saves, app startup, and foreground resume trigger rescheduling.
- Reminder delivery is handled by the device OS and is **best-effort**; exact timing is not guaranteed.
- If the app is not opened for more than 14 days, reminders stop until the next launch/resync.
- Denying notification permission does not affect workout logging or any other RepLog feature.

## Privacy

RepLog is designed to work fully offline:

- No account or login
- No backend or cloud sync
- No analytics or telemetry
- No ads
- All workout data and motivation history stay on the device unless you explicitly export a backup

## Docs & Planning Files

Additional feature and design notes live in the repository root, including:

- `replog-motivation-encouragement-feature.md`
- `RepLog_Expo_Setup_Prompt.md`
- `RepLog_Feature_Workflow_Prompt.md`
- `build.md`
- `modify.md`
