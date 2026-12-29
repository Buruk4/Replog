import * as SQLite from 'expo-sqlite';
import AsyncStorage from '@react-native-async-storage/async-storage';

const DATABASE_NAME = 'replog.db';
const SCHEMA_VERSION = 7;
const PREFERENCE_UNIT_KEY = 'replog.weightUnit';
const DEFAULT_REST_SECONDS_KEY = 'replog.defaultRestSeconds';

export const EXERCISE_TRACKING_MODES = {
  weighted: 'weighted',
  reps: 'reps',
  timed: 'timed',
};

export const TRACKING_MODE_LABELS = {
  weighted: 'Weighted',
  reps: 'Reps',
  timed: 'Timed',
};

const STARTER_EXERCISES = [
  { name: 'Barbell Bench Press', muscle_group: 'Chest', equipment: 'Barbell', tracking_mode: 'weighted' },
  { name: 'Incline Dumbbell Press', muscle_group: 'Chest / Shoulders', equipment: 'Dumbbells', tracking_mode: 'weighted' },
  { name: 'Barbell Row', muscle_group: 'Back', equipment: 'Barbell', tracking_mode: 'weighted' },
  { name: 'Back Squat', muscle_group: 'Legs', equipment: 'Barbell', tracking_mode: 'weighted' },
  { name: 'Romanian Deadlift', muscle_group: 'Hamstrings', equipment: 'Barbell', tracking_mode: 'weighted' },
  { name: 'Push-ups', muscle_group: 'Chest / Triceps', equipment: 'Bodyweight', tracking_mode: 'reps' },
  { name: 'Pull-ups', muscle_group: 'Back / Biceps', equipment: 'Pull-up bar', tracking_mode: 'reps' },
  { name: 'Plank', muscle_group: 'Core', equipment: 'Bodyweight', tracking_mode: 'timed' },
  { name: 'Cycling', muscle_group: 'Legs / Cardio', equipment: 'Bike', tracking_mode: 'timed' },
];

let databasePromise;

export function getDatabase() {
  if (!databasePromise) {
    databasePromise = SQLite.openDatabaseAsync(DATABASE_NAME);
  }

  return databasePromise;
}

