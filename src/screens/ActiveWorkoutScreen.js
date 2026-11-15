import { MaterialIcons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { colors, radius, spacing, typography } from '../constants/theme';
import { OverflowMenu } from '../components/OverflowMenu';
import {
  addExerciseToWorkout,
  addSetToWorkoutExercise,
  deleteSet,
  discardActiveWorkout,
  duplicateSet,
  finishWorkout,
  findOrCreateActiveWorkout,
  listAvailableExercises,
  loadWorkout,
  moveWorkoutExercise,
  removeExerciseFromWorkout,
  setSetCompleted,
  toggleExerciseFavorite,
  updateWorkoutExerciseNotes,
  updateWorkoutNotes,
  updateSetValues,
} from '../services/workoutService';
import { getDefaultRestSeconds } from '../db/database';

const EXERCISE_PICKER_FILTERS = ['All', 'Chest', 'Back', 'Shoulders', 'Legs', 'Arms', 'Core'];

export function ActiveWorkoutScreen({ onBack }) {
  const { width } = useWindowDimensions();
  const compact = width < 380;
  const [workout, setWorkout] = useState(null);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);
  const [tick, setTick] = useState(0);
  const [savingId, setSavingId] = useState(null);
  const [exercisePickerOpen, setExercisePickerOpen] = useState(false);
  const [availableExercises, setAvailableExercises] = useState([]);
  const [exerciseQuery, setExerciseQuery] = useState('');
  const [exerciseFilter, setExerciseFilter] = useState('All');
  const [restSeconds, setRestSeconds] = useState(90);
  const [restTargetAt, setRestTargetAt] = useState(null);
  const [restRemaining, setRestRemaining] = useState(0);
  const [restPaused, setRestPaused] = useState(false);

  const refreshWorkout = useCallback(async (workoutId) => {
    const nextWorkout = await loadWorkout(workoutId);
    setWorkout(nextWorkout);
    return nextWorkout;
  }, []);

  useEffect(() => {
    let mounted = true;

    findOrCreateActiveWorkout()
      .then((session) => refreshWorkout(session.id))
      .then(() => {
        if (mounted) {
          setStatus('ready');
        }
      })
      .catch((nextError) => {
        if (mounted) {
          setError(nextError);
          setStatus('error');
        }
      });

    return () => {
      mounted = false;
    };
  }, [refreshWorkout]);

  useEffect(() => {
    const id = setInterval(() => setTick((value) => value + 1), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    let mounted = true;
    getDefaultRestSeconds().then((seconds) => mounted && setRestSeconds(seconds));
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!restTargetAt || restPaused) {
      return undefined;
    }

    const update = () => {
      const remaining = Math.max(0, Math.ceil((restTargetAt - Date.now()) / 1000));
      setRestRemaining(remaining);
      if (remaining === 0) {
        setRestTargetAt(null);
      }
    };
    update();
    const id = setInterval(update, 500);
    return () => clearInterval(id);
  }, [restPaused, restTargetAt]);

  const elapsed = useMemo(() => {
    if (!workout?.session?.started_at) {
      return '00:00';
    }

    return formatElapsed(workout.session.started_at, tick);
  }, [tick, workout?.session?.started_at]);

  const totalVolume = useMemo(() => {
    if (!workout) {
      return '0 kg';
    }

    const volume = workout.exercises.reduce((sum, exercise) => {
      const exerciseVolume = exercise.sets.reduce((setSum, set) => {
        if (!set.completed) {
          return setSum;
        }
        return setSum + Number(set.weight_kg || 0) * Number(set.reps || 0);
      }, 0);

      return sum + exerciseVolume;
    }, 0);

    return `${formatWeight(volume)} kg`;
  }, [workout]);

  const completedSets = useMemo(() => {
    if (!workout) {
      return 0;
    }

    return workout.exercises.reduce(
      (sum, exercise) => sum + exercise.sets.filter((set) => set.completed).length,
      0,
    );
  }, [workout]);

  async function runMutation(callback) {
    if (!workout?.session?.id) {
      return;
    }

    setError(null);
    try {
      await callback(workout.session.id);
      await refreshWorkout(workout.session.id);
    } catch (nextError) {
      setError(nextError);
    }
  }

  async function handleAddExercise() {
    if (!workout?.session?.id) {
      return;
    }

    try {
      const exercises = await listAvailableExercises(workout.session.id);
      setAvailableExercises(exercises);
      setExerciseQuery('');
      setExerciseFilter('All');
      setExercisePickerOpen(true);
    } catch (nextError) {
      setError(nextError);
    }
  }

  async function handleSelectExercise(exerciseId) {
    await runMutation(async (workoutId) => addExerciseToWorkout(workoutId, exerciseId));
    setExercisePickerOpen(false);
  }

  async function handleAddSet(workoutExerciseId) {
    await runMutation(() => addSetToWorkoutExercise(workoutExerciseId));
  }

  async function handleSaveSet(setId, values) {
    if (!workout?.session?.id) {
      return;
    }

    setSavingId(setId);
    try {
      await updateSetValues(setId, values);
      await refreshWorkout(workout.session.id);
    } catch (nextError) {
      setError(nextError);
    } finally {
      setSavingId(null);
    }
  }

  async function handleToggleSet(set, values) {
    if (!workout?.session?.id) {
      return;
    }

    setSavingId(set.id);
    try {
      await updateSetValues(set.id, values);
      await setSetCompleted(set.id, !set.completed);
      if (!set.completed) {
        startRestTimer();
      }
      await refreshWorkout(workout.session.id);
    } catch (nextError) {
      setError(nextError);
    } finally {
      setSavingId(null);
    }
  }

  async function handleDuplicateSet(set) {
    await runMutation(() => duplicateSet(set.id));
  }

  async function handleMoveExercise(exercise, direction) {
    await runMutation(() => moveWorkoutExercise(exercise.id, direction));
  }

  function handleDeleteSet(set) {
    Alert.alert(
      'Delete set?',
      `Set ${set.set_number} will be removed and the remaining sets will be renumbered.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => runMutation(() => deleteSet(set.id)),
        },
      ],
    );
  }

  function handleRemoveExercise(exercise) {
    Alert.alert(
      'Remove exercise?',
      `${exercise.name} and its sets will be removed from this active workout. Completed history is not affected.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => runMutation(() => removeExerciseFromWorkout(exercise.id)),
        },
      ],
    );
  }

  async function handleSaveWorkoutNotes(notes) {
    await runMutation((workoutId) => updateWorkoutNotes(workoutId, notes));
  }

  async function handleSaveExerciseNotes(workoutExerciseId, notes) {
    await runMutation(() => updateWorkoutExerciseNotes(workoutExerciseId, notes));
  }

  async function handleFinishWorkout() {
    if (!workout?.session?.id) {
      return;
    }

    try {
      await finishWorkout(workout.session.id);
      onBack();
    } catch (nextError) {
      setError(nextError);
    }
  }

  function handleDiscardWorkout() {
    if (!workout?.session?.id) {
      return;
    }

    Alert.alert(
      'Discard active workout?',
      'This deletes the unfinished workout, its exercises, and its sets. Completed workouts in history will stay intact.',
      [
        { text: 'Keep workout', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: async () => {
            try {
              await discardActiveWorkout(workout.session.id);
              onBack();
            } catch (nextError) {
              setError(nextError);
            }
          },
        },
      ],
    );
  }

  function startRestTimer() {
    setRestPaused(false);
    setRestRemaining(restSeconds);
    setRestTargetAt(Date.now() + restSeconds * 1000);
  }

  function pauseRestTimer() {
    if (!restTargetAt) {
      return;
    }
    setRestRemaining(Math.max(0, Math.ceil((restTargetAt - Date.now()) / 1000)));
    setRestPaused(true);
    setRestTargetAt(null);
  }

  function resumeRestTimer() {
    if (!restRemaining) {
      return;
    }
    setRestPaused(false);
    setRestTargetAt(Date.now() + restRemaining * 1000);
  }

  function resetRestTimer() {
    setRestPaused(false);
    setRestRemaining(restSeconds);
    setRestTargetAt(Date.now() + restSeconds * 1000);
  }

  function skipRestTimer() {
    setRestPaused(false);
    setRestRemaining(0);
    setRestTargetAt(null);
  }

  if (status === 'loading') {
    return (
      <View style={styles.stateCard}>
        <ActivityIndicator color={colors.primary} />
        <Text style={styles.stateText}>Opening active workout</Text>
      </View>
    );
  }

  if (status === 'error') {
    return (
      <View style={styles.stateCard}>
        <Text style={styles.errorTitle}>Workout unavailable</Text>
        <Text style={styles.errorBody}>{error?.message || 'Could not open the active workout.'}</Text>
      </View>
    );
  }

  return (
    <View style={styles.stack}>
      <View style={styles.sessionCard}>
        <View style={styles.accentLine} />
        <View style={styles.rowBetween}>
          <View style={styles.flex}>
            <View style={styles.inline}>
              <View style={styles.liveDot} />
              <Text style={styles.activeLabel}>Active Session</Text>
              <Text style={styles.syncBadge}>Local SQLite</Text>
            </View>
            <Text style={styles.cardTitle}>Strength Session</Text>
          </View>
          <View style={styles.inline}>
            <Pressable style={styles.finishButton} onPress={handleFinishWorkout}>
              <MaterialIcons name="check-circle" size={18} color={colors.onPrimary} />
              <Text style={styles.finishText}>Finish</Text>
            </Pressable>
            <OverflowMenu
              accessibilityLabel="Active workout options"
              options={[
                { label: 'Discard active workout', icon: 'delete-outline', destructive: true, onPress: handleDiscardWorkout },
              ]}
            />
          </View>
        </View>
        <View style={styles.statStrip}>
          <View style={styles.inline}>
            <MaterialIcons name="timer" size={18} color={colors.primary} />
            <Text style={styles.timerText}>{elapsed}</Text>
          </View>
          <View style={styles.inline}>
            <MaterialIcons name="done-all" size={16} color={colors.onSurfaceVariant} />
            <Text style={styles.metricLabel}>{completedSets} sets</Text>
          </View>
          <View style={styles.inline}>
            <MaterialIcons name="fitness-center" size={16} color={colors.onSurfaceVariant} />
            <Text style={styles.metricLabel}>{totalVolume}</Text>
          </View>
          <Pressable style={styles.iconButton} onPress={onBack} accessibilityRole="button" accessibilityLabel="Back to home">
            <MaterialIcons name="expand-more" size={18} color={colors.onSurfaceVariant} />
          </Pressable>
        </View>
      </View>

      {error ? (
        <View style={styles.inlineError}>
          <MaterialIcons name="error-outline" size={18} color={colors.error} />
          <Text style={styles.inlineErrorText}>{error.message}</Text>
        </View>
      ) : null}

      <SessionNotes notes={workout?.session?.notes || ''} onSave={handleSaveWorkoutNotes} />

      <View style={styles.restBanner}>
        <View style={[styles.restProgress, { width: `${restSeconds ? (restRemaining / restSeconds) * 100 : 0}%` }]} />
        <View style={styles.inline}>
          <View style={styles.restIcon}>
            <MaterialIcons name="hourglass-top" size={22} color={colors.secondary} />
          </View>
          <View>
            <Text style={styles.restLabel}>Rest Interval</Text>
            <Text style={styles.restTime}>{restRemaining ? formatTimer(restRemaining) : 'Ready'}</Text>
          </View>
        </View>
        <View style={styles.inline}>
          <Pressable style={styles.smallButton} onPress={restPaused ? resumeRestTimer : restTargetAt ? pauseRestTimer : startRestTimer}>
            <Text style={styles.smallButtonText}>{restPaused ? 'Resume' : restTargetAt ? 'Pause' : 'Start'}</Text>
          </Pressable>
          <Pressable style={styles.smallButton} onPress={resetRestTimer}>
            <Text style={styles.smallButtonText}>Reset</Text>
          </Pressable>
          <Pressable style={styles.smallButtonMuted} onPress={skipRestTimer}>
            <Text style={styles.smallButtonMutedText}>Skip</Text>
          </Pressable>
        </View>
      </View>

      {workout?.exercises.length ? (
        workout.exercises.map((exercise) => (
          <ExerciseCard
            key={exercise.id}
            exercise={exercise}
            compact={compact}
            onAddSet={handleAddSet}
            onSaveSet={handleSaveSet}
            onToggleSet={handleToggleSet}
            onDeleteSet={handleDeleteSet}
            onDuplicateSet={handleDuplicateSet}
            onRemoveExercise={handleRemoveExercise}
            onMoveExercise={handleMoveExercise}
            onSaveNotes={handleSaveExerciseNotes}
            savingId={savingId}
          />
        ))
      ) : (
        <View style={styles.emptyCard}>
          <MaterialIcons name="fitness-center" size={24} color={colors.primary} />
          <Text style={styles.emptyTitle}>No exercises yet</Text>
          <Text style={styles.emptyText}>Add an exercise to start logging sets into this local workout.</Text>
        </View>
      )}

      <Pressable style={styles.addExerciseButton} onPress={handleAddExercise}>
        <MaterialIcons name="add-circle" size={20} color={colors.primary} />
        <Text style={styles.addExerciseText}>Add Exercise</Text>
      </Pressable>

      <ExercisePicker
        visible={exercisePickerOpen}
        exercises={availableExercises}
        query={exerciseQuery}
        filter={exerciseFilter}
        onClose={() => setExercisePickerOpen(false)}
        onQueryChange={setExerciseQuery}
        onFilterChange={setExerciseFilter}
        onSelect={handleSelectExercise}
        onToggleFavorite={async (exerciseId) => {
          try {
            await toggleExerciseFavorite(exerciseId);
            const nextExercises = await listAvailableExercises(workout.session.id);
            setAvailableExercises(nextExercises);
          } catch (nextError) {
            setError(nextError);
          }
        }}
      />
    </View>
  );
}

