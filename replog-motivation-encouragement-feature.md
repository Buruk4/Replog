# RepLog --- Motivation & Encouragement Feature

## 1. Overview

The **Motivation & Encouragement** feature makes RepLog more than a
workout logging tool. It helps users build a sustainable relationship
with exercise by recognizing their effort, encouraging consistency, and
reminding them that fitness is about overall well-being---not only
muscle growth or lifting heavier weights.

The feature has three core experiences:

1.  **Before a workout:** Encourage users to make time for physical
    activity.
2.  **After a workout:** Appreciate the user after a workout has been
    successfully saved.
3.  **During rest days and recovery:** Reinforce that rest and recovery
    are legitimate parts of a healthy routine.

### Product principle

> RepLog celebrates showing up, not just lifting heavier.

## 2. Goals

-   Encourage consistency without creating guilt or pressure.
-   Recognize effort when users complete and save workouts.
-   Support positive exercise habits and general well-being.
-   Give users control over notification timing and frequency.
-   Keep the feature useful without requiring an internet connection or
    backend service.

## 3. Feature Components

### 3.1 Workout Completion Appreciation

After a user successfully saves a workout, RepLog should show an
appreciation message.

**Trigger conditions** - The workout has been saved successfully. - The
completion experience should appear once for that saved workout. -
Merely opening a workout screen or starting a workout must not trigger
appreciation.

**Example messages** - "You did well today, man!" - "You showed up for
yourself today. That's worth celebrating." - "Today's workout deserves a
little celebration." - "Another session completed. Keep building that
habit." - "It's not just about the weights. You're making time for your
health."

**Optional workout summary** The completion screen may include available
session statistics, such as: - Number of exercises - Number of sets -
Workout duration, if tracked - Personal records achieved, if available

Only show statistics that RepLog actually records. Do not invent or
estimate missing values.

### 3.2 Scheduled Motivational Notifications

RepLog can schedule local notifications that deliver short motivational
messages at times selected by the user.

**Example schedule** - Morning: 7:00 AM - Afternoon: 2:00 PM - Evening:
5:30 PM

These are suggested defaults, not mandatory times. Users must be able to
change or disable them.

**Example notifications**

  -----------------------------------------------------------------------
  Theme                               Example message
  ----------------------------------- -----------------------------------
  Morning encouragement               "A new day, a new opportunity. Take
                                      care of your body today."

  Discipline                          "Motivation comes and goes. Small
                                      consistent actions matter."

  Mental well-being                   "Taking care of your body is also
                                      taking care of your mind."

  Workout reminder                    "Make some time for yourself today.
                                      Every session counts."

  Appreciation                        "You showed up for yourself today.
                                      Well done!"

  Recovery                            "Rest is part of progress. Give
                                      yourself time to recover."

  Returning after a break             "Missed a session? That's okay. You
                                      can start again when you're ready."
  -----------------------------------------------------------------------

Messages should rotate to avoid repeatedly showing the same text.

### 3.3 Motivation Message Categories

Maintain a local message library organized by theme:

-   **Discipline:** Showing up and building habits.
-   **Consistency:** Recognizing small, repeated efforts.
-   **Mental well-being:** Encouraging exercise as one part of caring
    for mental well-being.
-   **Appreciation:** Recognizing completed workouts.
-   **Confidence:** Encouraging patience and self-trust.
-   **Recovery:** Supporting rest and recovery.
-   **Encouragement:** Helping users return after missed sessions
    without guilt.

Messages should be positive, respectful, concise, and varied. Avoid
shaming, guilt-based language, unrealistic promises, or claims that
exercise cures depression or guarantees stress reduction or better
sleep.

## 4. User Settings

Add a **Motivation & Notifications** section to RepLog settings.

Users should be able to:

-   Enable or disable motivational notifications.
-   Choose notification times.
-   Select a daily notification frequency.
-   Enable or disable workout completion appreciation.
-   Configure quiet hours, if supported by the app's existing settings.
-   Change their preferences at any time.

**Suggested initial defaults**

  Setting                  Default
  ------------------------ -----------------
  Daily motivation         Enabled
  Morning notification     7:00 AM
  Afternoon notification   2:00 PM
  Evening notification     5:30 PM
  Daily frequency          3 notifications
  Workout appreciation     Enabled

The schedule and frequency should be configurable. If a user chooses
fewer notifications, schedule only the selected number; do not schedule
all three default times.

## 5. Notification Behavior and Rules

1.  Do not send a workout reminder after the user has already logged a
    workout for the relevant day.
