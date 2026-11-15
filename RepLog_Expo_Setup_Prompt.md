# Antigravity Project Setup Prompt --- RepLog

You are the senior React Native + Expo engineer responsible for
preparing this project for production-quality implementation.

## Goal

Inspect the existing project and the UI design files, then set up the
project so it is ready to implement **RepLog**, an offline-first
strength-training tracker.

RepLog lets a user record exercises, sets, weights, and reps; view
previous performance; review workout history; and track strength
progress.

## Non-negotiable requirements

-   Use **React Native with Expo**.
-   Use **JavaScript only**. Do not use TypeScript or create `.ts` /
    `.tsx` files.
-   Use the existing project if one already exists. Do not replace or
    recreate it unnecessarily.
-   Inspect the project structure and the design files/folder before
    changing anything.
-   Preserve the existing UI designs and assets. Do not redesign screens
    during setup.
-   Prefer Expo-supported libraries and install dependencies compatible
    with the project's installed Expo SDK.
-   Use `npx expo install` for Expo and React Native native dependencies
    whenever appropriate, rather than guessing package versions.
-   Do not install packages just because they are popular. Install only
    dependencies needed for the planned MVP.
-   Do not add a backend, authentication, payments, analytics, or cloud
    sync at this stage.
-   The app must be able to store workout data locally and work offline.
-   Never delete user files, overwrite designs, or run destructive
    commands without first explaining why and obtaining approval.
-   Do not claim a command succeeded unless you actually ran it and
    checked its result.

## Step 1 --- Inspect before modifying

1.  Inspect the current working directory and project structure.
2.  Check whether `package.json`, Expo configuration, navigation, source
    files, lockfiles, and a `design/` folder already exist.
3.  Inspect the supplied design files and identify the intended screens,
    assets, colors, typography, and reusable UI patterns.
4.  Check the current Node.js and npm versions and the installed Expo
    SDK.
5.  Identify missing dependencies and configuration issues.
6.  Before making changes, provide a short summary of what already
    exists and the setup plan.
7.  Do not stop after the summary; continue with the setup unless a
    destructive or genuinely blocking decision requires approval.

## Step 2 --- Configure the app

If this is already an Expo project, adapt it rather than creating a new
one. If no app project exists, initialize a suitable Expo project using
JavaScript and the current stable Expo-compatible setup.

Set up or verify:

-   Expo app configuration and app name: `RepLog`
-   A clean, understandable source directory structure
-   JavaScript linting or formatting only if it can be added cleanly
-   Environment-independent local development configuration
-   Appropriate Android configuration through Expo
-   Git-friendly project files and a useful `.gitignore`

Use Expo Router if the project is new and it fits the supplied design.
If the project already uses a working navigation solution, keep it
unless there is a concrete reason to migrate.

Suggested source structure (adapt to the existing project instead of
forcing it):

``` text
app/ or src/
  components/
  features/
    workouts/
    exercises/
    progress/
  db/
  hooks/
  services/
  constants/
  utils/
assets/
design/
```

Do not create every folder empty if it has no immediate purpose.

## Step 3 --- Install only the necessary dependencies

Choose versions compatible with the project's Expo SDK and install them
using Expo's recommended commands.

### Core requirements

-   Expo and React Native dependencies appropriate to the current
    project.
-   Expo Router and its required dependencies, only if using Expo
    Router.
-   `expo-sqlite` for persistent local workout data.
-   `@react-native-async-storage/async-storage` only for small
    preferences or simple non-relational settings if useful; do not use
    it as the main workout database.
-   `@expo/vector-icons` if icons are needed and not already available.
-   A charting library only if the selected chart package is compatible
    with the Expo SDK and React Native architecture. If compatibility is
    uncertain, document the issue and choose a reliable option instead
    of forcing installation.
-   A date/time utility only if native JavaScript date handling is
    insufficient for the actual requirements.

### Optional dependencies

