import {
  getDatabase,
  getDefaultRestSeconds,
  getWeightUnitPreference,
  EXERCISE_TRACKING_MODES,
} from '../db/database';

export async function findOrCreateActiveWorkout() {
  const db = await getDatabase();
  const active = await db.getFirstAsync(
    `
      SELECT *
      FROM workout_sessions
      WHERE finished_at IS NULL
      ORDER BY started_at DESC
      LIMIT 1;
    `,
  );

  if (active) {
    return active;
  }

  const result = await db.runAsync(
    'INSERT INTO workout_sessions (started_at, notes) VALUES (?, ?);',
    [new Date().toISOString(), ''],
  );

  return db.getFirstAsync('SELECT * FROM workout_sessions WHERE id = ?;', [result.lastInsertRowId]);
}

export async function loadWorkout(workoutId) {
  const db = await getDatabase();
  const session = await db.getFirstAsync('SELECT * FROM workout_sessions WHERE id = ?;', [workoutId]);

  if (!session) {
    return null;
  }

  const workoutExercises = await db.getAllAsync(
    `
      SELECT
        workout_exercises.id,
        workout_exercises.position,
        workout_exercises.notes,
        exercises.id AS exercise_id,
        exercises.name,
        exercises.muscle_group,
        exercises.equipment,
        exercises.tracking_mode
      FROM workout_exercises
      JOIN exercises ON exercises.id = workout_exercises.exercise_id
      WHERE workout_exercises.workout_id = ?
      ORDER BY workout_exercises.position ASC, workout_exercises.id ASC;
    `,
    [workoutId],
  );

  const setRows = await db.getAllAsync(
    `
      SELECT *
      FROM sets
      WHERE workout_exercise_id IN (
        SELECT id FROM workout_exercises WHERE workout_id = ?
      )
      ORDER BY workout_exercise_id ASC, set_number ASC, id ASC;
    `,
    [workoutId],
  );

  const previousRows = await db.getAllAsync(
    `
      SELECT
        exercises.id AS exercise_id,
        workout_sessions.id AS session_id,
        sets.set_number,
        sets.weight_kg,
        sets.reps,
        sets.duration_seconds,
        sets.set_type
      FROM sets
      JOIN workout_exercises ON workout_exercises.id = sets.workout_exercise_id
      JOIN exercises ON exercises.id = workout_exercises.exercise_id
      JOIN workout_sessions ON workout_sessions.id = workout_exercises.workout_id
      WHERE sets.completed = 1
        AND workout_sessions.id != ?
        AND workout_sessions.finished_at IS NOT NULL
      ORDER BY workout_sessions.finished_at DESC, sets.set_number ASC;
    `,
    [workoutId],
  );

  const previousByExercise = {};
  const previousSessionByExercise = {};
  const bestStatsByExercise = {};

  for (const row of previousRows) {
    if (!previousSessionByExercise[row.exercise_id]) {
      previousSessionByExercise[row.exercise_id] = row.session_id;
    }
    if (previousSessionByExercise[row.exercise_id] === row.session_id) {
      if (!previousByExercise[row.exercise_id]) {
        previousByExercise[row.exercise_id] = [];
      }
      previousByExercise[row.exercise_id].push(row);
    }

    if (row.set_type !== 'warmup') {
      const weight = Number(row.weight_kg || 0);
      const reps = Number(row.reps || 0);
      const e1rm = weight > 0 && reps > 0 ? weight * (1 + reps / 30) : 0;
      const duration = Number(row.duration_seconds || 0);
      const currentBest = bestStatsByExercise[row.exercise_id] || {
        bestWeightKg: 0,
        bestE1rm: 0,
        bestReps: 0,
        bestDurationSeconds: 0,
      };
      bestStatsByExercise[row.exercise_id] = {
        bestWeightKg: Math.max(currentBest.bestWeightKg, weight),
        bestE1rm: Math.max(currentBest.bestE1rm, e1rm),
        bestReps: Math.max(currentBest.bestReps, reps),
        bestDurationSeconds: Math.max(currentBest.bestDurationSeconds, duration),
      };
    }
  }

  const setsByWorkoutExercise = setRows.reduce((grouped, row) => {
    if (!grouped[row.workout_exercise_id]) {
      grouped[row.workout_exercise_id] = [];
    }
    grouped[row.workout_exercise_id].push(row);
    return grouped;
  }, {});

  return {
    session,
    exercises: workoutExercises.map((exercise) => ({
      ...exercise,
      last: formatPrevious(previousByExercise[exercise.exercise_id]),
      previousSets: previousByExercise[exercise.exercise_id] || [],
      bestStats: bestStatsByExercise[exercise.exercise_id] || {
        bestWeightKg: 0,
        bestE1rm: 0,
        bestReps: 0,
        bestDurationSeconds: 0,
      },
      sets: setsByWorkoutExercise[exercise.id] || [],
    })),
  };
}

export async function getActiveWorkoutBanner() {
  const db = await getDatabase();
  const active = await db.getFirstAsync(
    `
      SELECT
        workout_sessions.id,
        workout_sessions.started_at,
        COUNT(workout_exercises.id) AS exercise_count
      FROM workout_sessions
      LEFT JOIN workout_exercises ON workout_exercises.workout_id = workout_sessions.id
      WHERE workout_sessions.finished_at IS NULL
      GROUP BY workout_sessions.id
      ORDER BY workout_sessions.started_at DESC
      LIMIT 1;
    `,
  );
  return active || null;
}

export async function listAllExercises() {
  const db = await getDatabase();
  return db.getAllAsync(
    `
      SELECT id, name, muscle_group, equipment, tracking_mode, favorite_at
      FROM exercises
      WHERE archived_at IS NULL
      ORDER BY
        CASE WHEN favorite_at IS NOT NULL THEN 0 ELSE 1 END,
        favorite_at DESC,
        name ASC;
    `,
  );
}

export async function listAvailableExercises(workoutId) {
  const db = await getDatabase();

  return db.getAllAsync(
    `
      SELECT *
      FROM exercises
      WHERE archived_at IS NULL
        AND id NOT IN (
        SELECT exercise_id FROM workout_exercises WHERE workout_id = ?
      )
      ORDER BY favorite_at IS NULL ASC, favorite_at DESC, is_custom ASC, name ASC;
    `,
    [workoutId],
  );
}

export async function addExerciseToWorkout(workoutId, exerciseId) {
  const db = await getDatabase();
  await assertWorkoutExists(db, workoutId, false);
  await assertExerciseExists(db, exerciseId);

  const [{ next_position: nextPosition }] = await db.getAllAsync(
    'SELECT COALESCE(MAX(position), -1) + 1 AS next_position FROM workout_exercises WHERE workout_id = ?;',
    [workoutId],
  );

  const result = await db.runAsync(
    'INSERT INTO workout_exercises (workout_id, exercise_id, position) VALUES (?, ?, ?);',
    [workoutId, exerciseId, nextPosition],
  );

  await addSetToWorkoutExercise(result.lastInsertRowId);
  return result.lastInsertRowId;
}