export async function initializeDatabase() {
  const db = await getDatabase();

  await db.execAsync('PRAGMA foreign_keys = ON;');

  const [{ user_version: currentVersion }] = await db.getAllAsync('PRAGMA user_version;');

  if (currentVersion < 1) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS exercises (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          muscle_group TEXT NOT NULL,
          equipment TEXT,
          is_custom INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS workout_sessions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          started_at TEXT NOT NULL,
          finished_at TEXT,
          notes TEXT
        );

        CREATE TABLE IF NOT EXISTS workout_exercises (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          workout_id INTEGER NOT NULL,
          exercise_id INTEGER NOT NULL,
          position INTEGER NOT NULL DEFAULT 0,
          FOREIGN KEY (workout_id) REFERENCES workout_sessions(id) ON DELETE CASCADE,
          FOREIGN KEY (exercise_id) REFERENCES exercises(id) ON DELETE RESTRICT
        );

        CREATE TABLE IF NOT EXISTS sets (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          workout_exercise_id INTEGER NOT NULL,
          set_number INTEGER NOT NULL,
          weight_kg REAL NOT NULL,
          reps INTEGER NOT NULL,
          completed INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          FOREIGN KEY (workout_exercise_id) REFERENCES workout_exercises(id) ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS idx_exercises_name ON exercises(name);
        CREATE INDEX IF NOT EXISTS idx_workout_sessions_started_at ON workout_sessions(started_at);
        CREATE INDEX IF NOT EXISTS idx_workout_exercises_workout_id ON workout_exercises(workout_id);
        CREATE INDEX IF NOT EXISTS idx_sets_workout_exercise_id ON sets(workout_exercise_id);

        PRAGMA user_version = 1;
      `);
    });
  }

  if (currentVersion < 2) {
    await db.withTransactionAsync(async () => {
      await addColumnIfMissing(db, 'exercises', 'archived_at', 'TEXT');
      await addColumnIfMissing(db, 'workout_exercises', 'notes', 'TEXT');
      await addColumnIfMissing(db, 'sets', 'updated_at', 'TEXT');

      await db.execAsync(`
        CREATE INDEX IF NOT EXISTS idx_exercises_archived_at ON exercises(archived_at);
        CREATE INDEX IF NOT EXISTS idx_workout_sessions_finished_at ON workout_sessions(finished_at);
        CREATE INDEX IF NOT EXISTS idx_workout_exercises_exercise_id ON workout_exercises(exercise_id);
        PRAGMA user_version = 2;
      `);
    });
  }

  if (currentVersion < 3) {
    await db.withTransactionAsync(async () => {
      await addColumnIfMissing(db, 'exercises', 'favorite_at', 'TEXT');

      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS workout_templates (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          notes TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS template_exercises (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          template_id INTEGER NOT NULL,
          exercise_id INTEGER NOT NULL,
          position INTEGER NOT NULL DEFAULT 0,
          notes TEXT,
          planned_sets INTEGER NOT NULL DEFAULT 3,
          target_reps TEXT,
          target_weight_kg REAL,
          FOREIGN KEY (template_id) REFERENCES workout_templates(id) ON DELETE CASCADE,
          FOREIGN KEY (exercise_id) REFERENCES exercises(id) ON DELETE RESTRICT
        );

        CREATE TABLE IF NOT EXISTS training_goals (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          exercise_id INTEGER,
          goal_type TEXT NOT NULL,
          target_value REAL NOT NULL,
          target_reps INTEGER,
          status TEXT NOT NULL DEFAULT 'active',
          notes TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          completed_at TEXT,
          FOREIGN KEY (exercise_id) REFERENCES exercises(id) ON DELETE SET NULL
        );

        CREATE INDEX IF NOT EXISTS idx_exercises_favorite_at ON exercises(favorite_at);
        CREATE INDEX IF NOT EXISTS idx_template_exercises_template_id ON template_exercises(template_id);
        CREATE INDEX IF NOT EXISTS idx_training_goals_status ON training_goals(status);
        PRAGMA user_version = 3;
      `);
    });
  }

  if (currentVersion < 4) {
    await db.withTransactionAsync(async () => {
      await addColumnIfMissing(db, 'exercises', 'archived_at', 'TEXT');
      await addColumnIfMissing(db, 'exercises', 'favorite_at', 'TEXT');
      await addColumnIfMissing(db, 'workout_exercises', 'notes', 'TEXT');
      await addColumnIfMissing(db, 'sets', 'updated_at', 'TEXT');

      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS workout_templates (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          notes TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS template_exercises (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          template_id INTEGER NOT NULL,
          exercise_id INTEGER NOT NULL,
          position INTEGER NOT NULL DEFAULT 0,
          notes TEXT,
          planned_sets INTEGER NOT NULL DEFAULT 3,
          target_reps TEXT,
          target_weight_kg REAL,
          FOREIGN KEY (template_id) REFERENCES workout_templates(id) ON DELETE CASCADE,
          FOREIGN KEY (exercise_id) REFERENCES exercises(id) ON DELETE RESTRICT
        );

        CREATE TABLE IF NOT EXISTS training_goals (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          exercise_id INTEGER,
          goal_type TEXT NOT NULL,
          target_value REAL NOT NULL,
          target_reps INTEGER,
          status TEXT NOT NULL DEFAULT 'active',
          notes TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          completed_at TEXT,
          FOREIGN KEY (exercise_id) REFERENCES exercises(id) ON DELETE SET NULL
        );

        CREATE INDEX IF NOT EXISTS idx_exercises_archived_at ON exercises(archived_at);
        CREATE INDEX IF NOT EXISTS idx_exercises_favorite_at ON exercises(favorite_at);
        CREATE INDEX IF NOT EXISTS idx_workout_sessions_finished_at ON workout_sessions(finished_at);
        CREATE INDEX IF NOT EXISTS idx_workout_exercises_exercise_id ON workout_exercises(exercise_id);
        CREATE INDEX IF NOT EXISTS idx_template_exercises_template_id ON template_exercises(template_id);
        CREATE INDEX IF NOT EXISTS idx_training_goals_status ON training_goals(status);
        PRAGMA user_version = 4;
      `);
    });
  }

  if (currentVersion < 5) {
    await db.withTransactionAsync(async () => {
      await addColumnIfMissing(db, 'exercises', 'tracking_mode', "TEXT NOT NULL DEFAULT 'weighted'");
      await addColumnIfMissing(db, 'sets', 'duration_seconds', 'INTEGER');
      await addColumnIfMissing(db, 'sets', 'distance_m', 'REAL');

      await db.execAsync(`
        CREATE INDEX IF NOT EXISTS idx_exercises_tracking_mode ON exercises(tracking_mode);
        CREATE INDEX IF NOT EXISTS idx_sets_duration_seconds ON sets(duration_seconds);
        PRAGMA user_version = 5;
      `);
    });
  }

  if (currentVersion < 6) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS motivation_preferences (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          enabled INTEGER NOT NULL DEFAULT 1,
          daily_frequency INTEGER NOT NULL DEFAULT 3,
          morning_enabled INTEGER NOT NULL DEFAULT 1,
          morning_time TEXT NOT NULL DEFAULT '07:00',
          afternoon_enabled INTEGER NOT NULL DEFAULT 1,
          afternoon_time TEXT NOT NULL DEFAULT '14:00',
          evening_enabled INTEGER NOT NULL DEFAULT 1,
          evening_time TEXT NOT NULL DEFAULT '17:30',
          appreciation_enabled INTEGER NOT NULL DEFAULT 1,
          quiet_hours_enabled INTEGER NOT NULL DEFAULT 0,
          quiet_hours_start TEXT NOT NULL DEFAULT '22:00',
          quiet_hours_end TEXT NOT NULL DEFAULT '07:00',
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        INSERT OR IGNORE INTO motivation_preferences (id) VALUES (1);

        CREATE TABLE IF NOT EXISTS motivation_message_history (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          message_id TEXT NOT NULL,
          category TEXT NOT NULL,
          message_text TEXT NOT NULL,
          shown_at TEXT NOT NULL,
          trigger_type TEXT NOT NULL,
          reference_id TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE INDEX IF NOT EXISTS idx_motivation_history_shown_at ON motivation_message_history(shown_at);
        CREATE UNIQUE INDEX IF NOT EXISTS idx_motivation_history_reference ON motivation_message_history(trigger_type, reference_id) WHERE reference_id IS NOT NULL;
        PRAGMA user_version = 6;
      `);
    });
  }

  if (currentVersion < 7) {
    await db.withTransactionAsync(async () => {
      await addColumnIfMissing(db, 'sets', 'set_type', "TEXT NOT NULL DEFAULT 'normal'");
      await db.execAsync('PRAGMA user_version = 7;');
    });
  }

  const savedUnit = await AsyncStorage.getItem(PREFERENCE_UNIT_KEY);
  if (!savedUnit) {
    await AsyncStorage.setItem(PREFERENCE_UNIT_KEY, 'kg');
  }
  const savedRest = await AsyncStorage.getItem(DEFAULT_REST_SECONDS_KEY);
  if (!savedRest) {
    await AsyncStorage.setItem(DEFAULT_REST_SECONDS_KEY, '90');
  }

  await ensureStarterExercises(db);
  if (currentVersion < 7) {
    await ensureStarterTemplates(db);
  }

  return db;
}

