import { getDatabase } from '../db/database';

export async function getRecentWorkouts(limit = 6) {
  const db = await getDatabase();
  const safeLimit = Math.max(1, Math.min(20, Number(limit) || 6));
  const rows = await db.getAllAsync(
    `
      SELECT
        workout_sessions.id,
        workout_sessions.started_at,
        workout_sessions.finished_at,
        COUNT(DISTINCT workout_exercises.id) AS exercise_count,
        COUNT(CASE WHEN sets.completed = 1 THEN 1 END) AS completed_sets,
        COUNT(sets.id) AS total_sets,
        COALESCE(SUM(CASE WHEN sets.completed = 1 THEN sets.weight_kg * sets.reps ELSE 0 END), 0) AS volume_kg
      FROM workout_sessions
      LEFT JOIN workout_exercises ON workout_exercises.workout_id = workout_sessions.id
      LEFT JOIN sets ON sets.workout_exercise_id = workout_exercises.id
      WHERE workout_sessions.finished_at IS NOT NULL
      GROUP BY workout_sessions.id
      ORDER BY workout_sessions.finished_at DESC
      LIMIT ?;
    `,
    [safeLimit],
  );

  return rows.map((row) => ({
    id: row.id,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    dateLabel: new Date(row.finished_at).toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    }),
    durationLabel: formatWorkoutDuration(row.started_at, row.finished_at),
    exerciseCount: Number(row.exercise_count || 0),
    completedSets: Number(row.completed_sets || 0),
    totalSets: Number(row.total_sets || 0),
    volumeKg: Number(row.volume_kg || 0),
  }));
}