export async function addNextExerciseToWorkout(workoutId) {
  const [nextExercise] = await listAvailableExercises(workoutId);

  if (!nextExercise) {
    return null;
  }

  return addExerciseToWorkout(workoutId, nextExercise.id);
}

export async function addSetToWorkoutExercise(workoutExerciseId) {
  const db = await getDatabase();
  await assertWorkoutExerciseExists(db, workoutExerciseId);
  const [{ next_set_number: nextSetNumber }] = await db.getAllAsync(
    'SELECT COALESCE(MAX(set_number), 0) + 1 AS next_set_number FROM sets WHERE workout_exercise_id = ?;',
    [workoutExerciseId],
  );

  return db.runAsync(
    `
      INSERT INTO sets (workout_exercise_id, set_number, weight_kg, reps, completed)
      VALUES (?, ?, 0, 0, 0);
    `,
    [workoutExerciseId, nextSetNumber],
  );
}

export async function duplicateSet(setId) {
  const db = await getDatabase();
  const source = await assertSetExists(db, setId);
  const [{ next_set_number: nextSetNumber }] = await db.getAllAsync(
    'SELECT COALESCE(MAX(set_number), 0) + 1 AS next_set_number FROM sets WHERE workout_exercise_id = ?;',
    [source.workout_exercise_id],
  );

  return db.runAsync(
    `
      INSERT INTO sets (workout_exercise_id, set_number, weight_kg, reps, completed)
      VALUES (?, ?, ?, ?, 0);
    `,
    [source.workout_exercise_id, nextSetNumber, source.weight_kg, source.reps],
  );
}

export async function updateSetValues(setId, values) {
  const db = await getDatabase();
  const set = await assertSetExists(db, setId);
  const workoutExercise = await db.getFirstAsync(
    `
      SELECT exercises.tracking_mode
      FROM workout_exercises
      JOIN exercises ON exercises.id = workout_exercises.exercise_id
      WHERE workout_exercises.id = ?;
    `,
    [set.workout_exercise_id],
  );
  const trackingMode = workoutExercise?.tracking_mode || 'weighted';

  let weightKg = 0;
  let reps = 0;
  let durationSeconds = null;
  let distanceM = null;

  if (trackingMode === 'weighted') {
    weightKg = validateWeight(values.weightKg);
    reps = validateReps(values.reps);
  } else if (trackingMode === 'reps') {
    reps = validateReps(values.reps);
  } else {
    durationSeconds = validateDurationSeconds(values.durationSeconds);
  }

  return db.runAsync(
    `
      UPDATE sets
      SET weight_kg = ?, reps = ?, duration_seconds = ?, distance_m = ?, updated_at = ?
      WHERE id = ?;
    `,
    [weightKg, reps, durationSeconds, distanceM, new Date().toISOString(), setId],
  );
}

export async function updateCompletedWorkoutSets(workoutId, updates) {
  const db = await getDatabase();
  await assertWorkoutExists(db, workoutId, true);

  if (!Array.isArray(updates)) {
    throw new Error('Workout set updates are invalid.');
  }

  const normalizedUpdates = updates.map((update) => ({
    setId: update.setId,
    weightKg: update.weightKg,
    reps: update.reps,
    durationSeconds: update.durationSeconds,
  }));
  const setIds = normalizedUpdates.map((update) => update.setId);

  if (new Set(setIds).size !== setIds.length) {
    throw new Error('A workout set was included more than once.');
  }

  const setRows = await db.getAllAsync(
    `
      SELECT
        sets.id,
        sets.workout_exercise_id,
        exercises.tracking_mode
      FROM sets
      JOIN workout_exercises ON workout_exercises.id = sets.workout_exercise_id
      JOIN exercises ON exercises.id = workout_exercises.exercise_id
      WHERE workout_exercises.workout_id = ?;
    `,
    [workoutId],
  );
  const setById = new Map(setRows.map((row) => [row.id, row]));

  for (const update of normalizedUpdates) {
    const row = setById.get(update.setId);
    if (!row) {
      throw new Error('A workout set was not found.');
    }
  }

  await db.withTransactionAsync(async () => {
    const now = new Date().toISOString();
    for (const update of normalizedUpdates) {
      const row = setById.get(update.setId);
      const trackingMode = row.tracking_mode || 'weighted';
      let weightKg = 0;
      let reps = 0;
      let durationSeconds = null;
      let distanceM = null;

      if (trackingMode === 'weighted') {
        weightKg = validateWeight(update.weightKg);
        reps = validateReps(update.reps);
      } else if (trackingMode === 'reps') {
        reps = validateReps(update.reps);
      } else {
        durationSeconds = validateDurationSeconds(update.durationSeconds);
      }

      await db.runAsync(
        `
          UPDATE sets
          SET weight_kg = ?, reps = ?, duration_seconds = ?, distance_m = ?, updated_at = ?
          WHERE id = ?;
        `,
        [weightKg, reps, durationSeconds, distanceM, now, update.setId],
      );
    }
  });
}

export async function setSetCompleted(setId, completed) {
  const db = await getDatabase();
  await assertSetExists(db, setId);

  return db.runAsync(
    'UPDATE sets SET completed = ? WHERE id = ?;',
    [completed ? 1 : 0, setId],
  );
}

export async function setSetType(setId, setType) {
  const db = await getDatabase();
  await assertSetExists(db, setId);
  const validTypes = ['normal', 'warmup', 'failure'];
  const nextType = validTypes.includes(setType) ? setType : 'normal';
  return db.runAsync(
    'UPDATE sets SET set_type = ?, updated_at = ? WHERE id = ?;',
    [nextType, new Date().toISOString(), setId],
  );
}

export async function deleteSet(setId) {
  const db = await getDatabase();
  const set = await assertSetExists(db, setId);

  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM sets WHERE id = ?;', [setId]);
    await renumberSets(db, set.workout_exercise_id);
  });
}

export async function removeExerciseFromWorkout(workoutExerciseId) {
  const db = await getDatabase();
  const row = await assertWorkoutExerciseExists(db, workoutExerciseId);
  await assertWorkoutExists(db, row.workout_id, false);

  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM workout_exercises WHERE id = ?;', [workoutExerciseId]);
    await renumberWorkoutExercises(db, row.workout_id);
  });
}

export async function moveWorkoutExercise(workoutExerciseId, direction) {
  const db = await getDatabase();
  const current = await assertWorkoutExerciseExists(db, workoutExerciseId);
  await assertWorkoutExists(db, current.workout_id, false);

  const rows = await db.getAllAsync(
    'SELECT id, position FROM workout_exercises WHERE workout_id = ? ORDER BY position ASC, id ASC;',
    [current.workout_id],
  );
  const index = rows.findIndex((row) => row.id === workoutExerciseId);
  const nextIndex = direction === 'up' ? index - 1 : index + 1;

  if (index < 0 || nextIndex < 0 || nextIndex >= rows.length) {
    return;
  }

  const next = rows[nextIndex];
  await db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE workout_exercises SET position = ? WHERE id = ?;', [next.position, current.id]);
    await db.runAsync('UPDATE workout_exercises SET position = ? WHERE id = ?;', [current.position, next.id]);
  });
}