2.  Respect the user's configured notification frequency and schedule.
3.  Respect quiet hours, if configured.
4.  Do not send duplicate notifications for the same scheduled slot.
5.  Avoid repeating the same message too frequently.
6.  Allow users to disable motivational notifications completely.
7.  Do not make users feel guilty for missing a workout.
8.  Do not pressure users to exercise every day. Rest days are valid.
9.  Recalculate or cancel scheduled notifications when settings change.
10. Handle notification permission denial gracefully. The rest of RepLog
    must continue working normally.

**Important:** Local notification scheduling is subject to
operating-system permissions and background scheduling behavior. The app
must not promise exact delivery at an exact minute on every device.

## 6. Suggested Technical Design

RepLog is an Expo React Native application with local SQLite storage.
Implement this feature locally so that its core functionality does not
depend on a server.

### Components and responsibilities

  -----------------------------------------------------------------------
  Component / module                  Responsibility
  ----------------------------------- -----------------------------------
  `NotificationService`               Request permissions, schedule
                                      notifications, cancel and
                                      reschedule notifications.

  `MotivationService`                 Select suitable messages and avoid
                                      recent repeats.

  `MotivationMessages`                Store the message library, grouped
                                      by category.

  `NotificationSettings`              Display and update the user's
                                      notification preferences.

  `WorkoutCompletion`                 Show appreciation after a workout
                                      is successfully saved.

  SQLite storage                      Persist user preferences and
                                      message/notification history where
                                      appropriate.
  -----------------------------------------------------------------------

### Suggested local data

A notification settings record may contain:

-   `enabled`
-   `dailyFrequency`
-   `morningEnabled`
-   `morningTime`
-   `afternoonEnabled`
-   `afternoonTime`
-   `eveningEnabled`
-   `eveningTime`
-   `appreciationEnabled`
-   `quietHoursEnabled`
-   `quietHoursStart`
-   `quietHoursEnd`

A message history record may contain:

-   `messageId`
-   `category`
-   `shownAt`
-   `triggerType` (scheduled notification or workout completion)

Adapt field names and storage structure to the existing RepLog database
conventions. Do not create duplicate settings storage if an equivalent
preferences table already exists.

### Expo implementation notes

-   Use `expo-notifications` for local notification permissions and
    scheduling.
-   Use the app's existing SQLite data layer for preferences and
    history.
-   Keep notification scheduling logic in a service/module rather than
    inside screen components.
-   Reschedule notifications when the app starts and when notification
    settings change.
-   Cancel existing scheduled notifications before creating a new
    schedule to prevent duplicates.
-   Check the user's workout log before scheduling or delivering
    workout-related reminders where practical.
-   Test permission flows and notification behavior on physical Android
    and iOS devices, not only in a simulator.

## 7. User Experience Flow

### Before a workout

A scheduled notification may encourage the user to make time for
exercise. It should be supportive rather than demanding.

### After a workout

1.  User completes their workout.
2.  User saves the workout.
3.  RepLog confirms that the save succeeded.
4.  RepLog displays an appreciation message.
5.  The app may show a brief session summary using recorded data.

### During recovery

RepLog may send a recovery-focused message or simply remain quiet,
depending on the user's preferences. It must not treat rest as failure.

## 8. Acceptance Criteria

The feature is ready when:

-   [ ] Users can enable and disable motivational notifications.
-   [ ] Users can configure notification times and daily frequency.
-   [ ] Notification preferences persist after closing and reopening the
    app.
-   [ ] Notifications are scheduled locally and do not require a
    backend.
-   [ ] Changing settings cancels or updates the previous schedule
    without creating duplicates.
-   [ ] Users are asked for notification permission at an appropriate
    point.
-   [ ] Denying permission does not break workout logging or other app
    features.
-   [ ] A saved workout triggers an appreciation message only after a
    successful save.
-   [ ] The same saved workout does not repeatedly trigger the
    completion message.
-   [ ] Message selection avoids excessive repetition.
-   [ ] Rest days and missed workouts are treated without guilt or
    pressure.
-   [ ] The feature is tested on supported physical devices.

## 9. Scope Boundaries

This feature is intended to encourage healthy exercise habits. It is not
a mental-health treatment, medical service, or substitute for
professional care. RepLog should not claim to diagnose or treat
depression, guarantee stress reduction, or guarantee improved sleep.

The initial implementation should focus on local notifications, a
curated message library, user settings, and workout completion
appreciation. Push notifications, remote campaigns, accounts, and
server-managed messaging are outside the initial scope.

## 10. Product Summary

**RepLog is more than a workout tracker.** It helps users record their
training while recognizing the discipline of showing up, supporting
consistency, and respecting recovery.

The Motivation & Encouragement feature makes that philosophy visible
throughout the user's experience:

-   Encourage them before a workout.
-   Appreciate their effort after a completed and saved workout.
-   Remind them that recovery is part of progress.

**RepLog celebrates showing up, not just lifting heavier.**