export async function getWorkoutAnalysis(workoutId) {
  const db = await getDatabase();
  const session = await db.getFirstAsync(
    'SELECT * FROM workout_sessions WHERE id = ?;',
    [workoutId],
  );

  if (!session) {
    throw new Error('Workout not found.');
  }

  const exercises = await db.getAllAsync(
    `
      SELECT
        workout_exercises.id,
        workout_exercises.workout_id,
        workout_exercises.position,
        workout_exercises.notes,
        exercises.id AS exercise_id,
        exercises.name,
        exercises.muscle_group,
        exercises.tracking_mode
      FROM workout_exercises
      JOIN exercises ON exercises.id = workout_exercises.exercise_id
      WHERE workout_exercises.workout_id = ?
      ORDER BY workout_exercises.position ASC, workout_exercises.id ASC;
    `,
    [workoutId],
  );

  const workoutExerciseIds = exercises.map((exercise) => exercise.id);
  const setRows = workoutExerciseIds.length
    ? await db.getAllAsync(
        `
          SELECT
            id,
            workout_exercise_id,
            set_number,
            weight_kg,
            reps,
            duration_seconds,
            completed
          FROM sets
          WHERE workout_exercise_id IN (${workoutExerciseIds.map(() => '?').join(',')})
          ORDER BY workout_exercise_id ASC, set_number ASC, id ASC;
        `,
        workoutExerciseIds,
      )
    : [];

  const setsByExercise = new Map();
  setRows.forEach((row) => {
    if (!setsByExercise.has(row.workout_exercise_id)) {
      setsByExercise.set(row.workout_exercise_id, []);
    }
    setsByExercise.get(row.workout_exercise_id).push({
      id: row.id,
      workoutExerciseId: row.workout_exercise_id,
      setNumber: Number(row.set_number || 0),
      weightKg: Number(row.weight_kg || 0),
      reps: Number(row.reps || 0),
      durationSeconds: Number(row.duration_seconds || 0),
      completed: Boolean(row.completed),
    });
  });

  const exerciseIds = Array.from(new Set(exercises.map((exercise) => exercise.exercise_id)));
  const historyRows = exerciseIds.length
    ? await db.getAllAsync(
        `
          SELECT
            workout_sessions.id AS workout_id,
            workout_sessions.finished_at,
            workout_exercises.exercise_id,
            sets.weight_kg,
            sets.reps,
            sets.duration_seconds
          FROM sets
          JOIN workout_exercises ON workout_exercises.id = sets.workout_exercise_id
          JOIN workout_sessions ON workout_sessions.id = workout_exercises.workout_id
          WHERE sets.completed = 1
            AND workout_sessions.finished_at IS NOT NULL
            AND workout_exercises.exercise_id IN (${exerciseIds.map(() => '?').join(',')})
          ORDER BY workout_sessions.finished_at ASC, workout_sessions.id ASC;
        `,
        exerciseIds,
      )
    : [];

  const historyByExercise = new Map();
  historyRows.forEach((row) => {
    if (!historyByExercise.has(row.exercise_id)) {
      historyByExercise.set(row.exercise_id, new Map());
    }
    const byWorkout = historyByExercise.get(row.exercise_id);
    if (!byWorkout.has(row.workout_id)) {
      byWorkout.set(row.workout_id, {
        workoutId: Number(row.workout_id),
        finishedAt: row.finished_at,
        bestWeightKg: 0,
        bestReps: 0,
        bestDurationSeconds: 0,
        bestE1rm: 0,
        totalVolumeKg: 0,
        totalReps: 0,
        totalDurationSeconds: 0,
      });
    }

    const group = byWorkout.get(row.workout_id);
    const weightKg = Number(row.weight_kg || 0);
    const reps = Number(row.reps || 0);
    const durationSeconds = Number(row.duration_seconds || 0);
    const volumeKg = weightKg * reps;

    group.bestWeightKg = Math.max(group.bestWeightKg, weightKg);
    group.bestReps = Math.max(group.bestReps, reps);
    group.bestDurationSeconds = Math.max(group.bestDurationSeconds, durationSeconds);
    group.bestE1rm = Math.max(group.bestE1rm, estimateOneRepMax(weightKg, reps));
    group.totalVolumeKg += volumeKg;
    group.totalReps += reps;
    group.totalDurationSeconds += durationSeconds;
  });

  const sessionCurves = {
    volume: [],
    reps: [],
    time: [],
  };
  const totals = {
    totalSets: 0,
    completedSets: 0,
    volumeKg: 0,
    totalReps: 0,
    timedSeconds: 0,
    prCount: 0,
  };

  let cumulativeVolume = 0;
  let cumulativeReps = 0;
  let cumulativeTime = 0;

  const analyzedExercises = exercises.map((exercise) => {
    const mode = exercise.tracking_mode || 'weighted';
    const sets = setsByExercise.get(exercise.id) || [];
    const completedSets = sets.filter((set) => set.completed);
    totals.totalSets += sets.length;
    totals.completedSets += completedSets.length;

    let stats = {};
    if (mode === 'weighted') {
      const totalVolumeKg = completedSets.reduce(
        (sum, set) => sum + set.weightKg * set.reps,
        0,
      );
      const totalReps = completedSets.reduce((sum, set) => sum + set.reps, 0);
      stats = {
        totalVolumeKg,
        totalReps,
        bestWeightKg: completedSets.reduce(
          (best, set) => Math.max(best, set.weightKg),
          0,
        ),
        bestReps: completedSets.reduce((best, set) => Math.max(best, set.reps), 0),
        bestE1rm: completedSets.reduce(
          (best, set) => Math.max(best, estimateOneRepMax(set.weightKg, set.reps)),
          0,
        ),
      };
      totals.volumeKg += totalVolumeKg;
      totals.totalReps += totalReps;
    } else if (mode === 'reps') {
      const totalReps = completedSets.reduce((sum, set) => sum + set.reps, 0);
      stats = {
        totalReps,
        bestReps: completedSets.reduce((best, set) => Math.max(best, set.reps), 0),
        averageReps: completedSets.length ? totalReps / completedSets.length : 0,
      };
      totals.totalReps += totalReps;
    } else {
      const totalDurationSeconds = completedSets.reduce(
        (sum, set) => sum + set.durationSeconds,
        0,
      );
      stats = {
        totalDurationSeconds,
        bestDurationSeconds: completedSets.reduce(
          (best, set) => Math.max(best, set.durationSeconds),
          0,
        ),
        averageDurationSeconds: completedSets.length
          ? totalDurationSeconds / completedSets.length
          : 0,
      };
      totals.timedSeconds += totalDurationSeconds;
    }

    completedSets.forEach((set) => {
      if (mode === 'weighted') {
        const volume = set.weightKg * set.reps;
        if (volume > 0) {
          cumulativeVolume += volume;
          sessionCurves.volume.push({
            label: `S${set.setNumber}`,
            title: `${exercise.name} · Set ${set.setNumber}`,
            subtitle: `+${formatWeight(volume)} kg · Total ${formatWeight(cumulativeVolume)} kg`,
            value: cumulativeVolume,
          });
        }
        if (set.reps > 0) {
          cumulativeReps += set.reps;
          sessionCurves.reps.push({
            label: `S${set.setNumber}`,
            title: `${exercise.name} · Set ${set.setNumber}`,
            subtitle: `+${set.reps} reps · Total ${cumulativeReps} reps`,
            value: cumulativeReps,
          });
        }
      } else if (mode === 'reps') {
        if (set.reps > 0) {
          cumulativeReps += set.reps;
          sessionCurves.reps.push({
            label: `S${set.setNumber}`,
            title: `${exercise.name} · Set ${set.setNumber}`,
            subtitle: `+${set.reps} reps · Total ${cumulativeReps} reps`,
            value: cumulativeReps,
          });
        }
      } else if (set.durationSeconds > 0) {
        cumulativeTime += set.durationSeconds;
        sessionCurves.time.push({
          label: `S${set.setNumber}`,
          title: `${exercise.name} · Set ${set.setNumber}`,
          subtitle: `+${formatDuration(set.durationSeconds)} · Total ${formatDuration(cumulativeTime)}`,
          value: cumulativeTime,
        });
      }
    });

    const historyGroups = Array.from(
      (historyByExercise.get(exercise.exercise_id) || new Map()).values(),
    ).sort((left, right) => {
      const leftTime = new Date(left.finishedAt).getTime();
      const rightTime = new Date(right.finishedAt).getTime();
      return leftTime - rightTime || left.workoutId - right.workoutId;
    });

    const historyPoints = buildHistoryPoints(historyGroups, mode, session.id);
    const currentIndex = historyPoints.findIndex((point) => point.isCurrent);
    const currentPoint = currentIndex >= 0 ? historyPoints[currentIndex] : null;
    const previousPoint = currentIndex > 0 ? historyPoints[currentIndex - 1] : null;
    const priorPoints = currentIndex > 0 ? historyPoints.slice(0, currentIndex) : [];
    const previousBest = priorPoints.length
      ? Math.max(...priorPoints.map((point) => Number(point.value || 0)))
      : null;
    const currentValue = currentPoint ? Number(currentPoint.value || 0) : null;
    const delta =
      currentValue !== null && previousPoint
        ? currentValue - Number(previousPoint.value || 0)
        : null;

    let prStatus = null;
    if (currentPoint) {
      if (!previousPoint) {
        prStatus = 'baseline';
      } else if (currentValue > previousBest) {
        prStatus = 'pr';
      } else if (currentValue === previousBest) {
        prStatus = 'matched';
      } else {
        prStatus = 'below';
      }
    }
    if (prStatus === 'pr') {
      totals.prCount += 1;
    }

    return {
      id: exercise.id,
      exerciseId: exercise.exercise_id,
      name: exercise.name,
      muscleGroup: exercise.muscle_group,
      trackingMode: mode,
      notes: exercise.notes || '',
      sets,
      completedSets: completedSets.length,
      totalSets: sets.length,
      stats,
      history: {
        points: historyPoints,
        currentValue,
        previousValue: previousPoint ? Number(previousPoint.value || 0) : null,
        delta,
        prStatus,
      },
    };
  });

  return {
    session: {
      id: session.id,
      startedAt: session.started_at,
      finishedAt: session.finished_at,
      notes: session.notes || '',
      dateLabel: new Date(session.finished_at).toLocaleDateString(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
      durationLabel: formatWorkoutDuration(session.started_at, session.finished_at),
    },
    totals,
    sessionCurves,
    exercises: analyzedExercises,
  };
}

export function estimateOneRepMax(weightKg, reps) {
  const weight = Number(weightKg || 0);
  const count = Number(reps || 0);
  if (!Number.isFinite(weight) || !Number.isFinite(count) || weight <= 0 || count <= 0) {
    return 0;
  }
  return weight * (1 + count / 30);
}

function buildHistoryPoints(groups, mode, currentWorkoutId) {
  let runningBest = null;
  return groups.map((group) => {
    const value = historyMetric(mode, group);
    const isPr = runningBest !== null && value > runningBest;
    if (runningBest === null || value > runningBest) {
      runningBest = value;
    }
    const finishedDate = new Date(group.finishedAt);
    return {
      workoutId: group.workoutId,
      label: finishedDate.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
      }),
      title: finishedDate.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
      subtitle: historySubtitle(mode, group),
      value,
      isPr,
      isCurrent: group.workoutId === Number(currentWorkoutId),
    };
  });
}