export async function updateWorkoutNotes(workoutId, notes) {
  const db = await getDatabase();
  await assertWorkoutExists(db, workoutId, false);

  return db.runAsync('UPDATE workout_sessions SET notes = ? WHERE id = ?;', [String(notes || '').trim(), workoutId]);
}

export async function updateWorkoutExerciseNotes(workoutExerciseId, notes) {
  const db = await getDatabase();
  await assertWorkoutExerciseExists(db, workoutExerciseId);

  return db.runAsync('UPDATE workout_exercises SET notes = ? WHERE id = ?;', [String(notes || '').trim(), workoutExerciseId]);
}

export async function finishWorkout(workoutId) {
  const db = await getDatabase();
  const workout = await assertWorkoutExists(db, workoutId, false);
  const finishedAt = new Date();
  const startedAt = new Date(workout.started_at);

  if (!Number.isFinite(startedAt.getTime()) || finishedAt < startedAt) {
    throw new Error('Workout dates are invalid. The session was not finished.');
  }

  return db.runAsync(
    'UPDATE workout_sessions SET finished_at = ? WHERE id = ?;',
    [finishedAt.toISOString(), workoutId],
  );
}

export async function discardActiveWorkout(workoutId) {
  const db = await getDatabase();
  await assertWorkoutExists(db, workoutId, false);

  return db.runAsync('DELETE FROM workout_sessions WHERE id = ? AND finished_at IS NULL;', [workoutId]);
}

export async function deleteCompletedWorkout(workoutId) {
  const db = await getDatabase();
  await assertWorkoutExists(db, workoutId, true);

  return db.runAsync('DELETE FROM workout_sessions WHERE id = ? AND finished_at IS NOT NULL;', [workoutId]);
}

export async function toggleExerciseFavorite(exerciseId) {
  const db = await getDatabase();
  const exercise = await assertExerciseExists(db, exerciseId);
  const nextFavoriteAt = exercise.favorite_at ? null : new Date().toISOString();
  await db.runAsync('UPDATE exercises SET favorite_at = ? WHERE id = ?;', [nextFavoriteAt, exerciseId]);
  return nextFavoriteAt;
}

export async function getHomeSummary() {
  const db = await getDatabase();
  const now = new Date();
  const weekStart = startOfWeek(now);
  const weekEnd = addDays(weekStart, 7);

  const activeSession = await db.getFirstAsync(
    `
      SELECT *
      FROM workout_sessions
      WHERE finished_at IS NULL
      ORDER BY started_at DESC
      LIMIT 1;
    `,
  );

  const finishedSessions = await db.getAllAsync(
    `
      SELECT
        workout_sessions.id,
        workout_sessions.started_at,
        workout_sessions.finished_at,
        workout_sessions.notes,
        COUNT(DISTINCT workout_exercises.id) AS exercise_count,
        COUNT(sets.id) AS set_count,
        COALESCE(SUM(CASE WHEN sets.completed = 1 THEN sets.weight_kg * sets.reps ELSE 0 END), 0) AS volume_kg
      FROM workout_sessions
      LEFT JOIN workout_exercises ON workout_exercises.workout_id = workout_sessions.id
      LEFT JOIN sets ON sets.workout_exercise_id = workout_exercises.id
      WHERE workout_sessions.finished_at IS NOT NULL
      GROUP BY workout_sessions.id
      ORDER BY workout_sessions.finished_at DESC;
    `,
  );

  const weeklyGoal = await db.getFirstAsync(
    `
      SELECT target_value
      FROM training_goals
      WHERE goal_type = 'weekly_workouts' AND status = 'active'
      ORDER BY created_at DESC, id DESC
      LIMIT 1;
    `,
  );
  const plannedSessions = weeklyGoal ? Math.ceil(Number(weeklyGoal.target_value)) : 4;

  const sessionsThisWeek = finishedSessions.filter((session) => {
    const finishedAt = new Date(session.finished_at);
    return finishedAt >= weekStart && finishedAt < weekEnd;
  });

  const weekDays = Array.from({ length: 7 }, (_, index) => {
    const date = addDays(weekStart, index);
    const hasWorkout = sessionsThisWeek.some((session) => isSameLocalDay(new Date(session.finished_at), date));
    const isToday = isSameLocalDay(date, now);

    return {
      key: toDateKey(date),
      label: date.toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 1),
      state: hasWorkout ? 'done' : isToday ? 'today' : date < startOfDay(now) ? 'missed' : 'target',
    };
  });

  const lastSession = finishedSessions[0] || null;

  return {
    todayLabel: now.toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
    }),
    activeSession: activeSession
      ? {
          ...activeSession,
          elapsedLabel: formatElapsedFromDate(activeSession.started_at, now),
        }
      : null,
    weekly: {
      completed: sessionsThisWeek.length,
      planned: plannedSessions,
      streak: calculateWeeklyStreak(finishedSessions, now, plannedSessions),
      days: weekDays,
    },
    lastSession: lastSession
      ? {
          ...lastSession,
          title: 'Logged Workout',
          relativeLabel: relativeDayLabel(lastSession.finished_at, now),
          durationLabel: formatDuration(lastSession.started_at, lastSession.finished_at),
        }
      : null,
  };
}

export async function getHistorySummary() {
  const db = await getDatabase();
  const sessions = await db.getAllAsync(
    `
      SELECT
        workout_sessions.id,
        workout_sessions.started_at,
        workout_sessions.finished_at,
        workout_sessions.notes,
        COUNT(DISTINCT workout_exercises.id) AS exercise_count,
        COUNT(sets.id) AS set_count,
        COALESCE(SUM(CASE WHEN sets.completed = 1 THEN sets.weight_kg * sets.reps ELSE 0 END), 0) AS volume_kg
      FROM workout_sessions
      LEFT JOIN workout_exercises ON workout_exercises.workout_id = workout_sessions.id
      LEFT JOIN sets ON sets.workout_exercise_id = workout_exercises.id
      WHERE workout_sessions.finished_at IS NOT NULL
      GROUP BY workout_sessions.id
      ORDER BY workout_sessions.finished_at DESC;
    `,
  );

  const exercises = await db.getAllAsync(
    `
      SELECT
        workout_exercises.id,
        workout_exercises.workout_id,
        workout_exercises.notes,
        exercises.name,
        exercises.tracking_mode,
        sets.id AS set_id,
        sets.set_number,
        sets.weight_kg,
        sets.reps,
        sets.duration_seconds,
        sets.distance_m,
        sets.completed
      FROM workout_exercises
      JOIN workout_sessions ON workout_sessions.id = workout_exercises.workout_id
      JOIN exercises ON exercises.id = workout_exercises.exercise_id
      LEFT JOIN sets ON sets.workout_exercise_id = workout_exercises.id
      WHERE workout_sessions.finished_at IS NOT NULL
      ORDER BY workout_sessions.finished_at DESC, workout_exercises.position ASC, sets.set_number ASC, sets.id ASC;
    `,
  );

  const exercisesBySession = exercises.reduce((grouped, row) => {
    if (!grouped[row.workout_id]) {
      grouped[row.workout_id] = new Map();
    }
    const sessionExercises = grouped[row.workout_id];
    if (!sessionExercises.has(row.id)) {
      sessionExercises.set(row.id, {
        id: row.id,
        workout_id: row.workout_id,
        notes: row.notes,
        name: row.name,
        tracking_mode: row.tracking_mode,
        sets: [],
      });
    }

    if (row.set_id !== null) {
      sessionExercises.get(row.id).sets.push({
        id: row.set_id,
        set_number: row.set_number,
        weight_kg: row.weight_kg,
        reps: row.reps,
        duration_seconds: row.duration_seconds,
        distance_m: row.distance_m,
        tracking_mode: row.tracking_mode,
        completed: row.completed,
      });
    }
    return grouped;
  }, {});

  const bySession = Object.fromEntries(
    Object.entries(exercisesBySession).map(([workoutId, sessionExercises]) => [
      workoutId,
      Array.from(sessionExercises.values()).map((exercise) => ({
        ...exercise,
        set_count: exercise.sets.length,
      })),
    ]),
  );

  return sessions.map((session) => ({
    ...session,
    dateLabel: new Date(session.finished_at).toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    }),
    durationLabel: formatDuration(session.started_at, session.finished_at),
    exercises: bySession[session.id] || [],
  }));
}

