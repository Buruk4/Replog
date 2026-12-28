import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import {
  MOTIVATION_TIME_SLOTS,
  addLocalDays,
  formatLocalDateKey,
  getLocalDateAtTime,
  getMotivationScheduleInfo,
} from './motivationPlanner';
import {
  getMotivationPreferences,
  getOrCreateScheduledMotivationMessage,
  hasLoggedWorkoutForDay,
  prunePendingScheduledMotivationHistory,
} from './motivationService';

export const MOTIVATION_NOTIFICATION_CHANNEL_ID = 'replog-motivation';
export const MOTIVATION_NOTIFICATION_SOURCE = 'replog-motivation';
export const MOTIVATION_SCHEDULE_HORIZON_DAYS = 14;

const NOTIFICATION_IDENTIFIER_PREFIX = 'replog-motivation-';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

let syncQueue = Promise.resolve();

export async function getMotivationNotificationPermission() {
  if (Platform.OS === 'web') {
    return {
      supported: false,
      granted: false,
      canAskAgain: false,
      status: 'unsupported',
      error: null,
    };
  }

  try {
    const permissions = await Notifications.getPermissionsAsync();
    return mapPermissionResponse(permissions);
  } catch (error) {
    return {
      supported: true,
      granted: false,
      canAskAgain: false,
      status: 'error',
      error: error?.message || 'Could not check notification permission.',
    };
  }
}

export async function requestMotivationNotificationPermission() {
  if (Platform.OS === 'web') {
    return getMotivationNotificationPermission();
  }

  try {
    await ensureMotivationAndroidChannel();
    const current = await getMotivationNotificationPermission();
    if (current.granted) {
      return current;
    }
    if (!current.canAskAgain && current.status !== 'undetermined') {
      return current;
    }

    const permissions = await Notifications.requestPermissionsAsync();
    return mapPermissionResponse(permissions);
  } catch (error) {
    return {
      supported: true,
      granted: false,
      canAskAgain: false,
      status: 'error',
      error: error?.message || 'Could not request notification permission.',
    };
  }
}

export async function getMotivationNotificationStatus() {
  const [permission, scheduled] = await Promise.all([
    getMotivationNotificationPermission(),
    getOwnedScheduledNotifications(),
  ]);

  return {
    permission,
    scheduledCount: scheduled.length,
    scheduled: scheduled.map((request) => ({
      identifier: request.identifier,
      date: readTriggerDate(request),
      slot: request.content?.data?.slot || null,
      dateKey: request.content?.data?.dateKey || null,
    })),
  };
}

export function syncMotivationNotifications(options = {}) {
  const run = () =>
    performSync(options).catch((error) => ({
      status: 'error',
      enabled: false,
      permission: {
        supported: Platform.OS !== 'web',
        granted: false,
        canAskAgain: false,
        status: 'error',
        error: error?.message || 'Could not update reminders.',
      },
      scheduledCount: 0,
      cancelledCount: 0,
      scheduled: [],
      skippedWorkoutDays: [],
      skippedQuietSlots: [],
      error: error?.message || 'Could not update reminders.',
    }));

  syncQueue = syncQueue.then(run, run);
  return syncQueue;
}

export function waitForMotivationNotificationSync() {
  return syncQueue;
}

async function prunePendingHistory(keepReferenceIds = []) {
  try {
    await prunePendingScheduledMotivationHistory(keepReferenceIds);
  } catch {
    // Pruning stale pending history should never block scheduling or disabling reminders.
  }
}