function ExercisePicker({
  visible,
  exercises,
  query,
  filter,
  onClose,
  onQueryChange,
  onFilterChange,
  onSelect,
  onToggleFavorite,
}) {
  const filteredExercises = exercises.filter((exercise) => {
    const matchesFilter = filter === 'All' || (exercise.muscle_group || '').toLowerCase().includes(filter.toLowerCase());
    const lowered = query.trim().toLowerCase();
    const matchesQuery = !lowered || `${exercise.name} ${exercise.muscle_group || ''} ${exercise.equipment || ''}`.toLowerCase().includes(lowered);
    return matchesFilter && matchesQuery;
  });

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalSheet}>
          <View style={styles.rowBetween}>
            <View>
              <Text style={styles.modalTitle}>Choose Exercise</Text>
              <Text style={styles.modalSubtle}>Add one movement to this workout.</Text>
            </View>
            <Pressable style={styles.iconButton} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close exercise picker">
              <MaterialIcons name="close" size={20} color={colors.onSurfaceVariant} />
            </Pressable>
          </View>

          <View style={styles.searchBox}>
            <MaterialIcons name="search" size={18} color={colors.outline} />
            <TextInput
              style={styles.searchInput}
              value={query}
              onChangeText={onQueryChange}
              placeholder="Search exercises..."
              placeholderTextColor={colors.outline}
            />
            {query ? (
              <Pressable onPress={() => onQueryChange('')}>
                <MaterialIcons name="close" size={16} color={colors.onSurfaceVariant} />
              </Pressable>
            ) : null}
          </View>

          <View style={styles.filterRow}>
            {EXERCISE_PICKER_FILTERS.map((item) => {
              const active = item === filter;
              return (
                <Pressable
                  key={item}
                  style={[styles.filterPill, active && styles.filterPillActive]}
                  onPress={() => onFilterChange(item)}
                >
                  <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>{item}</Text>
                </Pressable>
              );
            })}
          </View>

          {filteredExercises.length ? (
            <ScrollView style={styles.exerciseList} showsVerticalScrollIndicator={false}>
              {filteredExercises.map((exercise) => (
                <View key={exercise.id} style={styles.exerciseOption}>
                  <Pressable
                    style={styles.favoriteButton}
                    onPress={() => onToggleFavorite(exercise.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`Toggle favorite for ${exercise.name}`}
                  >
                    <MaterialIcons name={exercise.favorite_at ? 'star' : 'star-border'} size={18} color={exercise.favorite_at ? colors.secondary : colors.onSurfaceVariant} />
                  </Pressable>
                  <Pressable
                    style={styles.exerciseOptionDetails}
                    onPress={() => onSelect(exercise.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`Add ${exercise.name} to workout`}
                  >
                    <View style={styles.flex}>
                      <Text style={styles.exerciseOptionName}>{exercise.name}</Text>
                      <Text style={styles.exerciseOptionMeta}>
                        {exercise.muscle_group}
                        {exercise.equipment ? ` - ${exercise.equipment}` : ''}
                      </Text>
                    </View>
                    <MaterialIcons name="add" size={22} color={colors.primary} />
                  </Pressable>
                </View>
              ))}
            </ScrollView>
          ) : (
            <View style={styles.emptyPicker}>
              <Text style={styles.emptyTitle}>No matching exercises</Text>
              <Text style={styles.emptyText}>Try another search or filter.</Text>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

function SessionNotes({ notes, onSave }) {
  const [draft, setDraft] = useState(notes);

  useEffect(() => {
    setDraft(notes);
  }, [notes]);

  return (
    <View style={styles.notesCard}>
      <View style={styles.inline}>
        <MaterialIcons name="notes" size={18} color={colors.primary} />
        <Text style={styles.metricLabel}>Workout notes</Text>
      </View>
      <TextInput
        style={styles.notesInput}
        value={draft}
        onChangeText={setDraft}
        onEndEditing={() => onSave(draft)}
        placeholder="Add session notes..."
        placeholderTextColor={colors.outline}
        multiline
      />
    </View>
  );
}

function ExerciseCard({ exercise, compact, onAddSet, onSaveSet, onToggleSet, onDeleteSet, onDuplicateSet, onRemoveExercise, onMoveExercise, onSaveNotes, savingId }) {
  return (
    <View style={styles.exerciseCard}>
      <View style={styles.rowBetween}>
        <View style={styles.flex}>
          <View style={styles.inlineWrap}>
            <Text style={styles.exerciseTitle}>{exercise.name}</Text>
            <Text style={styles.muscleBadge}>{exercise.muscle_group}</Text>
          </View>
          <Text style={styles.cardSubtle}>Last time: {exercise.last}</Text>
        </View>
        <OverflowMenu
          accessibilityLabel={`${exercise.name} options`}
          options={[
            { label: 'Move exercise up', icon: 'keyboard-arrow-up', onPress: () => onMoveExercise(exercise, 'up') },
            { label: 'Move exercise down', icon: 'keyboard-arrow-down', onPress: () => onMoveExercise(exercise, 'down') },
            { label: 'Remove exercise', icon: 'delete-outline', destructive: true, onPress: () => onRemoveExercise(exercise) },
          ]}
        />
      </View>

      <ExerciseNotes
        notes={exercise.notes || ''}
        onSave={(notes) => onSaveNotes(exercise.id, notes)}
      />

      <View style={styles.targetBox}>
        <MaterialIcons name="bolt" size={18} color={colors.primary} />
        <Text style={styles.targetText}>
          <Text style={styles.targetStrong}>Saved locally. </Text>
          Update weight and reps, then tap check to persist a completed set.
        </Text>
      </View>

      <View style={styles.tableHeader}>
        <Text style={[styles.tableHead, styles.setColumn]}>SET</Text>
        <Text style={[styles.tableHead, compact ? styles.prevColumnCompact : styles.prevColumn]}>PREV</Text>
        <Text style={[styles.tableHead, compact ? styles.inputColumnCompact : styles.inputColumn]}>KG</Text>
        <Text style={[styles.tableHead, compact ? styles.repsColumnCompact : styles.repsColumn]}>REPS</Text>
        <Text style={[styles.tableHead, styles.checkColumn]}>ACTIONS</Text>
      </View>

      {exercise.sets.map((set) => (
        <SetRow
          key={set.id}
          set={set}
          onSave={onSaveSet}
          onToggle={onToggleSet}
          onDelete={onDeleteSet}
          onDuplicate={onDuplicateSet}
          saving={savingId === set.id}
          compact={compact}
        />
      ))}

      <View style={styles.cardActions}>
        <Pressable style={styles.addSetButton} onPress={() => onAddSet(exercise.id)}>
          <MaterialIcons name="add" size={18} color={colors.primary} />
          <Text style={styles.addSetText}>Add Set</Text>
        </Pressable>
        <Text style={styles.persistedText}>Workout exercise #{exercise.id}</Text>
      </View>
    </View>
  );
}

function ExerciseNotes({ notes, onSave }) {
  const [draft, setDraft] = useState(notes);

  useEffect(() => {
    setDraft(notes);
  }, [notes]);

  return (
    <TextInput
      style={styles.exerciseNotesInput}
      value={draft}
      onChangeText={setDraft}
      onEndEditing={() => onSave(draft)}
      placeholder="Exercise notes..."
      placeholderTextColor={colors.outline}
    />
  );
}

function SetRow({ set, onSave, onToggle, onDelete, onDuplicate, saving, compact }) {
  const [weight, setWeight] = useState(formatWeight(set.weight_kg));
  const [reps, setReps] = useState(String(set.reps || 0));

  useEffect(() => {
    setWeight(formatWeight(set.weight_kg));
    setReps(String(set.reps || 0));
  }, [set.id, set.reps, set.weight_kg]);

  const values = { weightKg: weight, reps };

  return (
    <View style={[styles.setRow, set.completed && styles.setRowDone]}>
      <View style={styles.setColumn}>
        <View style={[styles.setNumber, set.completed && styles.setNumberDone]}>
          <Text style={[styles.setNumberText, set.completed && styles.setNumberTextDone]}>{set.set_number}</Text>
        </View>
      </View>
      <Text style={[styles.previousText, compact ? styles.prevColumnCompact : styles.prevColumn]}>-</Text>
      <TextInput
      style={[styles.input, compact ? styles.inputColumnCompact : styles.inputColumn]}
        value={weight}
        onChangeText={setWeight}
        onEndEditing={() => onSave(set.id, values)}
        keyboardType="decimal-pad"
        placeholderTextColor={colors.outline}
      />
      <TextInput
        style={[styles.input, compact ? styles.repsColumnCompact : styles.repsColumn]}
        value={reps}
        onChangeText={setReps}
        onEndEditing={() => onSave(set.id, values)}
        keyboardType="number-pad"
        placeholderTextColor={colors.outline}
      />
      <View style={styles.checkColumn}>
        <OverflowMenu
          accessibilityLabel={`Set ${set.set_number} options`}
          style={styles.setOverflowTrigger}
          disabled={saving}
          options={[
            { label: 'Duplicate set', icon: 'content-copy', disabled: saving, onPress: () => onDuplicate(set) },
            { label: 'Delete set', icon: 'delete-outline', destructive: true, disabled: saving, onPress: () => onDelete(set) },
          ]}
        />
        <Pressable
          style={[styles.checkButton, compact && styles.checkButtonCompact, set.completed && styles.checkButtonDone]}
          onPress={() => onToggle(set, values)}
          disabled={saving}
          accessibilityRole="button"
          accessibilityLabel={`${set.completed ? 'Mark set incomplete' : 'Complete set'} ${set.set_number}`}
        >
          {saving ? (
            <ActivityIndicator color={set.completed ? colors.onPrimary : colors.primary} />
          ) : set.completed ? (
            <MaterialIcons name="check" size={24} color={colors.onPrimary} />
          ) : (
            <View style={styles.emptyCheck} />
          )}
        </Pressable>
      </View>
    </View>
  );
}

function formatElapsed(startedAt, tick) {
  const elapsedSeconds = Math.max(
    0,
    Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000) + tick * 0,
  );
  const minutes = Math.floor(elapsedSeconds / 60);
  const seconds = elapsedSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function formatWeight(weight) {
  const rounded = Math.round(Number(weight || 0) * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function formatTimer(seconds) {
  const minutes = Math.floor(seconds / 60);
  const restSeconds = seconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(restSeconds).padStart(2, '0')}`;
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  stateCard: {
    minHeight: 180,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radius.xl,
    backgroundColor: colors.surfaceContainer,
  },
  stateText: { ...typography.body, color: colors.onSurfaceVariant },
  errorTitle: { ...typography.title, color: colors.error },
  errorBody: { ...typography.body, color: colors.onSurfaceVariant, textAlign: 'center' },
  sessionCard: {
    padding: spacing.md,
    paddingTop: spacing.lg,
    borderRadius: radius.xl,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    gap: spacing.sm,
  },
  accentLine: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 4,
    backgroundColor: colors.primary,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    flexWrap: 'wrap',
  },
  flex: { flex: 1 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  inlineWrap: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  liveDot: { width: 8, height: 8, borderRadius: 8, backgroundColor: colors.primary },
  activeLabel: { ...typography.label, color: colors.primary, textTransform: 'uppercase' },
  syncBadge: {
    ...typography.label,
    fontSize: 10,
    color: colors.onSurfaceVariant,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceHigh,
  },
  cardTitle: { ...typography.title, color: colors.onSurface, marginTop: 4 },
  finishButton: {
    height: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.primary,
  },
  finishText: { ...typography.title, fontSize: 15, color: colors.onPrimary },
  statStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    flexWrap: 'wrap',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceLow,
  },
  timerText: { ...typography.metricSmall, color: colors.onSurface },
  metricLabel: { ...typography.label, color: colors.onSurface },
  iconButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceHigh,
  },
  inlineError: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: 'rgba(255, 180, 171, 0.08)',
  },
  inlineErrorText: { ...typography.caption, color: colors.error, flex: 1 },
  notesCard: {
    padding: spacing.md,
    borderRadius: radius.xl,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
  },
  notesInput: {
    minHeight: 72,
    borderRadius: radius.lg,
    padding: spacing.sm,
    backgroundColor: colors.surfaceLow,
    color: colors.onSurface,
    textAlignVertical: 'top',
    ...typography.body,
  },
  restBanner: {
    padding: spacing.sm,
    borderRadius: radius.xl,
    backgroundColor: colors.surfaceHigh,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  restProgress: {
    position: 'absolute',
    left: 0,
    bottom: 0,
    width: '100%',
    height: 4,
    backgroundColor: colors.secondary,
  },
  restIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 185, 95, 0.15)',
  },
  restLabel: { ...typography.label, color: colors.secondary, textTransform: 'uppercase' },
  restTime: { ...typography.metric, color: colors.secondary },
  smallButton: {
    minHeight: 40,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceVariant,
  },
  smallButtonText: { ...typography.label, color: colors.onSurface },
  smallButtonMuted: {
    minHeight: 40,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceContainer,
  },
  smallButtonMutedText: { ...typography.label, color: colors.onSurfaceVariant },
  emptyCard: {
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.xl,
    borderRadius: radius.xl,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.border,
  },
  emptyTitle: { ...typography.title, color: colors.onSurface },
  emptyText: { ...typography.body, color: colors.onSurfaceVariant, textAlign: 'center' },
  exerciseCard: {
    padding: spacing.md,
    borderRadius: radius.xl,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
  },
  exerciseTitle: { ...typography.title, color: colors.onSurface },
  muscleBadge: {
    ...typography.label,
    fontSize: 10,
    color: colors.onSurfaceVariant,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceVariant,
    textTransform: 'uppercase',
  },
  cardSubtle: { ...typography.caption, color: colors.onSurfaceVariant, marginTop: 2 },
  exerciseNotesInput: {
    minHeight: 42,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.surfaceLow,
    color: colors.onSurface,
    ...typography.caption,
  },
  targetBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: 'rgba(158, 233, 57, 0.1)',
  },
  targetText: { ...typography.caption, color: colors.onSurface, flex: 1 },
  targetStrong: { color: colors.primary, fontWeight: '700' },
  tableHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4 },
  tableHead: { ...typography.label, color: colors.onSurfaceVariant, textTransform: 'uppercase' },
  setRow: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    padding: 6,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceLow,
  },
  setRowDone: { backgroundColor: 'rgba(158, 233, 57, 0.1)' },
  setColumn: { width: 30 },
  prevColumn: { flex: 1, minWidth: 36 },
  prevColumnCompact: { flex: 1, minWidth: 24 },
  inputColumn: { width: 64 },
  inputColumnCompact: { width: 54 },
  repsColumn: { width: 52 },
  repsColumnCompact: { width: 44 },
  checkColumn: { width: 80, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4 },
  setNumber: {
    width: 28,
    height: 28,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceVariant,
  },
  setNumberDone: { backgroundColor: 'rgba(158, 233, 57, 0.18)' },
  setNumberText: { ...typography.label, color: colors.onSurface },
  setNumberTextDone: { color: colors.primary },
  previousText: { ...typography.label, color: colors.onSurfaceVariant },
  input: {
    height: 44,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceHigh,
    color: colors.onSurface,
    textAlign: 'center',
    ...typography.metricSmall,
  },
  checkButton: {
    width: 44,
    height: 44,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceHigh,
  },
  checkButtonCompact: { width: 40, height: 40 },
  setOverflowTrigger: { width: 32, height: 40, backgroundColor: 'transparent' },
  checkButtonDone: { backgroundColor: colors.primary },
  emptyCheck: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.surfaceVariant },
  cardActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 2,
  },
  addSetButton: {
    height: 40,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceHigh,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  addSetText: { ...typography.title, fontSize: 13, color: colors.onSurface },
  persistedText: { ...typography.caption, color: colors.onSurfaceVariant },
  addExerciseButton: {
    height: 48,
    borderRadius: radius.xl,
    backgroundColor: colors.surfaceHigh,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  addExerciseText: { ...typography.title, color: colors.onSurface },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.62)',
  },
  modalSheet: {
    maxHeight: '78%',
    padding: spacing.lg,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.md,
  },
  modalTitle: { ...typography.headline, color: colors.onSurface },
  modalSubtle: { ...typography.caption, color: colors.onSurfaceVariant },
  exerciseList: { maxHeight: 420 },
  exerciseOption: {
    minHeight: 60,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  exerciseOptionDetails: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  exerciseOptionName: { ...typography.title, color: colors.onSurface },
  exerciseOptionMeta: { ...typography.caption, color: colors.onSurfaceVariant, marginTop: 2 },
  emptyPicker: {
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.xl,
    borderRadius: radius.xl,
    backgroundColor: colors.surfaceLow,
  },
});