export async function getProgressSummary(range = '3M', exerciseId = null) {
  const db = await getDatabase();
  const since = getProgressRangeStart(range);
  const totals = await db.getFirstAsync(
    `
      SELECT
        COUNT(DISTINCT workout_sessions.id) AS workouts,
        COUNT(CASE WHEN sets.completed = 1 THEN 1 END) AS completed_sets,
        COALESCE(SUM(CASE WHEN sets.completed = 1 THEN sets.weight_kg * sets.reps ELSE 0 END), 0) AS volume_kg
      FROM workout_sessions
      LEFT JOIN workout_exercises ON workout_exercises.workout_id = workout_sessions.id
      LEFT JOIN sets ON sets.workout_exercise_id = workout_exercises.id
      WHERE workout_sessions.finished_at IS NOT NULL
        AND (? IS NULL OR workout_sessions.finished_at >= ?);
    `,
    [since, since],
  );

  const exerciseProgress = await db.getAllAsync(
    `
      SELECT
        exercises.id,
        exercises.name,
        exercises.muscle_group,
        exercises.tracking_mode,
        COUNT(CASE WHEN sets.completed = 1 AND workout_sessions.finished_at IS NOT NULL THEN 1 END) AS completed_sets,
        COALESCE(SUM(CASE WHEN sets.completed = 1 AND workout_sessions.finished_at IS NOT NULL THEN sets.weight_kg * sets.reps ELSE 0 END), 0) AS volume_kg,
        COALESCE(MAX(CASE WHEN sets.completed = 1 AND workout_sessions.finished_at IS NOT NULL THEN sets.weight_kg END), 0) AS best_weight_kg,
        COALESCE(MAX(CASE WHEN sets.completed = 1 AND workout_sessions.finished_at IS NOT NULL THEN sets.reps END), 0) AS best_reps,
        COALESCE(MAX(CASE WHEN sets.completed = 1 AND workout_sessions.finished_at IS NOT NULL AND sets.weight_kg > 0 AND sets.reps > 0 THEN sets.weight_kg * (1.0 + sets.reps / 30.0) ELSE 0 END), 0) AS best_e1rm,
        COALESCE(MAX(CASE WHEN sets.completed = 1 AND workout_sessions.finished_at IS NOT NULL THEN sets.duration_seconds END), 0) AS best_duration_seconds,
        COALESCE(SUM(CASE WHEN sets.completed = 1 AND workout_sessions.finished_at IS NOT NULL THEN sets.reps ELSE 0 END), 0) AS total_reps,
        COALESCE(SUM(CASE WHEN sets.completed = 1 AND workout_sessions.finished_at IS NOT NULL THEN sets.duration_seconds ELSE 0 END), 0) AS total_duration_seconds
      FROM exercises
      LEFT JOIN workout_exercises ON workout_exercises.exercise_id = exercises.id
      LEFT JOIN workout_sessions ON workout_sessions.id = workout_exercises.workout_id
      LEFT JOIN sets ON sets.workout_exercise_id = workout_exercises.id
      WHERE workout_sessions.finished_at IS NOT NULL
        AND workout_sessions.finished_at >= COALESCE(?, workout_sessions.finished_at)
      GROUP BY exercises.id
      HAVING completed_sets > 0
      ORDER BY volume_kg DESC, completed_sets DESC
      LIMIT 8;
    `,
    [since],
  );

  const recentVolume = await db.getAllAsync(
    `
      SELECT
        workout_sessions.finished_at,
        COALESCE(SUM(CASE WHEN sets.completed = 1 THEN sets.weight_kg * sets.reps ELSE 0 END), 0) AS volume_kg
      FROM workout_sessions
      LEFT JOIN workout_exercises ON workout_exercises.workout_id = workout_sessions.id
      LEFT JOIN sets ON sets.workout_exercise_id = workout_exercises.id
      WHERE workout_sessions.finished_at IS NOT NULL
        AND (? IS NULL OR workout_sessions.finished_at >= ?)
      GROUP BY workout_sessions.id
      ORDER BY workout_sessions.finished_at DESC
      LIMIT 6;
    `,
    [since, since],
  );

  const exerciseHistory = exerciseId
    ? await db.getAllAsync(
        `
          SELECT
            workout_sessions.id AS workout_id,
            workout_sessions.finished_at,
            MAX(sets.weight_kg) AS best_weight_kg,
            MAX(sets.reps) AS best_reps,
            MAX(sets.duration_seconds) AS best_duration_seconds,
            MAX(sets.distance_m) AS best_distance_m,
            MAX(CASE WHEN sets.weight_kg > 0 AND sets.reps > 0 THEN sets.weight_kg * (1.0 + sets.reps / 30.0) ELSE 0 END) AS best_e1rm,
            COALESCE(SUM(sets.weight_kg * sets.reps), 0) AS volume_kg
          FROM sets
          JOIN workout_exercises ON workout_exercises.id = sets.workout_exercise_id
          JOIN workout_sessions ON workout_sessions.id = workout_exercises.workout_id
          WHERE workout_exercises.exercise_id = ?
            AND sets.completed = 1
            AND workout_sessions.finished_at IS NOT NULL
            AND (? IS NULL OR workout_sessions.finished_at >= ?)
          GROUP BY workout_sessions.id
          ORDER BY workout_sessions.finished_at DESC
          LIMIT 6;
        `,
        [exerciseId, since, since],
      )
    : [];

  const progressExerciseIds = exerciseProgress.map((exercise) => exercise.id);
  const trendRows = progressExerciseIds.length
    ? await db.getAllAsync(
        `
          SELECT
            workout_exercises.exercise_id,
            workout_sessions.id AS workout_id,
            workout_sessions.finished_at,
            MAX(sets.weight_kg) AS best_weight_kg,
            MAX(sets.reps) AS best_reps,
            MAX(sets.duration_seconds) AS best_duration_seconds,
            MAX(CASE WHEN sets.weight_kg > 0 AND sets.reps > 0 THEN sets.weight_kg * (1.0 + sets.reps / 30.0) ELSE 0 END) AS best_e1rm
          FROM sets
          JOIN workout_exercises ON workout_exercises.id = sets.workout_exercise_id
          JOIN workout_sessions ON workout_sessions.id = workout_exercises.workout_id
          WHERE sets.completed = 1
            AND workout_sessions.finished_at IS NOT NULL
            AND (? IS NULL OR workout_sessions.finished_at >= ?)
            AND workout_exercises.exercise_id IN (${progressExerciseIds.map(() => '?').join(',')})
          GROUP BY workout_exercises.exercise_id, workout_sessions.id
          ORDER BY workout_sessions.finished_at ASC, workout_sessions.id ASC;
        `,
        [since, since, ...progressExerciseIds],
      )
    : [];

  const trendByExercise = new Map();
  trendRows.forEach((row) => {
    if (!trendByExercise.has(row.exercise_id)) {
      trendByExercise.set(row.exercise_id, []);
    }
    const date = new Date(row.finished_at);
    trendByExercise.get(row.exercise_id).push({
      workoutId: Number(row.workout_id),
      finishedAt: row.finished_at,
      label: date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      title: date.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
      bestWeightKg: Number(row.best_weight_kg || 0),
      bestReps: Number(row.best_reps || 0),
      bestDurationSeconds: Number(row.best_duration_seconds || 0),
      bestE1rm: Number(row.best_e1rm || 0),
    });
  });

  const exerciseProgressWithTrend = exerciseProgress.map((exercise) => {
    const mode = exercise.tracking_mode || 'weighted';
    const trend = trendByExercise.get(exercise.id) || [];
    return {
      ...exercise,
      trend: trend.map((point) => ({
        ...point,
        value: selectProgressMetric(mode, point),
      })),
    };
  });

  const exerciseSetScatter = exerciseId
    ? await db.getAllAsync(
        `
          SELECT
            sets.set_number,
            sets.weight_kg,
            sets.reps,
            sets.duration_seconds,
            workout_sessions.id AS workout_id,
            workout_sessions.finished_at
          FROM sets
          JOIN workout_exercises ON workout_exercises.id = sets.workout_exercise_id
          JOIN workout_sessions ON workout_sessions.id = workout_exercises.workout_id
          WHERE workout_exercises.exercise_id = ?
            AND sets.completed = 1
            AND workout_sessions.finished_at IS NOT NULL
            AND (? IS NULL OR workout_sessions.finished_at >= ?)
          ORDER BY workout_sessions.finished_at ASC, workout_sessions.id ASC, sets.set_number ASC, sets.id ASC;
        `,
        [exerciseId, since, since],
      )
    : [];

  const exerciseHistoryWithMetrics = exerciseHistory.reverse().map((row) => {
    const mode = exerciseProgress.find((exercise) => exercise.id === exerciseId)?.tracking_mode || 'weighted';
    const date = new Date(row.finished_at);
    const normalized = {
      ...row,
      bestWeightKg: Number(row.best_weight_kg || 0),
      bestReps: Number(row.best_reps || 0),
      bestDurationSeconds: Number(row.best_duration_seconds || 0),
      bestE1rm: Number(row.best_e1rm || 0),
      volumeKg: Number(row.volume_kg || 0),
      title: date.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
      label: date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    };
    return {
      ...normalized,
      value: selectProgressMetric(mode, normalized),
    };
  });

  return {
    totals,
    exerciseProgress: exerciseProgressWithTrend,
    recentVolume: recentVolume.reverse().map((row) => ({
      ...row,
      label: new Date(row.finished_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      title: new Date(row.finished_at).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
    })),
    exerciseHistory: exerciseHistoryWithMetrics,
    exerciseSetScatter: exerciseSetScatter.map((row) => ({
      workoutId: Number(row.workout_id),
      finishedAt: row.finished_at,
      setNumber: Number(row.set_number || 0),
      weightKg: Number(row.weight_kg || 0),
      reps: Number(row.reps || 0),
      durationSeconds: Number(row.duration_seconds || 0),
    })),
  };
}

function selectProgressMetric(mode, row) {
  if (mode === 'weighted') {
    return Number(row.bestE1rm || row.bestWeightKg || 0);
  }
  if (mode === 'reps') {
    return Number(row.bestReps || 0);
  }
  return Number(row.bestDurationSeconds || 0);
}

export async function getExerciseLibrarySummary() {
  const db = await getDatabase();

  return db.getAllAsync(
    `
      SELECT
        exercises.id,
        exercises.name,
        exercises.muscle_group,
        exercises.equipment,
        exercises.tracking_mode,
        exercises.is_custom,
        exercises.favorite_at,
        COUNT(DISTINCT workout_exercises.workout_id) AS workout_count,
        COUNT(CASE WHEN sets.completed = 1 THEN 1 END) AS completed_sets,
        COALESCE(MAX(CASE WHEN sets.completed = 1 THEN sets.weight_kg END), 0) AS best_weight_kg,
        COALESCE(MAX(CASE WHEN sets.completed = 1 THEN sets.duration_seconds END), 0) AS best_duration_seconds
      FROM exercises
      LEFT JOIN workout_exercises ON workout_exercises.exercise_id = exercises.id
      LEFT JOIN sets ON sets.workout_exercise_id = workout_exercises.id
      WHERE exercises.archived_at IS NULL
      GROUP BY exercises.id
      ORDER BY completed_sets DESC, exercises.name ASC;
    `,
  );
}

export async function addExerciseToActiveWorkout(exerciseId) {
  const session = await findOrCreateActiveWorkout();
  return addExerciseToWorkout(session.id, exerciseId);
}

export async function createCustomExercise({ name, muscleGroup, equipment, trackingMode }) {
  const db = await getDatabase();
  const cleanName = String(name || '').trim();
  const cleanMuscle = String(muscleGroup || '').trim() || 'Custom';
  const cleanEquipment = String(equipment || '').trim() || null;
  const cleanTrackingMode = trackingMode && Object.values(EXERCISE_TRACKING_MODES).includes(trackingMode)
    ? trackingMode
    : 'weighted';

  if (!cleanName) {
    throw new Error('Exercise name is required.');
  }
  if (cleanName.length > 80) {
    throw new Error('Exercise name is too long. Keep it under 80 characters.');
  }

  const existing = await db.getFirstAsync(
    'SELECT * FROM exercises WHERE lower(name) = lower(?) AND archived_at IS NULL LIMIT 1;',
    [cleanName],
  );

  if (existing) {
    return existing;
  }

  const result = await db.runAsync(
    'INSERT INTO exercises (name, muscle_group, equipment, tracking_mode, is_custom) VALUES (?, ?, ?, ?, 1);',
    [cleanName, cleanMuscle, cleanEquipment, cleanTrackingMode],
  );

  return db.getFirstAsync('SELECT * FROM exercises WHERE id = ?;', [result.lastInsertRowId]);
}

export async function updateExercise(exerciseId, { name, muscleGroup, equipment, trackingMode }) {
  const db = await getDatabase();
  const exercise = await assertExerciseExists(db, exerciseId);

  const cleanName = String(name || '').trim();
  const cleanMuscle = String(muscleGroup || '').trim() || 'Custom';
  const cleanEquipment = String(equipment || '').trim() || null;
  const cleanTrackingMode = trackingMode && Object.values(EXERCISE_TRACKING_MODES).includes(trackingMode)
    ? trackingMode
    : exercise.tracking_mode;

  if (!cleanName) {
    throw new Error('Exercise name is required.');
  }
  if (cleanName.length > 80) {
    throw new Error('Exercise name is too long. Keep it under 80 characters.');
  }

  const duplicate = await db.getFirstAsync(
    'SELECT id FROM exercises WHERE id != ? AND lower(name) = lower(?) AND archived_at IS NULL LIMIT 1;',
    [exerciseId, cleanName],
  );
  if (duplicate) {
    throw new Error('Another active exercise already uses that name.');
  }

  await db.runAsync(
    'UPDATE exercises SET name = ?, muscle_group = ?, equipment = ?, tracking_mode = ? WHERE id = ?;',
    [cleanName, cleanMuscle, cleanEquipment, cleanTrackingMode, exerciseId],
  );

  return db.getFirstAsync('SELECT * FROM exercises WHERE id = ?;', [exerciseId]);
}

export async function archiveCustomExercise(exerciseId) {
  const db = await getDatabase();
  const exercise = await assertExerciseExists(db, exerciseId);

  if (!exercise.is_custom) {
    throw new Error('Starter exercises cannot be archived.');
  }

  return db.runAsync('UPDATE exercises SET archived_at = ? WHERE id = ?;', [new Date().toISOString(), exerciseId]);
}

export async function listWorkoutTemplates() {
  const db = await getDatabase();
  const templates = await db.getAllAsync(
    `
      SELECT
        workout_templates.*,
        COUNT(template_exercises.id) AS exercise_count
      FROM workout_templates
      LEFT JOIN template_exercises ON template_exercises.template_id = workout_templates.id
      GROUP BY workout_templates.id
      ORDER BY workout_templates.updated_at DESC, workout_templates.id DESC;
    `,
  );

  const templateIds = templates.map((template) => template.id);
  const exercises = templateIds.length
    ? await db.getAllAsync(
        `
          SELECT
            template_exercises.*,
            exercises.name,
            exercises.muscle_group
          FROM template_exercises
          JOIN exercises ON exercises.id = template_exercises.exercise_id
          WHERE template_exercises.template_id IN (${templateIds.map(() => '?').join(',')})
          ORDER BY template_exercises.position ASC, template_exercises.id ASC;
        `,
        templateIds,
      )
    : [];

  const byTemplate = exercises.reduce((grouped, row) => {
    if (!grouped[row.template_id]) {
      grouped[row.template_id] = [];
    }
    grouped[row.template_id].push(row);
    return grouped;
  }, {});

  return templates.map((template) => ({
    ...template,
    exercises: byTemplate[template.id] || [],
  }));
}

export async function createTemplateFromWorkout(workoutId, name) {
  const db = await getDatabase();
  const workout = await assertWorkoutExists(db, workoutId, true);
  const cleanName = String(name || '').trim() || `Template ${new Date(workout.finished_at).toLocaleDateString()}`;

  const sourceExercises = await db.getAllAsync(
    `
      SELECT id, exercise_id, position, notes
      FROM workout_exercises
      WHERE workout_id = ?
      ORDER BY position ASC, id ASC;
    `,
    [workoutId],
  );

  if (!sourceExercises.length) {
    throw new Error('A template needs at least one exercise.');
  }

  let templateId;
  await db.withTransactionAsync(async () => {
    const result = await db.runAsync(
      'INSERT INTO workout_templates (name, notes, updated_at) VALUES (?, ?, ?);',
      [cleanName, workout.notes || '', new Date().toISOString()],
    );
    templateId = result.lastInsertRowId;

    for (const exercise of sourceExercises) {
      const completedSets = await db.getAllAsync(
        `
          SELECT weight_kg, reps
          FROM sets
          WHERE workout_exercise_id = ? AND completed = 1
          ORDER BY set_number ASC, id ASC;
        `,
        [exercise.id],
      );
      const fallbackSets = await db.getAllAsync(
        'SELECT weight_kg, reps FROM sets WHERE workout_exercise_id = ? ORDER BY set_number ASC, id ASC;',
        [exercise.id],
      );
      const sets = completedSets.length ? completedSets : fallbackSets;
      const firstSet = sets[0] || { reps: null, weight_kg: null };

      await db.runAsync(
        `
          INSERT INTO template_exercises
            (template_id, exercise_id, position, notes, planned_sets, target_reps, target_weight_kg)
          VALUES (?, ?, ?, ?, ?, ?, ?);
        `,
        [
          templateId,
          exercise.exercise_id,
          exercise.position,
          exercise.notes || '',
          Math.max(1, sets.length || 3),
          firstSet.reps ? String(firstSet.reps) : '',
          firstSet.weight_kg ?? null,
        ],
      );
    }
  });

  return templateId;
}

export async function saveTemplate({ id = null, name, notes = '', exercises = [] }) {
  const db = await getDatabase();
  const cleanName = String(name || '').trim();
  if (!cleanName) {
    throw new Error('Template name is required.');
  }
  if (!Array.isArray(exercises) || exercises.length === 0) {
    throw new Error('Add at least one exercise to the template.');
  }

  let targetId = id;
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    if (targetId) {
      await db.runAsync(
        'UPDATE workout_templates SET name = ?, notes = ?, updated_at = ? WHERE id = ?;',
        [cleanName, String(notes || '').trim(), now, targetId],
      );
      await db.runAsync('DELETE FROM template_exercises WHERE template_id = ?;', [targetId]);
    } else {
      const result = await db.runAsync(
        'INSERT INTO workout_templates (name, notes, updated_at) VALUES (?, ?, ?);',
        [cleanName, String(notes || '').trim(), now],
      );
      targetId = result.lastInsertRowId;
    }

    let position = 0;
    for (const item of exercises) {
      const plannedSets = Math.max(1, Math.min(20, Number.parseInt(item.plannedSets, 10) || 3));
      const targetReps = String(item.targetReps || '').trim();
      await db.runAsync(
        `
          INSERT INTO template_exercises
            (template_id, exercise_id, position, notes, planned_sets, target_reps, target_weight_kg)
          VALUES (?, ?, ?, ?, ?, ?, ?);
        `,
        [
          targetId,
          item.exerciseId,
          position,
          String(item.notes || '').trim(),
          plannedSets,
          targetReps,
          item.targetWeightKg ?? null,
        ],
      );
      position += 1;
    }
  });

  return targetId;
}

