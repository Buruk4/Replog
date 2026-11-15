# RepLog --- Antigravity Feature Implementation Workflow

You are the senior engineer responsible for improving the existing
RepLog React Native + Expo application.

Your task is to implement the requested improvements as a **phased,
testable workflow**, not as one giant rewrite. Work with the current
codebase, database, navigation, and design. Preserve existing working
features and user data.

## Project constraints

- Framework: React Native + Expo.
- Language: JavaScript only. Do not introduce TypeScript or `.ts` /
  `.tsx` files.
- Storage: Existing local SQLite database is the source of truth for
  the current MVP.
- Offline-first: Core workout logging, history, templates, and
  progress must work without internet.
- UI: Follow the existing RepLog design files and established visual
  system. Improve incomplete screens consistently rather than
  inventing an unrelated redesign.
- Compatibility: Use `npx expo install` for Expo/native dependencies
  when appropriate, and select versions compatible with the installed
  Expo SDK.
- Scope: Do not add cloud sync, accounts, payments, or a backend until
  the local product is reliable and the user explicitly approves a
  cloud phase.
- No destructive changes: Never delete or reset the user's database,
  workout history, custom exercises, or design files during
  implementation.
- Do not pretend a feature is complete because a button or mockup
  exists. Every control must perform its stated action and persist the
  result.
- Do not claim tests passed unless they were actually run.

## Operating workflow --- mandatory

### Phase 0: Audit the current app before coding

1.  Inspect the repository structure, `package.json`, Expo
    configuration, navigation, screen components, SQLite schema,
    database initialization, migrations, and existing tests.
2.  Identify existing implementations of:
    - Exercise library and custom exercises.
    - Workout lifecycle: start, resume, finish, discard.
    - Sets, workout notes, and exercise notes.
    - History and analytics.
    - Settings and unit preferences.
    - Rest timer.
    - Local data export or backup.
3.  Trace the real behavior of each feature. Distinguish functional
    implementations from static UI, placeholder handlers, fake
    analytics, and non-persistent state.
4.  Inspect design files and preserve their layout, colors, typography,
    and interaction patterns unless a change is necessary to complete
    the workflow.
5.  Review the current SQLite schema and any migrations. Identify
    relationships and risks to existing records.
6.  Produce a concise audit with working features, incomplete features,
    relevant files/tables, migration risks, and proposed phase order.
7.  Then proceed with Phase 1 without waiting for approval, unless the
    work would require destructive changes, a paid service, credentials,
    or another genuinely blocking decision.

Do not replace the app with a fresh template. Do not rebuild existing
features from scratch if they can be safely extended.

## Implementation rules for every phase

For each phase, state intended behavior and files likely to change;
implement it in the existing architecture; add safe migrations when
needed; add validation, feedback, empty states, and confirmations; test
happy paths and edge cases; run relevant checks; and summarize what
changed and what remains. Continue to the next phase if the current
phase is stable. If blocked, document the blocker and continue only with
independent safe work.

Avoid giant files, duplicated logic, unnecessary dependencies, and
unrelated refactors.

---

# Phase 1 --- Data safety and workout lifecycle

**Priority: Critical. Complete this before adding advanced features.**

## 1.1 Protect existing data

- Inspect the actual SQLite schema and data access patterns.
- Introduce versioned, forward-only migrations where necessary.
- Never delete or reset the database when initialization fails.
- Handle migration errors clearly and preserve the original data.
- Maintain relational integrity and appropriate indexes.
- Keep database operations in a clear service/repository layer.

## 1.2 Safe editing and destructive controls

Users must be able to correct mistakes without losing an entire session.

Support: - Edit a set's weight and reps. - Delete a set with
confirmation or a short-lived undo action. - Remove an exercise from an
active workout. - Edit workout notes. - Delete a completed workout with
explicit confirmation and a clear explanation of what will be removed. -
Undo a recent reversible action where practical. - Delete or archive
custom exercises safely, considering existing workout history. - Avoid
destructive cascading deletes of historical workout records unless the
user explicitly confirms the impact.

