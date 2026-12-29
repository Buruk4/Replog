import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { Button } from '../components/Button';
import { StateCard, ToastBanner } from '../components/ScreenPrimitives';
import { colors, radius, spacing, typography } from '../constants/theme';
import { deleteWorkoutTemplate, listWorkoutTemplates, startWorkoutFromTemplate } from '../services/workoutService';

export function TemplatesScreen({ onStartWorkout }) {
  const [templates, setTemplates] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [toast, setToast] = useState('');
  const [toastTone, setToastTone] = useState('info');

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

  function showToast(message, tone = 'info', duration = 2200) {
    setToast(message);
    setToastTone(tone);
    setTimeout(() => setToast(''), duration);
  }

  async function handleStart(template) {
    try {
      await startWorkoutFromTemplate(template.id);
      onStartWorkout();
    } catch (error) {
      showToast(error.message, 'error', 2600);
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
              showToast('Template deleted', 'success');
            } catch (error) {
              showToast(error.message, 'error', 2600);
            }
          },
        },
      ],
    );
  }

  if (!templates) {
    return (
      <StateCard
        loading={!loadError}
        error={Boolean(loadError)}
        icon="assignment"
        title={loadError ? 'Templates unavailable' : 'Loading templates'}
        body={loadError ? loadError.message : 'Reading saved workout templates.'}
      />
    );
  }

  return (
    <View style={styles.stack}>
      <View>
        <Text style={styles.kicker}>Routine Builder</Text>
        <Text style={styles.heading}>Workout Templates</Text>
      </View>

      <ToastBanner message={toast} tone={toastTone} />

      {!templates.length ? (
        <StateCard
          icon="assignment"
          title="No templates yet"
          body="Open History after finishing a workout and save it as a reusable template."
        />
      ) : (
        templates.map((template) => (
          <View key={template.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <View style={styles.flex}>
                <Text style={styles.cardTitle}>{template.name}</Text>
                <Text style={styles.subtle}>
                  {template.exercise_count || 0}{' '}
                  {template.exercise_count === 1 ? 'exercise' : 'exercises'} planned
                </Text>
              </View>
            </View>

            <View style={styles.exerciseList}>
              {template.exercises.slice(0, 5).map((exercise) => (
                <View key={exercise.id} style={styles.exerciseRow}>
                  <Text style={styles.exerciseName} numberOfLines={1}>{exercise.name}</Text>
                  <Text style={styles.subtle}>
                    {exercise.planned_sets} sets{exercise.target_reps ? ` × ${exercise.target_reps}` : ''}
                  </Text>
                </View>
              ))}
              {template.exercises.length > 5 ? (
                <Text style={styles.moreText}>+{template.exercises.length - 5} more</Text>
              ) : null}
            </View>

            <View style={styles.actions}>
              <Button
                variant="primary"
                title="Start workout"
                icon="play-arrow"
                onPress={() => handleStart(template)}
                style={styles.startButton}
              />
              <Button
                variant="danger"
                icon="delete-outline"
                onPress={() => handleDelete(template)}
                accessibilityLabel={`Delete ${template.name}`}
                style={styles.deleteButton}
              />
            </View>
          </View>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.lg },
  kicker: { ...typography.kicker, color: colors.onSurfaceVariant },
  heading: { ...typography.headlineLarge, color: colors.onSurface, marginTop: 4 },
  card: {
    padding: spacing.md,
    borderRadius: radius.xl,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.md,
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  flex: { flex: 1 },
  cardTitle: { ...typography.title, color: colors.onSurface },
  subtle: { ...typography.caption, color: colors.onSurfaceVariant },
  exerciseList: {
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceLow,
  },
  exerciseRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md },
  exerciseName: { ...typography.bodyStrong, color: colors.onSurface, flex: 1 },
  moreText: { ...typography.labelSmall, color: colors.outline },
  actions: { flexDirection: 'row', gap: spacing.sm },
  startButton: { flex: 1 },
  deleteButton: { width: 48, minHeight: 48, paddingHorizontal: 0 },
});