export async function startWorkoutFromTemplate(templateId) {
  const db = await getDatabase();
  const template = await db.getFirstAsync('SELECT * FROM workout_templates WHERE id = ?;', [templateId]);
  if (!template) {
    throw new Error('Template was not found.');
  }

  const active = await db.getFirstAsync(
    'SELECT * FROM workout_sessions WHERE finished_at IS NULL ORDER BY started_at DESC LIMIT 1;',
  );
  if (active) {
    throw new Error('Finish or discard the active workout before starting a template.');
  }

  const templateExercises = await db.getAllAsync(
    'SELECT * FROM template_exercises WHERE template_id = ? ORDER BY position ASC, id ASC;',
    [templateId],
  );

  if (!templateExercises.length) {
    throw new Error('This template has no exercises.');
  }

  let workoutId;
  await db.withTransactionAsync(async () => {
    const sessionResult = await db.runAsync(
      'INSERT INTO workout_sessions (started_at, notes) VALUES (?, ?);',
      [new Date().toISOString(), template.notes || `Started from template: ${template.name}`],
    );
    workoutId = sessionResult.lastInsertRowId;

    for (const exercise of templateExercises) {
      const exerciseResult = await db.runAsync(
        'INSERT INTO workout_exercises (workout_id, exercise_id, position, notes) VALUES (?, ?, ?, ?);',
        [workoutId, exercise.exercise_id, exercise.position, exercise.notes || ''],
      );
      const plannedSets = Math.max(1, Number(exercise.planned_sets || 1));
      const targetReps = Number.parseInt(exercise.target_reps, 10);
      const reps = Number.isFinite(targetReps) ? targetReps : 0;
      const weight = Number.isFinite(Number(exercise.target_weight_kg)) ? Number(exercise.target_weight_kg) : 0;

      for (let index = 0; index < plannedSets; index += 1) {
        await db.runAsync(
          `
            INSERT INTO sets (workout_exercise_id, set_number, weight_kg, reps, completed)
            VALUES (?, ?, ?, ?, 0);
          `,
          [exerciseResult.lastInsertRowId, index + 1, weight, reps],
        );
      }
    }
  });

  return workoutId;
}