async function ensureStarterExercises(db) {
  for (const exercise of STARTER_EXERCISES) {
    await db.runAsync(
      `
        INSERT INTO exercises (name, muscle_group, equipment, tracking_mode, is_custom)
        SELECT ?, ?, ?, ?, 0
        WHERE NOT EXISTS (
          SELECT 1 FROM exercises WHERE name = ?
        );
      `,
      [exercise.name, exercise.muscle_group, exercise.equipment, exercise.tracking_mode, exercise.name],
    );
  }
}

async function ensureStarterTemplates(db) {
  const countRow = await db.getFirstAsync('SELECT COUNT(*) AS count FROM workout_templates;');
  if (Number(countRow?.count || 0) > 0) {
    return;
  }

  const starterPlans = [
    {
      name: 'Push Day',
      notes: 'Chest, shoulders, and triceps',
      exercises: [
        { name: 'Barbell Bench Press', plannedSets: 4, targetReps: '6-8' },
        { name: 'Incline Dumbbell Press', plannedSets: 3, targetReps: '8-10' },
        { name: 'Push-ups', plannedSets: 3, targetReps: '12-15' },
      ],
    },
    {
      name: 'Pull & Core',
      notes: 'Back, biceps, and core stability',
      exercises: [
        { name: 'Barbell Row', plannedSets: 4, targetReps: '8-10' },
        { name: 'Pull-ups', plannedSets: 3, targetReps: '6-10' },
        { name: 'Plank', plannedSets: 3, targetReps: '45s' },
      ],
    },
    {
      name: 'Lower Body',
      notes: 'Quads, hamstrings, and conditioning',
      exercises: [
        { name: 'Back Squat', plannedSets: 4, targetReps: '5-8' },
        { name: 'Romanian Deadlift', plannedSets: 3, targetReps: '8-10' },
        { name: 'Cycling', plannedSets: 1, targetReps: '10m' },
      ],
    },
  ];

  for (const plan of starterPlans) {
    const result = await db.runAsync(
      'INSERT INTO workout_templates (name, notes) VALUES (?, ?);',
      [plan.name, plan.notes],
    );
    const templateId = result.lastInsertRowId;
    let position = 0;
    for (const item of plan.exercises) {
      const exercise = await db.getFirstAsync(
        'SELECT id FROM exercises WHERE name = ? LIMIT 1;',
        [item.name],
      );
      if (exercise) {
        await db.runAsync(
          `
            INSERT INTO template_exercises (template_id, exercise_id, position, planned_sets, target_reps)
            VALUES (?, ?, ?, ?, ?);
          `,
          [templateId, exercise.id, position, item.plannedSets, item.targetReps],
        );
        position += 1;
      }
    }
  }
}