async function performSync({ requestPermission = false } = {}) {
  const preferences = await getMotivationPreferences();
  const scheduleInfo = getMotivationScheduleInfo(preferences);
  const skippedQuietSlots = scheduleInfo.quietSkippedSlots.map((slot) => ({
    key: slot.key,
    time: slot.time,
  }));

  if (Platform.OS !== 'web') {
    await ensureMotivationAndroidChannel();
  }

  let permission = await getMotivationNotificationPermission();
  if (
    requestPermission &&
    preferences.enabled &&
    permission.supported &&
    !permission.granted &&
    permission.canAskAgain
  ) {
    permission = await requestMotivationNotificationPermission();
  }

  const cancelledCount = await cancelMotivationNotifications();
  const baseStatus = {
    enabled: preferences.enabled,
    permission,
    scheduledCount: 0,
    cancelledCount,
    scheduled: [],
    skippedWorkoutDays: [],
    skippedQuietSlots,
    quietWindowLabel: scheduleInfo.quietWindowLabel,
    scheduledSlotDefinitions: scheduleInfo.scheduledSlots.map((slot) => ({
      key: slot.key,
      label: slot.label,
      time: slot.time,
    })),
    error: null,
  };

  if (!preferences.enabled) {
    await prunePendingHistory([]);
    return { ...baseStatus, status: 'disabled' };
  }
  if (Platform.OS === 'web') {
    await prunePendingHistory([]);
    return {
      ...baseStatus,
      status: 'unsupported',
      error: 'Local notifications are not supported on web.',
    };
  }
  if (!permission.granted) {
    await prunePendingHistory([]);
    return { ...baseStatus, status: 'permission_denied' };
  }
  if (!scheduleInfo.scheduledSlots.length) {
    await prunePendingHistory([]);
    return { ...baseStatus, status: 'no_slots' };
  }

  const now = new Date();
  const scheduled = [];
  const skippedWorkoutDays = [];
  const failures = [];

  for (let dayOffset = 0; dayOffset < MOTIVATION_SCHEDULE_HORIZON_DAYS; dayOffset += 1) {
    const dayDate = addLocalDays(now, dayOffset);
    const dateKey = formatLocalDateKey(dayDate);

    let workoutLogged = false;
    try {
      workoutLogged = await hasLoggedWorkoutForDay(dayDate);
    } catch (error) {
      failures.push(error?.message || 'Could not check the workout log for a day.');
    }

    if (workoutLogged) {
      skippedWorkoutDays.push(dateKey);
      continue;
    }

    for (const slot of scheduleInfo.scheduledSlots) {
      const fireDate = getLocalDateAtTime(dayDate, slot.hour, slot.minute);
      if (fireDate.getTime() <= now.getTime()) {
        continue;
      }

      const referenceId = `${dateKey}:${slot.key}`;
      const scheduledAtIso = fireDate.toISOString();

      try {
        const message = await getOrCreateScheduledMotivationMessage({
          dateKey,
          slotKey: slot.key,
          categories: slot.categories,
          scheduledAtIso,
        });
        const messageTime = new Date(message.shownAt).getTime();
        if (Number.isFinite(messageTime) && messageTime <= now.getTime()) {
          // This date and slot was already delivered; never duplicate the slot.
          continue;
        }
        const identifier = `${NOTIFICATION_IDENTIFIER_PREFIX}${dateKey}-${slot.key}`;

        await Notifications.scheduleNotificationAsync({
          identifier,
          content: {
            title: 'A little encouragement',
            body: message.messageText,
            sound: 'default',
            data: {
              source: MOTIVATION_NOTIFICATION_SOURCE,
              kind: 'scheduled_motivation',
              messageId: message.messageId,
              category: message.category,
              slot: slot.key,
              dateKey,
              referenceId,
            },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: fireDate,
            channelId:
              Platform.OS === 'android' ? MOTIVATION_NOTIFICATION_CHANNEL_ID : undefined,
          },
        });

        scheduled.push({
          identifier,
          dateKey,
          slot: slot.key,
          time: slot.time,
          fireAt: scheduledAtIso,
          messageId: message.messageId,
          category: message.category,
          referenceId,
        });
      } catch (error) {
        failures.push(error?.message || 'Could not schedule a reminder.');
      }
    }
  }

  await prunePendingHistory(scheduled.map((entry) => entry.referenceId));

  let status = 'scheduled';
  if (!scheduled.length) {
    status = failures.length ? 'error' : 'no_upcoming';
  } else if (failures.length) {
    status = 'partial';
  }

  return {
    ...baseStatus,
    status,
    scheduledCount: scheduled.length,
    scheduled,
    skippedWorkoutDays,
    error: failures.length ? failures[0] : null,
  };
}

export async function cancelMotivationNotifications() {
  if (Platform.OS === 'web') {
    return 0;
  }

  try {
    const scheduled = await getOwnedScheduledNotifications();
    let cancelled = 0;
    for (const request of scheduled) {
      try {
        await Notifications.cancelScheduledNotificationAsync(request.identifier);
        cancelled += 1;
      } catch {
        // Keep cancelling the remaining reminders if one identifier is already gone.
      }
    }
    return cancelled;
  } catch {
    return 0;
  }
}

async function getOwnedScheduledNotifications() {
  if (Platform.OS === 'web') {
    return [];
  }

  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    return scheduled.filter((request) => isOwnedNotificationRequest(request));
  } catch {
    return [];
  }
}

function isOwnedNotificationRequest(request) {
  const data = request?.content?.data;
  if (data?.source === MOTIVATION_NOTIFICATION_SOURCE) {
    return true;
  }
  return Boolean(
    request?.identifier && request.identifier.startsWith(NOTIFICATION_IDENTIFIER_PREFIX),
  );
}

function readTriggerDate(request) {
  const value = request?.trigger?.value ?? request?.trigger?.date ?? null;
  if (typeof value === 'number' && Number.isFinite(value)) {
    return new Date(value).toISOString();
  }
  if (typeof value === 'string' && Number.isFinite(new Date(value).getTime())) {
    return new Date(value).toISOString();
  }
  if (typeof request?.trigger?.timestamp === 'number') {
    return new Date(request.trigger.timestamp).toISOString();
  }
  return null;
}

function mapPermissionResponse(permissions) {
  const provisional =
    permissions?.ios?.status === Notifications.IosAuthorizationStatus?.PROVISIONAL;
  return {
    supported: true,
    granted: Boolean(permissions?.granted || provisional),
    canAskAgain: Boolean(permissions?.canAskAgain),
    status: permissions?.status || 'unknown',
    error: null,
  };
}

async function ensureMotivationAndroidChannel() {
  if (Platform.OS !== 'android') {
    return;
  }

  await Notifications.setNotificationChannelAsync(MOTIVATION_NOTIFICATION_CHANNEL_ID, {
    name: 'Motivation & encouragement',
    description: 'Gentle motivational messages and workout encouragement.',
    importance: Notifications.AndroidImportance.DEFAULT,
    sound: 'default',
    enableVibrate: true,
    showBadge: false,
  });
}

export function getScheduledSlotPreview(preferences) {
  const info = getMotivationScheduleInfo(preferences);
  return {
    scheduledSlots: info.scheduledSlots.map(({ key, label, time }) => ({ key, label, time })),
    quietSkippedSlots: info.quietSkippedSlots.map(({ key, label, time }) => ({ key, label, time })),
    frequencySkippedSlots: info.frequencySkippedSlots.map(({ key, label, time }) => ({ key, label, time })),
    allSlotKeys: MOTIVATION_TIME_SLOTS.map((slot) => slot.key),
  };
}
