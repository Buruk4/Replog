import { getDatabase } from './database';

export async function ensureMotivationPreferencesRow() {
  const db = await getDatabase();
  await db.runAsync('INSERT OR IGNORE INTO motivation_preferences (id) VALUES (1);');
}

export async function selectMotivationPreferences() {
  const db = await getDatabase();
  await ensureMotivationPreferencesRow();
  const row = await db.getFirstAsync('SELECT * FROM motivation_preferences WHERE id = 1;');
  return mapPreferencesRow(row);
}

export async function updateMotivationPreferencesRow(preferences) {
  const db = await getDatabase();
  await ensureMotivationPreferencesRow();
  await db.runAsync(
    `
      UPDATE motivation_preferences
      SET
        enabled = ?,
        daily_frequency = ?,
        morning_enabled = ?,
        morning_time = ?,
        afternoon_enabled = ?,
        afternoon_time = ?,
        evening_enabled = ?,
        evening_time = ?,
        appreciation_enabled = ?,
        quiet_hours_enabled = ?,
        quiet_hours_start = ?,
        quiet_hours_end = ?,
        updated_at = datetime('now')
      WHERE id = 1;
    `,
    [
      preferences.enabled ? 1 : 0,
      preferences.dailyFrequency,
      preferences.morningEnabled ? 1 : 0,
      preferences.morningTime,
      preferences.afternoonEnabled ? 1 : 0,
      preferences.afternoonTime,
      preferences.eveningEnabled ? 1 : 0,
      preferences.eveningTime,
      preferences.appreciationEnabled ? 1 : 0,
      preferences.quietHoursEnabled ? 1 : 0,
      preferences.quietHoursStart,
      preferences.quietHoursEnd,
    ],
  );
  return selectMotivationPreferences();
}

export async function selectMotivationHistory({
  limit = 10,
  triggerType = null,
  pastOnly = false,
  nowIso = new Date().toISOString(),
} = {}) {
  const db = await getDatabase();
  const safeLimit = Math.max(1, Math.min(200, Number.parseInt(limit, 10) || 10));
  const conditions = [];
  const params = [];

  if (triggerType) {
    conditions.push('trigger_type = ?');
    params.push(triggerType);
  }
  if (pastOnly) {
    conditions.push('shown_at <= ?');
    params.push(nowIso);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await db.getAllAsync(
    `
      SELECT *
      FROM motivation_message_history
      ${where}
      ORDER BY shown_at DESC, id DESC
      LIMIT ?;
    `,
    [...params, safeLimit],
  );

  return rows.map(mapHistoryRow);
}

export async function selectRecentMotivationMessageIds(limit = 14) {
  const db = await getDatabase();
  const safeLimit = Math.max(1, Math.min(100, Number.parseInt(limit, 10) || 14));
  const rows = await db.getAllAsync(
    `
      SELECT message_id
      FROM motivation_message_history
      ORDER BY id DESC
      LIMIT ?;
    `,
    [safeLimit],
  );

  return rows.map((row) => row.message_id);
}

export async function selectMotivationHistoryByReference(triggerType, referenceId) {
  const db = await getDatabase();
  const row = await db.getFirstAsync(
    `
      SELECT *
      FROM motivation_message_history
      WHERE trigger_type = ? AND reference_id = ?
      LIMIT 1;
    `,
    [triggerType, referenceId],
  );

  return row ? mapHistoryRow(row) : null;
}

export async function insertMotivationHistoryEntry({
  messageId,
  category,
  messageText,
  shownAt,
  triggerType,
  referenceId = null,
}) {
  const db = await getDatabase();
  const result = await db.runAsync(
    `
      INSERT OR IGNORE INTO motivation_message_history
        (message_id, category, message_text, shown_at, trigger_type, reference_id)
      VALUES (?, ?, ?, ?, ?, ?);
    `,
    [messageId, category, messageText, shownAt, triggerType, referenceId],
  );
  const inserted = Number(result.changes ?? 1) > 0;

  if (referenceId) {
    const existing = await selectMotivationHistoryByReference(triggerType, referenceId);
    if (existing) {
      return { entry: existing, inserted };
    }
  }

  const row = await db.getFirstAsync(
    'SELECT * FROM motivation_message_history WHERE id = ?;',
    [result.lastInsertRowId],
  );
  return { entry: mapHistoryRow(row), inserted };
}

export async function updateMotivationHistoryShownAt(historyId, shownAt) {
  const db = await getDatabase();
  await db.runAsync(
    'UPDATE motivation_message_history SET shown_at = ? WHERE id = ?;',
    [shownAt, historyId],
  );
}

export async function pruneFutureScheduledMotivationHistory({
  keepReferenceIds = [],
  nowIso = new Date().toISOString(),
} = {}) {
  const db = await getDatabase();
  const keepIds = Array.from(
    new Set((keepReferenceIds || []).filter((id) => typeof id === 'string' && id.length > 0)),
  );
  const params = [nowIso];
  let keepClause = '';

  if (keepIds.length) {
    keepClause = `\n        AND (reference_id IS NULL OR reference_id NOT IN (${keepIds
      .map(() => '?')
      .join(', ')}))`;
    params.push(...keepIds);
  }

  const result = await db.runAsync(
    `
      DELETE FROM motivation_message_history
      WHERE trigger_type = 'scheduled_notification'
        AND shown_at > ?${keepClause};
    `,
    params,
  );
  return Number(result.changes || 0);
}

export async function countMotivationHistory({ pastOnly = false, nowIso = new Date().toISOString() } = {}) {
  const db = await getDatabase();
  const row = pastOnly
    ? await db.getFirstAsync(
        'SELECT COUNT(*) AS total FROM motivation_message_history WHERE shown_at <= ?;',
        [nowIso],
      )
    : await db.getFirstAsync('SELECT COUNT(*) AS total FROM motivation_message_history;');
  return Number(row?.total || 0);
}

export async function hasFinishedWorkoutBetween(startIso, endIso) {
  const db = await getDatabase();
  const row = await db.getFirstAsync(
    `
      SELECT 1 AS found
      FROM workout_sessions
      WHERE finished_at IS NOT NULL
        AND finished_at >= ?
        AND finished_at < ?
      LIMIT 1;
    `,
    [startIso, endIso],
  );

  return Boolean(row?.found);
}

function mapPreferencesRow(row) {
  if (!row) {
    return null;
  }

  return {
    enabled: Boolean(row.enabled),
    dailyFrequency: Number(row.daily_frequency),
    morningEnabled: Boolean(row.morning_enabled),
    morningTime: row.morning_time,
    afternoonEnabled: Boolean(row.afternoon_enabled),
    afternoonTime: row.afternoon_time,
    eveningEnabled: Boolean(row.evening_enabled),
    eveningTime: row.evening_time,
    appreciationEnabled: Boolean(row.appreciation_enabled),
    quietHoursEnabled: Boolean(row.quiet_hours_enabled),
    quietHoursStart: row.quiet_hours_start,
    quietHoursEnd: row.quiet_hours_end,
  };
}

function mapHistoryRow(row) {
  return {
    id: row.id,
    messageId: row.message_id,
    category: row.category,
    messageText: row.message_text,
    shownAt: row.shown_at,
    triggerType: row.trigger_type,
    referenceId: row.reference_id || null,
  };
}