If an exercise is referenced by past sessions, prefer archiving or
marking it inactive instead of physically deleting it. Keep historical
records understandable.

## 1.3 Validate workout data

Validate at both UI and service/database layers: - Exercise names cannot
be blank; trim whitespace. - Reps must be valid whole numbers and cannot
be negative. - Weight must be numeric, finite, and non-negative; reject
malformed or unreasonable input with clear messages. - Set numbers and
ordering must be valid. - Dates and workout durations must be sane. -
Required foreign-key references must exist. - Handle empty input,
decimal input, very large values, and malformed persisted data without
crashing. - Zero weight may be valid for bodyweight or warm-up
exercises. - Avoid arbitrary maximums that block legitimate lifters; use
a generous safety bound or configurable validation.

## 1.4 Complete workout lifecycle safety

Support: - No active workout. - Active workout with unfinished sets. -
App reopened with an active workout. - Finishing a workout. - Discarding
an active workout. - Recovering after app crash or restart.

Requirements: - Persist active workout changes promptly. - Resume the
existing session after reopening. - Confirm before discarding a workout
or losing unsaved changes. - Finishing saves the end time and retains
logged sets. - Prevent accidental duplicate active sessions. - Explain
what happens to completed sets when a session is discarded. - Avoid
losing an active workout if the app backgrounds or closes unexpectedly.

## 1.5 Reliable UI feedback

Use consistent: - Success messages or toasts. - Validation errors. -
Database errors. - Confirmation dialogs. - Loading and disabled
states. - Empty states for no exercises, no completed workouts, and no
chart data.

Messages must explain what happened and what the user can do next. Do
not show success before a write succeeds.

### Phase 1 acceptance criteria

- Existing workouts and custom exercises remain intact after upgrades.
- Sets can be edited and deleted safely.
- Invalid data is blocked at the UI and service layer.
- Active workouts survive app restart.
- Finish and discard behave differently and are clearly explained.
- Database errors do not silently erase data.
- Destructive actions have confirmations or undo where appropriate.

---

# Phase 2 --- Complete the core gym logging workflow

**Priority: High. Make logging fast before adding advanced analytics.**

## 2.1 Active workout controls

Implement: - Drag-to-reorder workout exercises. - Add an exercise during
an active workout. - Remove or replace an exercise. - Duplicate a set
using previous weight and reps as editable defaults. - Delete a set. -
Edit session notes. - Add optional notes to individual exercises. -
Preserve set completion status and order after edits or reordering. -
Prevent accidental data loss when leaving the workout screen.

Use an Expo-compatible drag-and-drop library only if the current stack
does not already support reordering. Verify compatibility before
installing.

## 2.2 Rest timer

Build a functional rest timer with: - Configurable default rest
duration. - Per-exercise or per-set rest duration if practical. - Start,
pause, resume, and reset controls. - Visible countdown and accessible
controls. - Clear transition to the next set. - Skip-rest action. -
Correct behavior when the app backgrounds or the screen locks.

Do not assume JavaScript timers remain accurate while the app is
suspended. Store the target end timestamp and calculate remaining time
from the current time when the app resumes. Do not promise background
notifications unless they are implemented and configured.

## 2.3 Fast exercise selection and management

Add: - Search by exercise name. - Muscle-group filters. - Favorites. -
Recently used exercises. - Quick-add list of frequent exercises. -
Custom exercise creation and editing. - Safe removal or archiving. -
Duplicate exercise detection and merge workflow.

For merging duplicates: - Let the user choose the canonical exercise. -
Show historical references that will be reassigned. - Preserve all set
and session records. - Use a transaction so the merge either completes
safely or rolls back. - Confirm before applying the merge.

### Phase 2 acceptance criteria

- Users can correct a workout without rebuilding it.
- Reordering persists after reopening.
- Duplicate-set behavior is predictable and editable.
- Timer pause/resume and app backgrounding are handled reliably.
- Favorites, recent exercises, and search work locally.
- Merging exercises does not lose historical records.

---

# Phase 3 --- Workout templates and routine builder

**Priority: High. Reuse the existing workout model rather than creating
a separate logging system.**

