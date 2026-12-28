import {
  countMotivationHistory,
  hasFinishedWorkoutBetween,
  insertMotivationHistoryEntry,
  pruneFutureScheduledMotivationHistory,
  selectMotivationHistory,
  selectMotivationHistoryByReference,
  selectMotivationPreferences,
  selectRecentMotivationMessageIds,
  updateMotivationHistoryShownAt,
  updateMotivationPreferencesRow,
} from '../db/motivationRepository';
import { getWorkoutAnalysis } from './analysisService';
import {
  getLocalDayRange,
  normalizeMotivationPreferences,
  pickMotivationMessage,
  validateMotivationPreferencesPatch,
} from './motivationPlanner';

export const MOTIVATION_TRIGGER_TYPES = {
  scheduledNotification: 'scheduled_notification',
  workoutCompletion: 'workout_completion',
};

const RECENT_MESSAGE_MEMORY = 14;

export async function getMotivationPreferences() {
  const row = await selectMotivationPreferences();
  return normalizeMotivationPreferences(row || {});
}

export async function updateMotivationPreferences(changes) {
  const current = await getMotivationPreferences();
  const next = validateMotivationPreferencesPatch(current, changes);
  const saved = await updateMotivationPreferencesRow(next);
  return normalizeMotivationPreferences(saved || next);
}

export async function getMotivationHistory(options = {}) {
  return selectMotivationHistory(options);
}

export async function getMotivationHistoryCount(options = {}) {
  return countMotivationHistory(options);
}

export async function hasLoggedWorkoutForDay(date = new Date()) {
  const { startIso, endIso } = getLocalDayRange(date);
  return hasFinishedWorkoutBetween(startIso, endIso);
}

export async function getOrCreateScheduledMotivationMessage({
  dateKey,
  slotKey,
  categories,
  scheduledAtIso,
}) {
  const referenceId = `${dateKey}:${slotKey}`;
  const existing = await selectMotivationHistoryByReference(
    MOTIVATION_TRIGGER_TYPES.scheduledNotification,
    referenceId,
  );
  if (existing) {
    const existingTime = new Date(existing.shownAt).getTime();
    if (Number.isFinite(existingTime) && existingTime <= Date.now()) {
      // This slot already fired (or is due); never reschedule the same slot again.
      return existing;
    }
    if (existing.shownAt !== scheduledAtIso) {
      await updateMotivationHistoryShownAt(existing.id, scheduledAtIso);
      return { ...existing, shownAt: scheduledAtIso };
    }
    return existing;
  }

  const recentIds = await selectRecentMotivationMessageIds(RECENT_MESSAGE_MEMORY);
  const message = pickMotivationMessage({ categories, recentIds });
  const { entry } = await insertMotivationHistoryEntry({
    messageId: message.id,
    category: message.category,
    messageText: message.text,
    shownAt: scheduledAtIso,
    triggerType: MOTIVATION_TRIGGER_TYPES.scheduledNotification,
    referenceId,
  });
  return entry;
}

export async function prunePendingScheduledMotivationHistory(keepReferenceIds = []) {
  return pruneFutureScheduledMotivationHistory({
    keepReferenceIds,
    nowIso: new Date().toISOString(),
  });
}

export async function claimWorkoutAppreciation(workoutId) {
  const preferences = await getMotivationPreferences();
  if (!preferences.appreciationEnabled) {
    return null;
  }

  const safeWorkoutId = Number(workoutId);
  if (!Number.isFinite(safeWorkoutId)) {
    return null;
  }

  const referenceId = `workout:${safeWorkoutId}`;
  const existing = await selectMotivationHistoryByReference(
    MOTIVATION_TRIGGER_TYPES.workoutCompletion,
    referenceId,
  );
  const summary = await getWorkoutAppreciationSummary(safeWorkoutId).catch(() => null);

  if (existing) {
    return {
      alreadyShown: true,
      message: {
        id: existing.messageId,
        category: existing.category,
        text: existing.messageText,
      },
      shownAt: existing.shownAt,
      summary,
    };
  }

  const recentIds = await selectRecentMotivationMessageIds(RECENT_MESSAGE_MEMORY);
  const message = pickMotivationMessage({
    categories: ['appreciation'],
    recentIds,
  });
  const { entry, inserted } = await insertMotivationHistoryEntry({
    messageId: message.id,
    category: message.category,
    messageText: message.text,
    shownAt: new Date().toISOString(),
    triggerType: MOTIVATION_TRIGGER_TYPES.workoutCompletion,
    referenceId,
  });

  return {
    alreadyShown: !inserted,
    message: {
      id: entry.messageId,
      category: entry.category,
      text: entry.messageText,
    },
    shownAt: entry.shownAt,
    summary,
  };
}

export async function getWorkoutAppreciationSummary(workoutId) {
  const analysis = await getWorkoutAnalysis(workoutId);
  const startedAt = analysis.session?.startedAt;
  const finishedAt = analysis.session?.finishedAt;
  const hasValidDuration = Boolean(
    startedAt &&
      finishedAt &&
      Number.isFinite(new Date(startedAt).getTime()) &&
      Number.isFinite(new Date(finishedAt).getTime()),
  );

  return {
    workoutId,
    exerciseCount: analysis.exercises.length,
    completedSets: Number(analysis.totals?.completedSets || 0),
    totalSets: Number(analysis.totals?.totalSets || 0),
    prCount: Number(analysis.totals?.prCount || 0),
    durationLabel: hasValidDuration ? analysis.session.durationLabel : null,
    dateLabel: analysis.session?.dateLabel || null,
  };
}
