# RepLog — Honest Product, UX & Engineering Critique

This is a candid assessment of where RepLog stands today as an Android strength-tracking app, what is holding it back from real-world daily retention, what should be cut, what needs to be fixed, and what should be built next.

---

## 1. The Honest Verdict

RepLog has a strong technical foundation:
- **Offline-first SQLite** with no forced login or cloud bloat.
- **Focused Obsidian Kinetic dark aesthetic** that actually makes sense in a gym.
- **Three tracking modes** (`weighted`, `reps`, `timed`) and custom-built charts (`LineChart`, `AreaChart`, `ScatterChart`, `Sparkline`) without heavy third-party chart dependencies.

**However, right now RepLog feels like an engineer's MVP rather than a product built for how people actually train.**  
A lifter in the gym is tired, sweaty, holding a phone in one hand, and wants zero friction between sets. Several core flows currently break user trust (e.g., settings that don't apply, empty columns, hidden history) or add unnecessary clutter (verbose local-storage badges, motivational quote logs, and unrequested modals).

---

## 2. What to REMOVE (Cut Clutter & Half-Baked UI)

1. **Remove the dead `PREV` column in `ActiveWorkoutScreen.js` (unless you actually populate it)**
   - Currently, every set row reserves a `PREV` column that literally just renders `—` on every row.
   - On a narrow 360dp Android screen, wasting horizontal width on a permanently empty column squeezes the `KG` and `REPS` inputs. Either query and display the actual previous session's set (`80 × 8`) or remove the column completely.

2. **Remove `WorkoutAppreciationModal.js` after finishing a workout**
   - When a user finishes a workout, they are exhausted and want to lock their phone. Interrupting them with a slide-up modal titled *"A moment for your effort"* and a random quote forces an extra tap to dismiss.
   - Replace it with a brief toast or navigate directly to a compact workout summary / analysis if they want to see their stats.

3. **Strip down `MotivationSettingsSection.js` (currently ~700 lines)**
   - Showing a "Schedule preview" box, "Skipped by quiet hours" diagnostics, "Not scheduled at X per day" logs, and a "Recent Encouragement" history table in Settings is massive over-engineering for a gym log.
   - Most lifters do not want motivational quotes pushed to them; they want a simple **Workout Reminder** toggle (days + time) if anything at all.

4. **Remove the manual "Complete Goal" card in `ProgressScreen.js`**
   - A weekly workout goal that requires the user to manually tap a checkmark icon to mark it "complete" feels broken. Workout frequency should be calculated automatically from finished workouts in SQLite, not checked off by hand.

5. **Remove developer/tech-stack copy in `SettingsScreen.js`**
   - Phrases like `"Zero network telemetry. Device-only SQLite store."`, `"Built with React Native and Expo"`, and `"v1.0.0 MVP"` belong in a GitHub README, not in a user-facing Settings screen. Keep a simple `Version 1.0.0` footer and let the app's speed prove it's offline.

---

## 3. What to IMPROVE (Fix Broken Expectations & Friction)

### A. Make `kg` / `lb` Actually Work Everywhere (Critical Bug)
- `SettingsScreen.js` lets users switch `Default Weight Unit` between `KG` and `LB`, **but the rest of the app ignores it**.
- `ActiveWorkoutScreen.js` hardcodes `KG` as the column header and `kg` in total volume. `HistoryScreen.js`, `ProgressScreen.js`, and `WorkoutAnalysisModal.js` all hardcode `kg` and `1RM (kg)`.
- **Impact:** Any user who trains in pounds (`lb`) will switch the setting, start a workout, still see `KG`, and immediately uninstall the app assuming it's broken.

### B. Fix `ActiveWorkoutScreen.js` Ergonomics
- **Sticky Rest Timer:** Currently `restBanner` sits at the top of the `ScrollView`. As soon as you scroll down to Exercise #3 or #4, the rest timer scrolls off-screen. Pin it to the bottom (above the tab bar or keyboard) or in a sticky header while running.
- **Rest Timer Completion Alert:** When the rest timer hits `00:00`, nothing happens if the user isn't staring at the screen. Add haptic feedback + sound/local notification when rest finishes.
- **Faster Set Entry:** Typing into small boxes between heavy sets is slow. Add quick `-` / `+` steppers (e.g., `±2.5 kg` or `±1 rep`) or auto-fill new sets from the previous set / last workout's weight and reps.
- **Return to Active Workout Banner:** If a workout is in progress and the user switches to `Exercises` (to tap `+` on an exercise) or `History`, there is no persistent mini-bar at the bottom saying `"Active Workout · 24:10 — Resume"`. Users shouldn't have to navigate back to `Home` to return to their live session.

### C. Fix `HistoryScreen.js` Filtering Trap
- `HistoryScreen` filters sessions strictly to the currently selected calendar month (`monthOffset`).
- **Problem:** On the 1st of every month, the user opens `History` and sees **"No logged workouts"**—even if they trained yesterday on the 31st!
- **Fix:** Show a continuous chronological feed grouped by month headers (`December 2026`, `November 2026`), and use the month picker as a *jump-to-month* control rather than hiding everything else.

### D. Reduce `ProgressScreen.js` Bloat
- `ProgressScreen` currently stacks 8+ heavy cards vertically (Hero → Bento → Trend Chart → Scatter → Progress Target → Goals → Workout Analysis → Recent Sessions → Log Button).
- `Workout Analysis` is already accessible on `HistoryScreen`, and `Progress Target` just repeats the Bento numbers in a sentence. Trim `ProgressScreen` down to:
  1. Time range + Exercise selector
  2. Key PR / Volume metrics
  3. Primary trend chart
  4. Exercise breakdown list (tappable for deep-dive)

---

## 4. What to ADD (Features That Drive Real Retention)

### Priority 0 — Table Stakes (Must-Have)
1. **Working `PREV` Column + Progressive Overload Hints**
   - Show the exact weight × reps from the last completed session for that exercise and set number (`80 × 8`).
   - Optional tap-to-copy `PREV` values into the current set.
2. **Direct Template Creation & Editing (`TemplatesScreen.js`)**
   - Currently, the only way to create a template is to finish a workout, go to History, and tap "Save as template."
   - Users expect a **`+ New Template`** button on the `Plans` tab to build routines *before* going to the gym, plus the ability to edit/reorder exercises and target sets/reps in an existing template.
3. **Unit Conversion Layer (`kg` ↔ `lb`)**
   - Store canonical values in `kg` in SQLite (as you already do), but format, display, and accept input in the user's chosen unit (`kg` or `lb`) everywhere.

### Priority 1 — Gym-Floor Utility
4. **Warm-up / Drop-set / Failure Set Tags**
   - Let users tap the set number (`1`, `2`, `3`) to cycle set type (`Normal`, `Warm-up`, `Failure`). Exclude warm-up sets from PRs and working-set volume averages.
5. **Barbell Plate Calculator**
   - A lightweight modal accessible from weighted exercises: enter `100 kg` (with a `20 kg` bar) → shows `20 + 20` per side. Lifters actually use this every session.
6. **In-Workout PR Detection**
   - When a user checks off a set that beats their historical best weight or estimated 1RM for that exercise, show a subtle `PR` badge right on that set row immediately—not buried later in an analysis modal.
7. **Starter Templates & First-Launch Onboarding**
   - New users currently land on empty Home, History, Progress, and Plans screens. Offering 3–4 optional starter routines (e.g., *Push / Pull / Legs*, *Upper / Lower*, *Full Body*) on first launch gives them an immediate path to their first workout.

### Priority 2 — Nice-to-Have Polish
8. **Auto-tracked Weekly Consistency Goal**
   - Let the user pick their target workouts/week (e.g., 3, 4, 5) on `Home` or `Settings`, and automatically update `Weekly Discipline` without manual goal checkmarks.
9. **Haptic Feedback (`expo-haptics`)**
   - Subtle tactile feedback when checking off a set, starting/finishing a workout, or hitting a PR.
10. **CSV Export (in addition to JSON Backup)**
    - Power users love exporting their workout log to CSV to inspect in Excel or Google Sheets.

---

## 5. Recommended Execution Order

1. **Fix `lb` vs `kg` unit consistency across all screens** (prevents immediate churn for US/UK users).
2. **Populate `PREV` in `ActiveWorkoutScreen` & pin the Rest Timer** (fixes the #1 screen where users spend 90% of their time).
3. **Add `+ New Template` & Template Editor to `TemplatesScreen`** (makes the `Plans` tab actually useful).
4. **Fix `HistoryScreen` to show a continuous chronological feed** (fixes the "empty on the 1st of the month" bug).
5. **Cut the fluff** (remove `WorkoutAppreciationModal`, verbose `MotivationSettingsSection` diagnostics, manual goal checkmarks, and developer copy).
6. **Add persistent "Active Workout" mini-bar** across tabs when a session is open.
