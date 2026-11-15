import { MaterialIcons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../constants/theme';
import { deleteWorkoutTemplate, listWorkoutTemplates, startWorkoutFromTemplate } from '../services/workoutService';

export function TemplatesScreen({ onStartWorkout }) {
  const [templates, setTemplates] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [toast, setToast] = useState('');

  useEffect(() => {
    let mounted = true;
    listWorkoutTemplates()
      .then((rows) => mounted && setTemplates(rows))
      .catch((error) => mounted && setLoadError(error));
    return () => {
      mounted = false;
    };
  }, []);

  async function refreshTemplates() {
    setTemplates(await listWorkoutTemplates());
  }

  async function handleStart(template) {
    try {
      await startWorkoutFromTemplate(template.id);
      onStartWorkout();
    } catch (error) {
      setToast(error.message);
      setTimeout(() => setToast(''), 2600);
    }
  }

  function handleDelete(template) {
    Alert.alert(
      'Delete template?',
      `${template.name} will be removed. Past workouts created from it will not change.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteWorkoutTemplate(template.id);
              await refreshTemplates();
              setToast('Template deleted');
              setTimeout(() => setToast(''), 2000);
            } catch (error) {
              setToast(error.message);
              setTimeout(() => setToast(''), 2400);
            }
          },
        },
      ],
    );
  }

  if (!templates) {
    return (
      <View style={styles.stateCard}>
        {loadError ? null : <ActivityIndicator color={colors.primary} />}
        <Text style={loadError ? styles.errorText : styles.subtle}>
          {loadError ? `Templates unavailable: ${loadError.message}` : 'Loading templates'}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.stack}>
      <View>
        <Text style={styles.kicker}>Routine Builder</Text>
        <Text style={styles.heading}>Workout Templates</Text>
      </View>

      {!templates.length ? (
        <View style={styles.stateCard}>
          <MaterialIcons name="assignment" size={24} color={colors.primary} />
          <Text style={styles.cardTitle}>No templates yet</Text>
          <Text style={styles.subtle}>Open History after finishing a workout and save it as a reusable template.</Text>
        </View>
      ) : (
        templates.map((template) => (
          <View key={template.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <View style={styles.flex}>
                <Text style={styles.cardTitle}>{template.name}</Text>
                <Text style={styles.subtle}>{template.exercise_count || 0} exercises planned</Text>
              </View>
              <Text style={styles.badge}>LOCAL</Text>
            </View>

            <View style={styles.exerciseList}>
              {template.exercises.slice(0, 5).map((exercise) => (
                <View key={exercise.id} style={styles.exerciseRow}>
                  <Text style={styles.exerciseName}>{exercise.name}</Text>
                  <Text style={styles.subtle}>
                    {exercise.planned_sets} sets{exercise.target_reps ? ` x ${exercise.target_reps}` : ''}
                  </Text>
                </View>
              ))}
            </View>

            <View style={styles.actions}>
              <Pressable style={styles.primaryButton} onPress={() => handleStart(template)}>
                <MaterialIcons name="play-arrow" size={18} color={colors.onPrimary} />
                <Text style={styles.primaryButtonText}>Start</Text>
              </Pressable>
              <Pressable style={styles.deleteButton} onPress={() => handleDelete(template)}>
                <MaterialIcons name="delete-outline" size={18} color={colors.error} />
              </Pressable>
            </View>
          </View>
        ))
      )}

      {toast ? (
        <View style={styles.toast}>
          <MaterialIcons name="info" size={18} color={colors.primary} />
          <Text style={styles.toastText}>{toast}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.lg },
  kicker: { ...typography.label, color: colors.onSurfaceVariant, textTransform: 'uppercase' },
  heading: { ...typography.headlineLarge, color: colors.onSurface, marginTop: 4 },
  stateCard: { alignItems: 'center', gap: spacing.sm, padding: spacing.xl, borderRadius: radius.xl, backgroundColor: colors.surfaceContainer },
  card: { padding: spacing.md, borderRadius: radius.xl, backgroundColor: colors.surfaceContainer, borderWidth: 1, borderColor: colors.border, gap: spacing.md },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  flex: { flex: 1 },
  cardTitle: { ...typography.title, color: colors.onSurface },
  subtle: { ...typography.caption, color: colors.onSurfaceVariant },
  badge: { ...typography.label, color: colors.primary, paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radius.sm, backgroundColor: colors.surfaceHigh },
  exerciseList: { gap: spacing.sm },
  exerciseRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  exerciseName: { ...typography.bodyStrong, color: colors.onSurface, flex: 1 },
  actions: { flexDirection: 'row', gap: spacing.sm },
  primaryButton: { flex: 1, height: 44, borderRadius: radius.lg, backgroundColor: colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
  primaryButtonText: { ...typography.title, color: colors.onPrimary },
  deleteButton: { width: 44, height: 44, borderRadius: radius.lg, backgroundColor: 'rgba(255, 180, 171, 0.08)', alignItems: 'center', justifyContent: 'center' },
  toast: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surfaceBright },
  toastText: { ...typography.bodyStrong, color: colors.onSurface, flex: 1 },
  errorText: { ...typography.caption, color: colors.error, textAlign: 'center' },
});