export async function deleteWorkoutTemplate(templateId) {
  const db = await getDatabase();
  return db.runAsync('DELETE FROM workout_templates WHERE id = ?;', [templateId]);
}

export async function getGoalSummary() {
  const db = await getDatabase();
  return db.getAllAsync(
    `
      SELECT training_goals.*, exercises.name AS exercise_name
      FROM training_goals
      LEFT JOIN exercises ON exercises.id = training_goals.exercise_id
      ORDER BY status ASC, created_at DESC;
    `,
  );
}

export async function createTrainingGoal({ exerciseId, goalType, targetValue, targetReps, notes }) {
  const db = await getDatabase();
  const parsedTarget = Number(String(targetValue || '').replace(',', '.'));
  if (!Number.isFinite(parsedTarget) || parsedTarget <= 0) {
    throw new Error('Goal target must be a positive number.');
  }

  if (exerciseId) {
    await assertExerciseExists(db, exerciseId);
  }

  return db.runAsync(
    `
      INSERT INTO training_goals (exercise_id, goal_type, target_value, target_reps, notes)
      VALUES (?, ?, ?, ?, ?);
    `,
    [
      exerciseId || null,
      goalType === 'weekly_workouts' ? 'weekly_workouts' : 'exercise_weight',
      parsedTarget,
      targetReps ? validateReps(targetReps) : null,
      String(notes || '').trim(),
    ],
  );
}