Implement templates for routines such as Push Day, Pull Day, Leg Day, or
a custom plan.

Users can: - Create a template from scratch. - Save a finished workout
as a template. - Add, remove, and reorder exercises in a template. -
Configure planned sets and target rep ranges. - Optionally set target
weights. - Rename, edit, duplicate, and delete templates. - Start a new
workout from a template. - Modify the generated workout before
logging. - Update a template without changing past sessions.

Data model: - Add template and template-exercise records only as
needed. - Keep planned sets/targets separate from actual workout sets. -
Never treat a template as a completed workout. - Preserve referential
integrity and migrations.

A "4-week hypertrophy block" can be a later extension. First deliver
reusable individual workout templates; do not build a complex
periodization engine in this phase.

### Phase 3 acceptance criteria

- Templates can be created, edited, duplicated, and deleted.
- Starting a template creates a new independent workout session.
- Editing a template does not rewrite past workout history.
- Planned sets and actual sets are clearly distinguished.
- Templates work offline.

---

# Phase 4 --- Progress analytics and training goals

**Priority: Medium. Make metrics accurate, transparent, and
actionable.**

## 4.1 Exercise-specific progress

Show: - Historical sets, weights, and reps. - Performance over time. -
Recent sessions for comparison. - Personal records with clear
definitions. - Useful time filters, such as 1 month, 3 months, and all
time, if enough data exists.

Avoid misleading comparisons across different exercise variations or
inconsistent units. Label chart measurements clearly.

## 4.2 Training metrics

Add metrics that can be calculated from real records: - Workouts per
week. - Completed sets. - Exercise-specific performance trends. -
Training volume, explicitly defined as weight × reps for applicable
weighted sets. - Personal records, such as best weight or estimated
one-rep max, with the formula disclosed if used.

Do not present volume from different exercises as equivalent muscle
stimulus. Handle bodyweight and assisted exercises carefully instead of
inventing inaccurate loads.

## 4.3 Goals and progression suggestions

Allow users to set: - Target weight for an exercise. - Target reps or
rep range. - Weekly workout-frequency goal. - Optional weekly set or
volume goals.

Progression guidance: - Let users set a rep range and number of working
sets. - If all prescribed sets reach the top of the rep range with good
form and approximately 1--2 reps in reserve, suggest a small weight
increase. - Otherwise, suggest maintaining the load and building reps. -
Never automatically increase weight. - Let users dismiss or override
suggestions. - Do not claim to know form or reps in reserve unless the
user entered that information.

Distinguish actual measurements from targets and suggestions. Avoid
exaggerated coaching claims.

### Phase 4 acceptance criteria

- Charts use real saved records.
- Empty charts do not show invented values.
- Personal records have explicit definitions.
- Goals can be created, edited, and completed.
- Suggestions are explainable, optional, and overridable.

---

# Phase 5 --- Training notes and workout quality

Support: - Session-level notes. - Exercise-specific comments. - Optional
energy, soreness, and workout-quality tags. - Optional missed-rep or
difficulty notes. - Editing and viewing notes from workout history.

Keep tags optional and free text available. Do not force users to answer
a questionnaire before saving a workout. Keep notes local and include
them in data export.

---

# Phase 6 --- Backup, export, and recovery

**Priority: High before relying on the app long term.**

Implement local export and recovery before cloud sync.

Requirements: - Export workouts, exercises, templates, sets, notes,
preferences, and relevant metadata to a documented JSON format. - Offer
CSV export for workout/set history if practical. - Use Expo-compatible
file and sharing APIs. - Clearly identify export destinations and
generated files. - Include a schema/export version. - Do not export
credentials or secrets. - Validate imported files before changing local
data. - Provide a restore preview with record counts and validation
results. - Warn before replacing or merging local data. - Create a
safety backup before a restore that modifies existing records. - Make
restore transactional where possible; roll back if validation or
insertion fails. - Detect malformed, unsupported, or incomplete backups
and explain the problem. - Do not claim export files are encrypted
unless encryption and key handling are genuinely implemented. - Explain
that a backup saved only on the same phone may not protect against
device loss.

