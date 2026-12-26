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
  - Optional local motivational notifications with configurable times, frequency (1–3 per day), quiet hours, and Android notification channel.
  - Skips reminders on days with a saved workout and avoids repeating recent messages.
  - All preferences and message history are stored locally in SQLite.

- **Local data & backups**
  - Everything is stored on-device using SQLite and AsyncStorage.
  - Export and import JSON backups for training data, templates, goals, and core preferences.

- **Customizable settings**
  - kg/lb display preference, default rest interval, workout appreciation toggle, and notification preferences.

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
- Expo Go or an Expo development/production build
- Android Studio / Xcode for native builds and simulators (optional)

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

### Important: Native rebuild for notifications

`expo-notifications` includes native code. If you are upgrading an existing installed build, create a **new native build** before testing notifications. An over-the-air update against an older binary without the native module will not work.

- Notifications are local device notifications only; no push server or account is required.
- Web builds work for the core tracker, but local notifications are unavailable on web.
- The project does not include an automated test script; use `npx expo export --platform android` or `web` for bundle checks.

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

- Defaults: daily motivation enabled, 7:00 AM / 2:00 PM / 5:30 PM, 3 notifications per day, workout appreciation enabled, quiet hours disabled by default (22:00–07:00 if enabled).
- Up to 14 days of reminders are scheduled ahead using local DATE triggers, with pending history reused across resyncs.
- Scheduling respects frequency, enabled slots, quiet hours, saved workouts for the day, and duplicate prevention.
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
