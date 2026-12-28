import { MOTIVATION_CATEGORY_LABELS, MOTIVATION_MESSAGES } from '../constants/motivationMessages';

export const DEFAULT_MOTIVATION_PREFERENCES = {
  enabled: true,
  dailyFrequency: 3,
  morningEnabled: true,
  morningTime: '07:00',
  afternoonEnabled: true,
  afternoonTime: '14:00',
  eveningEnabled: true,
  eveningTime: '17:30',
  appreciationEnabled: true,
  quietHoursEnabled: false,
  quietHoursStart: '22:00',
  quietHoursEnd: '07:00',
};

export const MOTIVATION_TIME_SLOTS = [
  {
    key: 'morning',
    label: 'Morning',
    timeField: 'morningTime',
    enabledField: 'morningEnabled',
    categories: ['encouragement', 'discipline'],
  },
  {
    key: 'afternoon',
    label: 'Afternoon',
    timeField: 'afternoonTime',
    enabledField: 'afternoonEnabled',
    categories: ['consistency', 'confidence'],
  },
  {
    key: 'evening',
    label: 'Evening',
    timeField: 'eveningTime',
    enabledField: 'eveningEnabled',
    categories: ['recovery', 'mental_wellbeing'],
  },
];

const BOOLEAN_FIELDS = [
  'enabled',
  'morningEnabled',
  'afternoonEnabled',
  'eveningEnabled',
  'appreciationEnabled',
  'quietHoursEnabled',
];

const TIME_FIELDS = [
  'morningTime',
  'afternoonTime',
  'eveningTime',
  'quietHoursStart',
  'quietHoursEnd',
];

export function normalizeTimeString(value) {
  const clean = String(value ?? '').trim();
  const match = clean.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) {
    return null;
  }

  const hours = Number.parseInt(match[1], 10);
  const minutes = Number.parseInt(match[2], 10);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return null;
  }

  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function timeStringToMinutes(value) {
  const normalized = normalizeTimeString(value);
  if (!normalized) {
    return null;
  }
  const [hours, minutes] = normalized.split(':').map((part) => Number.parseInt(part, 10));
  return hours * 60 + minutes;
}