function historyMetric(mode, group) {
  if (mode === 'weighted') {
    return group.bestE1rm || group.bestWeightKg || 0;
  }
  if (mode === 'reps') {
    return group.bestReps || 0;
  }
  return group.bestDurationSeconds || 0;
}

function historySubtitle(mode, group) {
  if (mode === 'weighted') {
    return `${formatWeight(group.bestWeightKg)} kg × ${group.bestReps} reps`;
  }
  if (mode === 'reps') {
    return `Best set ${group.bestReps} reps`;
  }
  return `Best hold ${formatDuration(group.bestDurationSeconds)}`;
}

function formatWeight(weight) {
  const rounded = Math.round(Number(weight || 0) * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function formatDuration(seconds) {
  const total = Math.max(0, Math.round(Number(seconds || 0)));
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${minutes}:${String(secs).padStart(2, '0')}`;
}

function formatWorkoutDuration(startedAt, finishedAt) {
  const durationMs = Math.max(
    0,
    new Date(finishedAt).getTime() - new Date(startedAt).getTime(),
  );
  const minutes = Math.max(1, Math.round(durationMs / 60000));
  if (minutes < 60) {
    return `${minutes}m`;
  }
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return remainingMinutes ? `${hours}h ${remainingMinutes}m` : `${hours}h`;
}