async function addColumnIfMissing(db, tableName, columnName, definition) {
  const columns = await db.getAllAsync(`PRAGMA table_info(${tableName});`);
  const exists = columns.some((column) => column.name === columnName);

  if (!exists) {
    await db.execAsync(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition};`);
  }
}

export async function getWeightUnitPreference() {
  return (await AsyncStorage.getItem(PREFERENCE_UNIT_KEY)) || 'kg';
}

export async function setWeightUnitPreference(unit) {
  const normalized = unit === 'lb' ? 'lb' : 'kg';
  await AsyncStorage.setItem(PREFERENCE_UNIT_KEY, normalized);
  return normalized;
}

export async function getDefaultRestSeconds() {
  const saved = Number.parseInt((await AsyncStorage.getItem(DEFAULT_REST_SECONDS_KEY)) || '90', 10);
  return Number.isFinite(saved) && saved > 0 ? saved : 90;
}

export async function setDefaultRestSeconds(seconds) {
  const clean = String(seconds).trim();
  if (!/^\d+$/.test(clean)) {
    throw new Error('Rest interval must be a whole number between 15 and 900 seconds.');
  }

  const parsed = Number(clean);
  if (parsed < 15 || parsed > 900) {
    throw new Error('Rest interval must be between 15 and 900 seconds.');
  }

  await AsyncStorage.setItem(DEFAULT_REST_SECONDS_KEY, String(parsed));
  return parsed;
}

export const schemaNotes = {
  version: SCHEMA_VERSION,
  weightStorage: 'Weights are stored canonically as kilograms in sets.weight_kg. Unit preference only changes display/input conversion.',
  trackingModes: 'exercises.tracking_mode is weighted | reps | timed (default weighted). sets.duration_seconds stores timed records; the legacy sets.distance_m column is retained for existing data but timed sets only save duration. Existing exercises and workouts default to weighted so current history keeps displaying correctly.',
  motivation: 'motivation_preferences stores the single row (id = 1) of notification/appreciation settings. motivation_message_history records selected messages with trigger_type scheduled_notification | workout_completion and a reference_id that deduplicates each scheduled slot and each saved workout.',
};