export function minutesToTimeString(totalMinutes) {
  const safe = ((Math.round(Number(totalMinutes) || 0) % 1440) + 1440) % 1440;
  const hours = Math.floor(safe / 60);
  const minutes = safe % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function formatTimeLabel(value) {
  const totalMinutes = timeStringToMinutes(value);
  if (totalMinutes === null) {
    return String(value ?? '');
  }
  const hours24 = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const suffix = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${String(minutes).padStart(2, '0')} ${suffix}`;
}

export function normalizeMotivationPreferences(raw = {}) {
  const source = raw || {};
  const normalized = { ...DEFAULT_MOTIVATION_PREFERENCES };

  for (const field of BOOLEAN_FIELDS) {
    if (source[field] !== undefined && source[field] !== null) {
      normalized[field] = Boolean(source[field]);
    }
  }

  for (const field of TIME_FIELDS) {
    const parsed = normalizeTimeString(source[field]);
    if (parsed) {
      normalized[field] = parsed;
    }
  }

  const frequency = Number.parseInt(source.dailyFrequency, 10);
  if (frequency >= 1 && frequency <= 3) {
    normalized.dailyFrequency = frequency;
  }

  return normalized;
}

export function validateMotivationPreferencesPatch(current, changes = {}) {
  const normalized = normalizeMotivationPreferences(current);
  const next = { ...normalized };

  for (const field of BOOLEAN_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(changes, field)) {
      next[field] = Boolean(changes[field]);
    }
  }

  for (const field of TIME_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(changes, field)) {
      const parsed = normalizeTimeString(changes[field]);
      if (!parsed) {
        throw new Error('Use 24-hour time in HH:MM format, for example 07:00.');
      }
      next[field] = parsed;
    }
  }

  if (Object.prototype.hasOwnProperty.call(changes, 'dailyFrequency')) {
    const frequency = Number.parseInt(changes.dailyFrequency, 10);
    if (!Number.isInteger(frequency) || frequency < 1 || frequency > 3) {
      throw new Error('Daily frequency must be 1, 2, or 3 notifications.');
    }
    next.dailyFrequency = frequency;
  }

  if (next.quietHoursEnabled && next.quietHoursStart === next.quietHoursEnd) {
    throw new Error('Quiet hours need different start and end times.');
  }

  return next;
}

export function isInQuietHours(minutes, startMinutes, endMinutes) {
  if (!Number.isFinite(minutes) || !Number.isFinite(startMinutes) || !Number.isFinite(endMinutes)) {
    return false;
  }
  if (startMinutes === endMinutes) {
    return false;
  }
  if (startMinutes < endMinutes) {
    return minutes >= startMinutes && minutes < endMinutes;
  }
  return minutes >= startMinutes || minutes < endMinutes;
}

export function getMotivationScheduleInfo(rawPreferences) {
  const preferences = normalizeMotivationPreferences(rawPreferences);
  const quietStart = timeStringToMinutes(preferences.quietHoursStart);
  const quietEnd = timeStringToMinutes(preferences.quietHoursEnd);

  const enabledSlots = MOTIVATION_TIME_SLOTS.filter(
    (slot) => preferences[slot.enabledField],
  ).map((slot) => {
    const time = preferences[slot.timeField];
    const minutes = timeStringToMinutes(time);
    return {
      ...slot,
      time,
      hour: Math.floor(minutes / 60),
      minute: minutes % 60,
      minutes,
      inQuietHours: preferences.quietHoursEnabled
        ? isInQuietHours(minutes, quietStart, quietEnd)
        : false,
    };
  });

  const quietSkippedSlots = enabledSlots.filter((slot) => slot.inQuietHours);
  const eligibleSlots = enabledSlots.filter((slot) => !slot.inQuietHours);
  const scheduledSlots = eligibleSlots.slice(0, preferences.dailyFrequency);
  const frequencySkippedSlots = eligibleSlots.slice(preferences.dailyFrequency);

  return {
    preferences,
    enabledSlots,
    quietSkippedSlots,
    eligibleSlots,
    scheduledSlots,
    frequencySkippedSlots,
    quietWindowLabel: preferences.quietHoursEnabled
      ? `${formatTimeLabel(preferences.quietHoursStart)} – ${formatTimeLabel(preferences.quietHoursEnd)}`
      : null,
  };
}

export function pickMotivationMessage({
  categories,
  recentIds = [],
  random = Math.random,
  messages = MOTIVATION_MESSAGES,
} = {}) {
  const categoryList = Array.isArray(categories) ? categories : [];
  const pool = categoryList.length
    ? messages.filter((message) => categoryList.includes(message.category))
    : messages;

  if (!pool.length) {
    throw new Error('No motivational messages are available for this selection.');
  }

  const recentSet = new Set(recentIds || []);
  const fresh = pool.filter((message) => !recentSet.has(message.id));
  const roll = Math.min(Math.max(Number(random()) || 0, 0), 0.999999);

  if (fresh.length) {
    return fresh[Math.floor(roll * fresh.length)];
  }

  // Every candidate is recent: rotate to the one shown longest ago.
  const newestIndexById = new Map();
  (recentIds || []).forEach((id, index) => {
    if (!newestIndexById.has(id)) {
      newestIndexById.set(id, index);
    }
  });
  const oldestIndex = Math.max(
    ...pool.map((message) => newestIndexById.get(message.id) ?? Number.POSITIVE_INFINITY),
  );
  const fallback = pool.filter(
    (message) => (newestIndexById.get(message.id) ?? Number.POSITIVE_INFINITY) === oldestIndex,
  );
  return fallback[Math.floor(roll * fallback.length)];
}

export function formatLocalDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addLocalDays(date, days) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 0, 0, 0, 0);
}

export function getLocalDayRange(date = new Date()) {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
  const end = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1, 0, 0, 0, 0);
  return {
    startIso: start.toISOString(),
    endIso: end.toISOString(),
  };
}

export function getLocalDateAtTime(date, hour, minute) {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    Number(hour) || 0,
    Number(minute) || 0,
    0,
    0,
  );
}

export function getCategoryLabel(category) {
  return MOTIVATION_CATEGORY_LABELS[category] || 'Motivation';
}