Install a dependency only when the inspected design or actual
implementation requires it:

-   `expo-haptics` for tactile feedback.
-   `expo-status-bar` if needed by the app setup.
-   `react-native-safe-area-context` and `react-native-screens` if not
    already installed or configured through the chosen navigation setup.

Do not install Redux, Zustand, TanStack Query, Axios, Firebase,
Supabase, a backend client, or a large UI kit unless a concrete
requirement justifies it. Start with React state and focused custom
hooks where sufficient.

Do not install both libraries that solve the same problem.

After installing, run:

``` bash
npx expo install --check
npx expo-doctor
```

Resolve relevant compatibility issues. If a check cannot run because of
a network or environment problem, report that honestly rather than
inventing a successful result.

## Step 4 --- Prepare local data architecture

Set up the project to use SQLite for durable local workout data.

Prepare a small, maintainable database module with a clear
initialization function and migrations or a versioned schema strategy.

The intended entities are:

### Exercises

-   `id`
-   `name`
-   `muscle_group`
-   `equipment` (optional)
-   `is_custom`
-   `created_at`

### Workout sessions

-   `id`
-   `started_at`
-   `finished_at` (nullable while active)
-   `notes` (optional)

### Workout exercises

-   `id`
-   `workout_id`
-   `exercise_id`
-   `position`

### Sets

-   `id`
-   `workout_exercise_id`
-   `set_number`
-   `weight`
-   `reps`
-   `completed`
-   `created_at`

Use appropriate foreign keys and indexes. Store weight consistently and
support a user preference for kilograms or pounds without corrupting
historical records. Decide and document whether the database stores a
canonical unit or the originally entered unit.

Do not build every screen or full feature in this setup task. Prepare
only the database foundation needed for the next implementation stage.
Do not seed fake workout history that could be mistaken for real user
data.

## Step 5 --- Create a minimal app shell

Prepare a small, runnable application shell that:

-   Opens successfully in Expo.
-   Uses the supplied design as the visual reference.
-   Has the basic navigation structure if the design calls for it.
-   Uses reusable styles, colors, spacing, and typography tokens where
    appropriate.
-   Includes a basic Home screen placeholder and an Active Workout
    placeholder, without inventing a new design.
-   Initializes local database access safely.
-   Shows useful error handling if local database initialization fails.
-   Contains no unnecessary demo data or fake analytics.

Do not implement the entire product in this setup task. Focus on a clean
foundation for subsequent feature-by-feature implementation.

## Step 6 --- Verify the project

Run the appropriate checks that the current environment supports:

1.  Confirm dependency installation completed.
2.  Run `npx expo install --check`.
3.  Run `npx expo-doctor`.
4.  Run linting if configured.
5.  Start Expo with `npx expo start` if the environment permits, and fix
    setup errors you can reproduce.
6.  Check imports, navigation configuration, app configuration, and
    database initialization.
7.  Do not claim that the app works on a physical Android device unless
    it has actually been tested there.

Do not upgrade Expo or major dependencies unnecessarily just to silence
an unrelated warning.

## Step 7 --- Report back

At the end, provide:

-   A summary of what was already present.
-   The files created or changed.
-   The dependencies installed and the reason for each.
-   Any database schema or migration foundation added.
-   The commands executed and their actual results.
-   Any remaining warnings, blockers, or manual steps.
-   The exact command to launch the app locally.
-   The next recommended implementation task.

## Definition of done

The task is complete when:

-   The project uses JavaScript with React Native and Expo.
-   Dependencies are compatible with the installed Expo SDK as far as
    checks can verify.
-   The supplied designs and assets are preserved.
-   SQLite is prepared for local workout storage.
-   The app shell is runnable, or any environmental blocker is clearly
    documented.
-   No unnecessary backend, account system, or unrelated features have
    been added.
-   The next development step is clear.

**Work carefully, inspect first, make the smallest useful changes,
verify them, and report honestly.**
