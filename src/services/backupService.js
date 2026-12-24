import * as FileSystem from 'expo-file-system/legacy';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import {
  getDatabase,
  getDefaultRestSeconds,
  getWeightUnitPreference,
  schemaNotes,
  setDefaultRestSeconds,
  setWeightUnitPreference,
} from '../db/database';

const EXPORT_VERSION = 1;
const BACKUP_TABLES = {
  exercises: ['id', 'name', 'muscle_group', 'equipment', 'tracking_mode', 'is_custom', 'created_at', 'archived_at', 'favorite_at'],
  workout_sessions: ['id', 'started_at', 'finished_at', 'notes'],
  workout_exercises: ['id', 'workout_id', 'exercise_id', 'position', 'notes'],
  sets: ['id', 'workout_exercise_id', 'set_number', 'weight_kg', 'reps', 'duration_seconds', 'distance_m', 'completed', 'created_at', 'updated_at'],
  workout_templates: ['id', 'name', 'notes', 'created_at', 'updated_at'],
  template_exercises: ['id', 'template_id', 'exercise_id', 'position', 'notes', 'planned_sets', 'target_reps', 'target_weight_kg'],
  training_goals: ['id', 'exercise_id', 'goal_type', 'target_value', 'target_reps', 'status', 'notes', 'created_at', 'completed_at'],
};

export async function buildBackupPayload() {
  const db = await getDatabase();
  const [
    exercises,
    workoutSessions,
    workoutExercises,
    sets,
    templates,
    templateExercises,
    goals,
  ] = await Promise.all([
    db.getAllAsync('SELECT * FROM exercises ORDER BY id ASC;'),
    db.getAllAsync('SELECT * FROM workout_sessions ORDER BY id ASC;'),
    db.getAllAsync('SELECT * FROM workout_exercises ORDER BY id ASC;'),
    db.getAllAsync('SELECT * FROM sets ORDER BY id ASC;'),
    db.getAllAsync('SELECT * FROM workout_templates ORDER BY id ASC;'),
    db.getAllAsync('SELECT * FROM template_exercises ORDER BY id ASC;'),
    db.getAllAsync('SELECT * FROM training_goals ORDER BY id ASC;'),
  ]);

  return {
    exportVersion: EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    app: 'RepLog',
    schema: schemaNotes,
    preferences: {
      weightUnit: await getWeightUnitPreference(),
      defaultRestSeconds: await getDefaultRestSeconds(),
    },
    tables: {
      exercises,
      workout_sessions: workoutSessions,
      workout_exercises: workoutExercises,
      sets,
      workout_templates: templates,
      template_exercises: templateExercises,
      training_goals: goals,
    },
  };
}

export async function exportBackupFile() {
  const payload = await buildBackupPayload();
  const filename = `replog-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  const contents = JSON.stringify(payload, null, 2);

  if (Platform.OS === 'web') {
    downloadBackupInBrowser(contents, filename);
    return {
      filename,
      counts: getBackupCounts(payload),
    };
  }

  if (!FileSystem.documentDirectory) {
    throw new Error('RepLog could not access the device documents folder.');
  }

  const uri = `${FileSystem.documentDirectory}${filename}`;

  await FileSystem.writeAsStringAsync(uri, contents, {
    encoding: FileSystem.EncodingType.UTF8,
  });

  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Backup was saved in the app documents folder, but sharing is not available on this device.');
  }

  await Sharing.shareAsync(uri, {
    mimeType: 'application/json',
    dialogTitle: 'Export RepLog backup',
  });

  return {
    uri,
    filename,
    counts: getBackupCounts(payload),
  };
}

export async function selectBackupFile() {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'application/json',
    copyToCacheDirectory: true,
  });

  if (result.canceled) {
    return null;
  }

  const asset = result.assets[0];
  const contents = Platform.OS === 'web' && asset.file
    ? await asset.file.text()
    : await FileSystem.readAsStringAsync(asset.uri, { encoding: FileSystem.EncodingType.UTF8 });

  let payload;
  try {
    payload = JSON.parse(contents);
  } catch {
    throw new Error('This file is not valid JSON.');
  }

  validateBackupPayload(payload);
  return { payload, filename: asset.name };
}

export async function importBackupPayload(payload) {
  validateBackupPayload(payload);
  const db = await getDatabase();

  await db.withTransactionAsync(async () => {
    await db.execAsync(`
      DELETE FROM sets;
      DELETE FROM workout_exercises;
      DELETE FROM template_exercises;
      DELETE FROM training_goals;
      DELETE FROM workout_sessions;
      DELETE FROM workout_templates;
      DELETE FROM exercises;
    `);

    for (const tableName of [
      'exercises',
      'workout_sessions',
      'workout_templates',
      'workout_exercises',
      'template_exercises',
      'sets',
      'training_goals',
    ]) {
      await insertBackupRows(db, tableName, payload.tables[tableName]);
    }
  });

  await setWeightUnitPreference(payload.preferences.weightUnit);
  await setDefaultRestSeconds(payload.preferences.defaultRestSeconds);
  return getBackupCounts(payload);
}

function validateBackupPayload(payload) {
  if (!payload || payload.app !== 'RepLog' || payload.exportVersion !== EXPORT_VERSION) {
    throw new Error('This is not a supported RepLog JSON backup.');
  }
  if (!payload.preferences || !['kg', 'lb'].includes(payload.preferences.weightUnit)) {
    throw new Error('The backup contains invalid training preferences.');
  }
  const restSeconds = Number(payload.preferences.defaultRestSeconds);
  if (!Number.isInteger(restSeconds) || restSeconds < 15 || restSeconds > 900) {
    throw new Error('The backup contains an invalid default rest interval.');
  }
  if (!payload.tables || typeof payload.tables !== 'object') {
    throw new Error('The backup is missing its data tables.');
  }

  for (const [tableName, columns] of Object.entries(BACKUP_TABLES)) {
    const rows = payload.tables[tableName];
    if (!Array.isArray(rows)) {
      throw new Error(`The backup is missing the ${tableName} table.`);
    }
    for (const [index, row] of rows.entries()) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) {
        throw new Error(`The ${tableName} table contains an invalid row.`);
      }
      for (const column of columns) {
        const value = row[column];
        if (!(column in row) || (value !== null && !['string', 'number'].includes(typeof value))) {
          throw new Error(`The ${tableName} table contains an invalid ${column} value in row ${index + 1}.`);
        }
      }
    }
  }
}

async function insertBackupRows(db, tableName, rows) {
  const columns = BACKUP_TABLES[tableName];
  const placeholders = columns.map(() => '?').join(', ');
  const statement = `INSERT INTO ${tableName} (${columns.join(', ')}) VALUES (${placeholders});`;
  for (const row of rows) {
    await db.runAsync(statement, columns.map((column) => row[column]));
  }
}

function getBackupCounts(payload) {
  return Object.fromEntries(
    Object.entries(payload.tables).map(([name, rows]) => [name, rows.length]),
  );
}

function downloadBackupInBrowser(contents, filename) {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof Blob === 'undefined') {
    throw new Error('Backup download is not available in this browser.');
  }

  const objectUrl = URL.createObjectURL(new Blob([contents], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