Test backup/restore with custom exercises, templates, notes, and workout
history.

### Phase 6 acceptance criteria

- Users can export a complete backup.
- The data format and version are documented.
- A valid backup can be restored without silent duplication or loss.
- Invalid backups are rejected safely.
- Existing data is protected before restore.
- Errors are understandable.

---

# Phase 7 --- Optional cloud backup and synchronization (approval required)

**Do not start this phase automatically. Complete and verify Phases
1--6, present an architecture proposal, and wait for explicit
approval.**

If approved, explain: - Provider and recurring costs. - Authentication
and account recovery. - Data ownership and deletion. - Offline conflict
handling. - Schema migrations across client and server. - Backup
retention and recovery. - Privacy and transport security. - What happens
when the same workout is edited on two devices.

If later approved: - Keep local SQLite for fast offline interactions. -
Design an explicit sync queue and conflict strategy. - Use stable IDs
and timestamps/version metadata. - Make retries idempotent. - Avoid
silently overwriting newer edits. - Never put service-role secrets or
private server credentials in the mobile client. - Avoid logging
personal workout notes unnecessarily. - Provide visible sync status and
actionable failure messages. - Keep local export available.

Do not add a backend or authentication package in earlier phases to
prepare for an unapproved feature.

---

# Phase 8 --- Final polish and regression testing

Review the entire app for incomplete UI and inconsistent behavior.

Check: - Every visible button, toggle, menu, and suggestion performs its
advertised action. - Settings persist after restart. - Weight-unit
preferences update display and input consistently. - Exercise and
workout edits are reflected across Home, History, and Progress. - Empty
states cover no exercises, no completed workouts, and insufficient chart
data. - Loading, success, validation, and database errors have
consistent feedback. - Long exercise names and large values fit the
layout. - Keyboard opening does not hide essential fields or save
actions. - Accessibility labels and touch targets are sensible. - Active
workouts survive backgrounding and restart. - Destructive actions are
protected. - Charts do not show fake values. - Offline use works. - No
new warnings, broken imports, or navigation errors were introduced.

Run supported checks, such as: - `npx expo install --check` -
`npx expo-doctor` - Existing lint/test commands - Targeted unit or
integration tests

Do not change Expo or React Native major versions merely to silence
unrelated warnings. Do not claim physical-device testing unless it
occurred.

## Required test cases

1.  Start a workout, log sets, close the app, reopen, and resume.
2.  Edit a set and verify updated values in history and progress.
3.  Delete a set and verify volume and records update correctly.
4.  Finish a workout and verify it appears exactly once in history.
5.  Discard an active workout and verify the confirmation accurately
    explains the result.
6.  Create a custom exercise, edit it, then archive or delete it safely.
7.  Merge duplicate exercises and verify historical records remain
    accessible.
8.  Create a template and start two independent sessions from it.
9.  Reorder exercises and verify order persists.
10. Pause the rest timer, background the app, resume, and check
    remaining time.
11. Enter invalid reps, weights, or blank names and verify useful
    errors.
12. Export a backup, restore it into a safe test state, and compare
    records.
13. Test all relevant empty states.
14. Use the app without internet.

## Final report format

After each phase, report:

### Completed

Features implemented and actual behavior.

### Files changed

Key files created or modified.

### Database changes

Migrations, tables, constraints, and data-safety considerations.

### Verification

Commands and tests actually run, with pass/fail results.

### Known issues

Remaining bugs, limitations, or environmental blockers.

### Next phase

Next recommended phase and why.

## Execution order

1.  Audit current implementation.
2.  Phase 1: data safety and workout lifecycle.
3.  Phase 2: logging controls, timer, and exercise management.
4.  Phase 3: templates.
5.  Phase 4: goals and analytics.
6.  Phase 5: notes.
7.  Phase 6: export, backup, and recovery.
8.  Report progress and request approval before Phase 7 cloud sync.
9.  Phase 8: regression and polish.

**Start by auditing the existing repository. Then implement one phase at
a time, preserving existing data and designs. Favor reliable, fully
working workflows over feature count.**