export async function completeTrainingGoal(goalId) {
  const db = await getDatabase();
  return db.runAsync(
    "UPDATE training_goals SET status = 'complete', completed_at = ? WHERE id = ?;",
    [new Date().toISOString(), goalId],
  );
}

export async function repeatWorkoutFromSession(sourceWorkoutId) {
  const db = await getDatabase();
  await assertWorkoutExists(db, sourceWorkoutId, true);

  const sourceExercises = await db.getAllAsync(
    `
      SELECT id, exercise_id, position
      FROM workout_exercises
      WHERE workout_id = ?
      ORDER BY position ASC, id ASC;
    `,
    [sourceWorkoutId],
  );

  if (!sourceExercises.length) {
    throw new Error('This workout has no exercises to repeat.');
  }

  let newWorkoutId;
  await db.withTransactionAsync(async () => {
    const active = await db.getFirstAsync(
      'SELECT id FROM workout_sessions WHERE finished_at IS NULL LIMIT 1;',
    );
    if (active) {
      throw new Error('Finish or discard the active workout before repeating a workout.');
    }

    const sessionResult = await db.runAsync(
      'INSERT INTO workout_sessions (started_at, notes) VALUES (?, ?);',
      [new Date().toISOString(), `Repeated from workout #${sourceWorkoutId}`],
    );
    newWorkoutId = sessionResult.lastInsertRowId;

    for (const sourceExercise of sourceExercises) {
      const exerciseResult = await db.runAsync(
        'INSERT INTO workout_exercises (workout_id, exercise_id, position) VALUES (?, ?, ?);',
        [newWorkoutId, sourceExercise.exercise_id, sourceExercise.position],
      );

      const sourceSets = await db.getAllAsync(
        `
          SELECT set_number, weight_kg, reps
          FROM sets
          WHERE workout_exercise_id = ?
          ORDER BY set_number ASC;
        `,
        [sourceExercise.id],
      );

      for (const set of sourceSets) {
        await db.runAsync(
          `
            INSERT INTO sets (workout_exercise_id, set_number, weight_kg, reps, completed)
            VALUES (?, ?, ?, ?, 0);
          `,
          [exerciseResult.lastInsertRowId, set.set_number, set.weight_kg, set.reps],
        );
      }
    }
  });

  return newWorkoutId;
}

export async function getSettingsSummary() {
  const db = await getDatabase();
  const unit = await getWeightUnitPreference();
  const defaultRestSeconds = await getDefaultRestSeconds();
  const counts = await db.getFirstAsync(
    `
      SELECT
        (SELECT COUNT(*) FROM exercises) AS exercise_count,
        (SELECT COUNT(*) FROM workout_sessions WHERE finished_at IS NOT NULL) AS finished_workouts,
        (SELECT COUNT(*) FROM workout_sessions WHERE finished_at IS NULL) AS active_workouts,
        (SELECT COUNT(*) FROM sets WHERE completed = 1) AS completed_sets;
    `,
  );

  return {
    unit,
    defaultRestSeconds,
    counts,
    database: 'replog.db',
  };
}

function formatPrevious(rows = []) {
  if (!rows.length) {
    return 'No prior completed sets';
  }

  return rows
    .slice(0, 3)
    .map((row) => `${formatWeight(row.weight_kg)} x ${row.reps}`)
    .join(', ');
}

