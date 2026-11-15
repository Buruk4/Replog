import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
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
