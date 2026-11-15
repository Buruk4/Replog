import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { getDatabase, getDefaultRestSeconds, getWeightUnitPreference, schemaNotes } from '../db/database';

const EXPORT_VERSION = 1;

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
  const uri = `${FileSystem.documentDirectory}${filename}`;

  await FileSystem.writeAsStringAsync(uri, JSON.stringify(payload, null, 2), {
    encoding: FileSystem.EncodingType.UTF8,
  });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/json',
      dialogTitle: 'Export RepLog backup',
    });
  }

  return {
    uri,
    filename,
    counts: Object.fromEntries(
      Object.entries(payload.tables).map(([name, rows]) => [name, rows.length]),
    ),
  };
}