function validateWeight(value) {
  const clean = String(value ?? '').trim().replace(',', '.');
  if (!clean) {
    throw new Error('Weight is required. Use 0 for bodyweight or warm-up sets.');
  }

  const parsed = Number(clean);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error('Weight must be a non-negative number.');
  }
  if (parsed > 1500) {
    throw new Error('Weight looks unusually high. Check the value before saving.');
  }

  return parsed;
}

function validateReps(value) {
  const clean = String(value ?? '').trim();
  if (!clean) {
    throw new Error('Reps are required.');
  }
  if (!/^\d+$/.test(clean)) {
    throw new Error('Reps must be a whole number.');
  }

  const parsed = Number.parseInt(clean, 10);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error('Reps must be zero or greater.');
  }
  if (parsed > 500) {
    throw new Error('Reps looks unusually high. Check the value before saving.');
  }

  return parsed;
}

function validateDurationSeconds(value) {
  const clean = String(value ?? '').trim();
  if (!clean) {
    throw new Error('Duration is required.');
  }
  const seconds = parseDuration(clean);
  if (!Number.isFinite(seconds) || seconds < 0) {
    throw new Error('Duration must be a positive number of seconds.');
  }
  if (seconds > 86400) {
    throw new Error('Duration looks unusually high. Check the value before saving.');
  }
  return seconds;
}

function parseDuration(value) {
  const clean = String(value ?? '').trim();
  if (!clean) {
    return NaN;
  }
  // Accept plain seconds ("90") or mm:ss ("2:30").
  const parts = clean.split(':');
  if (parts.length === 2) {
    const minutes = Number.parseInt(parts[0], 10);
    const seconds = Number.parseInt(parts[1], 10);
    if (!Number.isFinite(minutes) || !Number.isFinite(seconds) || seconds < 0 || seconds > 59) {
      return NaN;
    }
    return minutes * 60 + seconds;
  }
  const parsed = Number(clean);
  return Number.isFinite(parsed) ? parsed : NaN;
}

async function assertWorkoutExists(db, workoutId, shouldBeFinished) {
  const workout = await db.getFirstAsync('SELECT * FROM workout_sessions WHERE id = ?;', [workoutId]);
  if (!workout) {
    throw new Error('Workout was not found.');
  }
  if (shouldBeFinished && !workout.finished_at) {
    throw new Error('Only completed workouts can be deleted from history.');
  }
  if (!shouldBeFinished && workout.finished_at) {
    throw new Error('This workout is already finished.');
  }
  return workout;
}

async function assertExerciseExists(db, exerciseId) {
  const exercise = await db.getFirstAsync('SELECT * FROM exercises WHERE id = ? AND archived_at IS NULL;', [exerciseId]);
  if (!exercise) {
    throw new Error('Exercise was not found or has been archived.');
  }
  return exercise;
}

async function assertWorkoutExerciseExists(db, workoutExerciseId) {
  const row = await db.getFirstAsync('SELECT * FROM workout_exercises WHERE id = ?;', [workoutExerciseId]);
  if (!row) {
    throw new Error('Workout exercise was not found.');
  }
  return row;
}

async function assertSetExists(db, setId) {
  const set = await db.getFirstAsync('SELECT * FROM sets WHERE id = ?;', [setId]);
  if (!set) {
    throw new Error('Set was not found.');
  }
  return set;
}

async function renumberSets(db, workoutExerciseId) {
  const sets = await db.getAllAsync(
    'SELECT id FROM sets WHERE workout_exercise_id = ? ORDER BY set_number ASC, id ASC;',
    [workoutExerciseId],
  );

  for (const [index, set] of sets.entries()) {
    await db.runAsync('UPDATE sets SET set_number = ? WHERE id = ?;', [index + 1, set.id]);
  }
}

async function renumberWorkoutExercises(db, workoutId) {
  const rows = await db.getAllAsync(
    'SELECT id FROM workout_exercises WHERE workout_id = ? ORDER BY position ASC, id ASC;',
    [workoutId],
  );

  for (const [index, row] of rows.entries()) {
    await db.runAsync('UPDATE workout_exercises SET position = ? WHERE id = ?;', [index, row.id]);
  }
}

function formatWeight(weight) {
  const rounded = Math.round(Number(weight) * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function startOfWeek(date) {
  const next = startOfDay(date);
  const day = next.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  next.setDate(next.getDate() + diff);
  return next;
}

function startOfDay(date) {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function getProgressRangeStart(range) {
  const date = new Date();
  if (range === 'ALL') {
    return null;
  }

  const daysByRange = { '7D': 7, '30D': 30, '90D': 90 };
  if (daysByRange[range]) {
    date.setDate(date.getDate() - daysByRange[range]);
    return date.toISOString();
  }

  const dayOfMonth = date.getDate();
  date.setDate(1);
  if (range === '1M') {
    date.setMonth(date.getMonth() - 1);
  } else if (range === '3M') {
    date.setMonth(date.getMonth() - 3);
  } else if (range === '6M') {
    date.setMonth(date.getMonth() - 6);
  } else if (range === '1Y') {
    date.setFullYear(date.getFullYear() - 1);
  } else {
    throw new Error(`Unsupported progress range: ${range}`);
  }

  const lastDayOfMonth = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  date.setDate(Math.min(dayOfMonth, lastDayOfMonth));
  return date.toISOString();
}

function toDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function isSameLocalDay(left, right) {
  return toDateKey(left) === toDateKey(right);
}

function formatElapsedFromDate(startedAt, now) {
  const elapsedMs = Math.max(0, now.getTime() - new Date(startedAt).getTime());
  const minutes = Math.floor(elapsedMs / 60000);
  if (minutes < 60) {
    return `${minutes}m elapsed`;
  }

  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return `${hours}h ${remainingMinutes}m elapsed`;
}

function formatDuration(startedAt, finishedAt) {
  const durationMs = Math.max(0, new Date(finishedAt).getTime() - new Date(startedAt).getTime());
  const minutes = Math.max(1, Math.round(durationMs / 60000));
  if (minutes < 60) {
    return `${minutes}m`;
  }

  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return remainingMinutes ? `${hours}h ${remainingMinutes}m` : `${hours}h`;
}

function relativeDayLabel(dateValue, now) {
  const date = new Date(dateValue);
  const today = startOfDay(now);
  const target = startOfDay(date);
  const diffDays = Math.round((today.getTime() - target.getTime()) / 86400000);

  if (diffDays === 0) {
    return 'Last Trained Today';
  }
  if (diffDays === 1) {
    return 'Last Trained Yesterday';
  }
  return `Last Trained ${date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
}

function calculateWeeklyStreak(finishedSessions, now, weeklyTarget) {
  let streak = 0;
  let cursor = startOfWeek(now);

  while (true) {
    const weekStart = new Date(cursor);
    const weekEnd = addDays(weekStart, 7);
    const sessionsThisWeek = finishedSessions.filter((session) => {
      const finishedAt = new Date(session.finished_at);
      return finishedAt >= weekStart && finishedAt < weekEnd;
    });

    if (sessionsThisWeek.length < weeklyTarget) {
      break;
    }

    streak += 1;
    cursor = addDays(cursor, -7);
  }

  return streak;
}
