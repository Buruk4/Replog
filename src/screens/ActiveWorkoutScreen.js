import { MaterialIcons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, Vibration, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../components/Button';
import { PlateCalculatorModal } from '../components/PlateCalculatorModal';
import { SearchBar, StateCard } from '../components/ScreenPrimitives';
import { colors, radius, spacing, trackingModeStyle, typography } from '../constants/theme';
import { EXERCISE_FILTERS, matchesExerciseMuscleFilter } from '../constants/exerciseFilters';
import { OverflowMenu } from '../components/OverflowMenu';
import { useWeightUnit } from '../context/UnitContext';
import { syncMotivationNotifications } from '../services/notificationService';
import {
  formatNumber,
  formatWeightWithUnit,
  getWeightStep,
  toDisplayWeight,
  toStorageKg,
} from '../utils/units';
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
  setSetType,
  toggleExerciseFavorite,
  updateWorkoutExerciseNotes,
  updateWorkoutNotes,
  updateSetValues,
} from '../services/workoutService';
import { getDefaultRestSeconds } from '../db/database';

export function ActiveWorkoutScreen({ onBack }) {
  const { unit } = useWeightUnit();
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
  const [setTimers, setSetTimers] = useState({});
  const [finishing, setFinishing] = useState(false);
  const [plateCalcWeight, setPlateCalcWeight] = useState(null);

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
        Vibration.vibrate([0, 220, 120, 220]);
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
      return formatWeightWithUnit(0, unit);
    }

    const volumeKg = workout.exercises.reduce((sum, exercise) => {
      const exerciseVolume = exercise.sets.reduce((setSum, set) => {
        if (!set.completed || set.set_type === 'warmup') {
          return setSum;
        }
        return setSum + Number(set.weight_kg || 0) * Number(set.reps || 0);
      }, 0);

      return sum + exerciseVolume;
    }, 0);

    return formatWeightWithUnit(volumeKg, unit);
  }, [unit, workout]);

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

  async function handleCycleSetType(set) {
    if (!workout?.session?.id) {
      return;
    }
    const order = ['normal', 'warmup', 'failure'];
    const currentIndex = order.indexOf(set.set_type || 'normal');
    const nextType = order[(currentIndex + 1) % order.length];
    await runMutation(() => setSetType(set.id, nextType));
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
    if (!workout?.session?.id || finishing) {
      return;
    }

    setError(null);
    setFinishing(true);
    try {
      await finishWorkout(workout.session.id);
      syncMotivationNotifications().catch(() => {});
      onBack();
    } catch (nextError) {
      setError(nextError);
    } finally {
      setFinishing(false);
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

  function getSetElapsedSeconds(setId) {
    const timer = setTimers[setId];
    if (!timer) {
      return 0;
    }
    if (timer.running) {
      return (timer.pausedElapsed || 0) / 1000 + (Date.now() - timer.startTime) / 1000;
    }
    return (timer.pausedElapsed || 0) / 1000;
  }

  function isSetTimerRunning(setId) {
    return Boolean(setTimers[setId]?.running);
  }

  async function startSetTimer(setId) {
    setSetTimers((prev) => ({
      ...prev,
      [setId]: { startTime: Date.now(), pausedElapsed: 0, running: true },
    }));
  }

  async function pauseSetTimer(setId) {
    const timer = setTimers[setId];
    if (!timer?.running) {
      return;
    }
    setSetTimers((prev) => {
      const current = prev[setId];
      if (!current) {
        return prev;
      }
      return {
        ...prev,
        [setId]: {
          ...current,
          running: false,
          pausedElapsed: (current.pausedElapsed || 0) + (Date.now() - current.startTime),
        },
      };
    });
  }

  async function resumeSetTimer(setId) {
    const timer = setTimers[setId];
    if (!timer || timer.running) {
      return;
    }
    setSetTimers((prev) => ({
      ...prev,
      [setId]: { ...timer, startTime: Date.now(), running: true },
    }));
  }

  async function stopSetTimer(setId) {
    setSetTimers((prev) => {
      const current = prev[setId];
      if (!current) {
        return prev;
      }
      if (!current.running) {
        return prev;
      }
      return {
        ...prev,
        [setId]: {
          ...current,
          running: false,
          pausedElapsed: (current.pausedElapsed || 0) + (Date.now() - current.startTime),
        },
      };
    });
  }

  async function handleFinishTimedSet(set) {
    if (!workout?.session?.id) {
      return;
    }

    const elapsedSeconds = Math.max(
      0,
      Math.ceil(getSetElapsedSeconds(set.id)),
    );

    stopSetTimer(set.id);

    setSavingId(set.id);
    try {
      await updateSetValues(set.id, {
        weightKg: '0',
        reps: '0',
        durationSeconds: String(elapsedSeconds),
      });
      await setSetCompleted(set.id, true);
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

  async function handleSaveTimedSetValues(setId, values) {
    if (!workout?.session?.id) {
      return;
    }

    setSavingId(setId);
    try {
      await updateSetValues(setId, {
        weightKg: '0',
        reps: '0',
        ...values,
      });
      await refreshWorkout(workout.session.id);
    } catch (nextError) {
      setError(nextError);
    } finally {
      setSavingId(null);
    }
  }

  if (status === 'loading') {
    return (
      <StateCard
        loading
        title="Opening active workout"
        body="Preparing your local workout session."
      />
    );
  }

  if (status === 'error') {
    return (
      <StateCard
        error
        title="Workout unavailable"
        body={error?.message || 'Could not open the active workout.'}
      />
    );
  }

  const restActive = Boolean(restTargetAt || restPaused || restRemaining > 0);

  return (
    <View style={styles.stack}>
      <View style={styles.sessionCard}>
        <View style={styles.accentLine} />
        <View style={styles.rowBetween}>
          <View style={styles.flex}>
            <View style={styles.inline}>
              <View style={styles.liveDot} />
              <Text style={styles.activeLabel}>Active Session</Text>
            </View>
            <Text style={styles.cardTitle}>Strength Session</Text>
          </View>
          <View style={styles.inline}>
            <Button
              title={finishing ? 'Saving...' : 'Finish'}
              icon="check-circle"
              onPress={handleFinishWorkout}
              disabled={finishing}
            />
            <OverflowMenu
              accessibilityLabel="Active workout options"
              options={[
                { label: 'Plate calculator', icon: 'calculate', onPress: () => setPlateCalcWeight(0) },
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
          <Button
            variant={restActive ? 'ghost' : 'tonal'}
            title={restPaused ? 'Resume' : restTargetAt ? 'Pause' : `Start ${formatTimer(restSeconds)}`}
            onPress={restPaused ? resumeRestTimer : restTargetAt ? pauseRestTimer : startRestTimer}
            style={styles.restAction}
          />
          {restActive ? (
            <>
              <Button variant="ghost" title="Reset" onPress={resetRestTimer} style={styles.restAction} />
              <Button variant="ghost" title="Skip" onPress={skipRestTimer} style={styles.restAction} />
            </>
          ) : null}
        </View>
      </View>

      {workout?.exercises.length ? (
        workout.exercises.map((exercise) => (
          <ExerciseCard
            key={exercise.id}
            exercise={exercise}
            unit={unit}
            compact={compact}
            onAddSet={handleAddSet}
            onSaveSet={handleSaveSet}
            onToggleSet={handleToggleSet}
            onCycleSetType={handleCycleSetType}
            onDeleteSet={handleDeleteSet}
            onDuplicateSet={handleDuplicateSet}
            onRemoveExercise={handleRemoveExercise}
            onMoveExercise={handleMoveExercise}
            onSaveNotes={handleSaveExerciseNotes}
            onOpenPlateCalc={(weight) => setPlateCalcWeight(weight)}
            savingId={savingId}
            onFinishTimedSet={handleFinishTimedSet}
            onSaveTimedSetValues={handleSaveTimedSetValues}
            setTimers={setTimers}
            startSetTimer={startSetTimer}
            pauseSetTimer={pauseSetTimer}
            resumeSetTimer={resumeSetTimer}
          />
        ))
      ) : (
        <View style={styles.emptyCard}>
          <MaterialIcons name="fitness-center" size={24} color={colors.primary} />
          <Text style={styles.emptyTitle}>No exercises yet</Text>
          <Text style={styles.emptyText}>Add an exercise to start logging sets into this local workout.</Text>
        </View>
      )}

      <Button variant="secondary" title="Add exercise" icon="add" onPress={handleAddExercise} />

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
      <PlateCalculatorModal
        visible={plateCalcWeight !== null}
        initialWeight={plateCalcWeight}
        onClose={() => setPlateCalcWeight(null)}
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
  const insets = useSafeAreaInsets();
  const filteredExercises = exercises.filter((exercise) => {
    const matchesFilter = matchesExerciseMuscleFilter(exercise.muscle_group, filter);
    const lowered = query.trim().toLowerCase();
    const matchesQuery = !lowered || `${exercise.name} ${exercise.muscle_group || ''} ${exercise.equipment || ''}`.toLowerCase().includes(lowered);
    return matchesFilter && matchesQuery;
  });

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.modalOverlay}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close exercise picker"
        />
        <View style={[styles.modalSheet, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
          <View style={styles.rowBetween}>
            <View>
              <Text style={styles.modalTitle}>Choose Exercise</Text>
              <Text style={styles.modalSubtle}>Add one movement to this workout.</Text>
            </View>
            <Button
              variant="icon"
              icon="close"
              onPress={onClose}
              accessibilityLabel="Close exercise picker"
            />
          </View>

          <SearchBar
            value={query}
            onChangeText={onQueryChange}
            placeholder="Search exercises..."
          />

          <ScrollView
            horizontal
            style={styles.filterScroller}
            contentContainerStyle={styles.filterRow}
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {EXERCISE_FILTERS.map((item) => {
              const active = item === filter;
              return (
                <Pressable
                  key={item}
                  style={[styles.filterPill, active && styles.filterPillActive]}
                  onPress={() => onFilterChange(item)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  {active ? <MaterialIcons name="check" size={14} color={colors.onPrimary} /> : null}
                  <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>{item}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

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
      </KeyboardAvoidingView>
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

function ExerciseCard({
  exercise,
  unit,
  compact,
  onAddSet,
  onSaveSet,
  onToggleSet,
  onCycleSetType,
  onDeleteSet,
  onDuplicateSet,
  onRemoveExercise,
  onMoveExercise,
  onSaveNotes,
  onOpenPlateCalc,
  savingId,
  onFinishTimedSet,
  onSaveTimedSetValues,
  setTimers,
  startSetTimer,
  pauseSetTimer,
  resumeSetTimer,
}) {
  const mode = exercise.tracking_mode || 'weighted';
  const modeInfo = trackingModeStyle[mode];
  const prevByNumber = useMemo(() => {
    const map = {};
    for (const prev of exercise.previousSets || []) {
      map[prev.set_number] = prev;
    }
    return map;
  }, [exercise.previousSets]);

  const firstWeight = exercise.sets?.[0]?.weight_kg
    ? toDisplayWeight(exercise.sets[0].weight_kg, unit)
    : 0;

  return (
    <View style={[styles.exerciseCard, modeInfo && { borderLeftWidth: 4, borderLeftColor: modeInfo.color }]}>
      <View style={styles.rowBetween}>
        <View style={styles.flex}>
          <View style={styles.inlineWrap}>
            <Text style={styles.exerciseTitle}>{exercise.name}</Text>
            <View style={[styles.modeBadge, { backgroundColor: modeInfo.background }]}>
              <Text style={[styles.modeBadgeText, { color: modeInfo.color }]}>{mode.charAt(0).toUpperCase() + mode.slice(1)}</Text>
            </View>
            <Text style={styles.muscleBadge}>{exercise.muscle_group}</Text>
          </View>
          <Text style={styles.cardSubtle}>
            Last time: {formatLastSummary(exercise.previousSets, mode, unit)}
          </Text>
        </View>
        <OverflowMenu
          accessibilityLabel={`${exercise.name} options`}
          options={[
            ...(mode === 'weighted'
              ? [{ label: 'Plate calculator', icon: 'calculate', onPress: () => onOpenPlateCalc(firstWeight) }]
              : []),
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

      {!exercise.sets.length ? (
        <View style={styles.targetBox}>
          <MaterialIcons name={mode === 'timed' ? 'timer' : 'bolt'} size={17} color={colors.primary} />
          <Text style={styles.targetText}>
            {mode === 'weighted'
              ? 'Add a set, enter weight and reps, then tap check to save.'
              : mode === 'reps'
                ? 'Add a set, enter reps, then tap check to save.'
                : 'Add a set and start the timer to log hold duration.'}
          </Text>
        </View>
      ) : null}

      {mode === 'timed' ? (
        <View style={[styles.tableHeader, styles.timedHeader]}>
          <Text style={[styles.tableHead, styles.setColumn]}>SET</Text>
          <Text style={[styles.tableHead, styles.timedHeadTimer]}>ELAPSED</Text>
          <Text style={[styles.tableHead, styles.timedHeadActions]}>MORE</Text>
        </View>
      ) : (
        <View style={styles.tableHeader}>
          <Text style={[styles.tableHead, styles.setColumn]}>SET</Text>
          <Text style={[styles.tableHead, compact ? styles.prevColumnCompact : styles.prevColumn]}>PREV</Text>
          {mode !== 'reps' && (
            <Text style={[styles.tableHead, compact ? styles.inputColumnCompact : styles.inputColumn]}>{unit.toUpperCase()}</Text>
          )}
          <Text style={[styles.tableHead, compact ? styles.repsColumnCompact : styles.repsColumn]}>REPS</Text>
          <Text style={[styles.tableHead, styles.checkColumn]}>ACTIONS</Text>
        </View>
      )}

      {exercise.sets.map((set) => {
        if (mode === 'timed') {
          return (
            <TimedSetRow
              key={set.id}
              set={set}
              exercise={exercise}
              onSave={onSaveTimedSetValues}
              onFinish={onFinishTimedSet}
              onDelete={onDeleteSet}
              onDuplicate={onDuplicateSet}
              saving={savingId === set.id}
              compact={compact}
              setTimers={setTimers}
              startSetTimer={startSetTimer}
              pauseSetTimer={pauseSetTimer}
              resumeSetTimer={resumeSetTimer}
            />
          );
        }
        return (
          <SetRow
            key={set.id}
            set={set}
            mode={mode}
            unit={unit}
            previousSet={prevByNumber[set.set_number] || null}
            bestStats={exercise.bestStats}
            onSave={onSaveSet}
            onToggle={onToggleSet}
            onCycleSetType={onCycleSetType}
            onDelete={onDeleteSet}
            onDuplicate={onDuplicateSet}
            saving={savingId === set.id}
            compact={compact}
          />
        );
      })}

      <View style={styles.cardActions}>
        <Button
          variant="tonal"
          title="Add set"
          icon="add"
          onPress={() => onAddSet(exercise.id)}
          style={styles.addSetButton}
        />
        <Text style={styles.persistedText}>
          {exercise.sets.filter((set) => set.completed).length}/{exercise.sets.length} sets done
        </Text>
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

function SetRow({
  set,
  mode,
  unit,
  previousSet,
  bestStats,
  onSave,
  onToggle,
  onCycleSetType,
  onDelete,
  onDuplicate,
  saving,
  compact,
}) {
  const [weight, setWeight] = useState(formatNumber(toDisplayWeight(set.weight_kg, unit)));
  const [reps, setReps] = useState(String(set.reps || 0));
  const [focusedField, setFocusedField] = useState(null);

  useEffect(() => {
    setWeight(formatNumber(toDisplayWeight(set.weight_kg, unit)));
    setReps(String(set.reps || 0));
  }, [set.id, set.reps, set.weight_kg, unit]);

  const toStorageValues = (nextWeight, nextReps) => ({
    weightKg: String(toStorageKg(nextWeight, unit)),
    reps: nextReps,
  });

  const values = toStorageValues(weight, reps);
  const setType = set.set_type || 'normal';
  const isWarmup = setType === 'warmup';
  const isFailure = setType === 'failure';

  const prevLabel = previousSet
    ? mode === 'reps'
      ? `${previousSet.reps}r`
      : `${formatNumber(toDisplayWeight(previousSet.weight_kg, unit))}×${previousSet.reps}`
    : '—';

  const isPr = Boolean(set.completed) && !isWarmup && isSetPersonalRecord(set, mode, bestStats);

  function handleCopyPrevious() {
    if (!previousSet) {
      return;
    }
    const nextW = formatNumber(toDisplayWeight(previousSet.weight_kg, unit));
    const nextR = String(previousSet.reps || 0);
    setWeight(nextW);
    setReps(nextR);
    onSave(set.id, toStorageValues(nextW, nextR));
  }

  return (
    <View style={[styles.setRow, set.completed && styles.setRowDone, isWarmup && styles.setRowWarmup]}>
      <View style={styles.setColumn}>
        <Pressable
          style={[
            styles.setNumber,
            set.completed && styles.setNumberDone,
            isWarmup && styles.setNumberWarmup,
            isFailure && styles.setNumberFailure,
          ]}
          onPress={() => onCycleSetType(set)}
          disabled={saving}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={`Set ${set.set_number} type ${setType}. Tap to cycle normal, warm-up, failure`}
        >
          <Text
            style={[
              styles.setNumberText,
              set.completed && styles.setNumberTextDone,
              isWarmup && styles.setNumberTextWarmup,
              isFailure && styles.setNumberTextFailure,
            ]}
          >
            {isWarmup ? 'W' : isFailure ? 'F' : set.set_number}
          </Text>
        </Pressable>
      </View>
      <Pressable
        style={compact ? styles.prevColumnCompact : styles.prevColumn}
        onPress={handleCopyPrevious}
        disabled={!previousSet || saving}
        accessibilityRole={previousSet ? 'button' : undefined}
        accessibilityLabel={previousSet ? `Copy previous set ${prevLabel}` : undefined}
      >
        <Text
          style={[styles.previousText, previousSet && styles.previousTextTappable]}
          numberOfLines={1}
        >
          {prevLabel}
        </Text>
        {isPr ? <Text style={styles.inlinePrTag}>PR</Text> : null}
      </Pressable>
      {mode !== 'reps' && (
        <TextInput
          style={[
            styles.input,
            compact ? styles.inputColumnCompact : styles.inputColumn,
            focusedField === 'weight' && styles.inputFocused,
          ]}
          value={weight}
          onChangeText={setWeight}
          onFocus={() => setFocusedField('weight')}
          onBlur={() => setFocusedField(null)}
          onEndEditing={() => onSave(set.id, values)}
          keyboardType="decimal-pad"
          placeholderTextColor={colors.outline}
        />
      )}
      <TextInput
        style={[
          styles.input,
          compact ? styles.repsColumnCompact : styles.repsColumn,
          focusedField === 'reps' && styles.inputFocused,
        ]}
        value={reps}
        onChangeText={setReps}
        onFocus={() => setFocusedField('reps')}
        onBlur={() => setFocusedField(null)}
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
            ...(mode === 'weighted'
              ? [
                  {
                    label: `Bump +${getWeightStep(unit)} ${unit}`,
                    icon: 'add',
                    disabled: saving,
                    onPress: () => {
                      const bumped = formatNumber(Math.max(0, Number(weight || 0) + getWeightStep(unit)));
                      setWeight(bumped);
                      onSave(set.id, toStorageValues(bumped, reps));
                    },
                  },
                ]
              : []),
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

function TimedSetRow({
  set,
  exercise,
  onSave,
  onFinish,
  onDelete,
  onDuplicate,
  saving,
  compact,
  setTimers,
  startSetTimer,
  pauseSetTimer,
  resumeSetTimer,
}) {
  const [isAdjusting, setIsAdjusting] = useState(false);
  const [adjustInput, setAdjustInput] = useState('');

  const mode = exercise.tracking_mode || 'weighted';
  const modeInfo = trackingModeStyle[mode];

  const timer = setTimers?.[set.id];
  const running = Boolean(timer?.running);
  const liveElapsed = timer
    ? Math.floor(
      ((timer.pausedElapsed || 0) +
        (timer.running ? Date.now() - timer.startTime : 0)) / 1000,
    )
    : 0;
  const elapsed = set.completed ? Number(set.duration_seconds || 0) : Math.max(0, liveElapsed);
  const timerLabel = running || elapsed > 0 ? formatDuration(elapsed) : '--:--';

  async function handleStart() {
    await startSetTimer(set.id);
  }

  async function handleFinish() {
    await onFinish(set);
  }

  function handleStartAdjust() {
    setAdjustInput(formatDuration(set.duration_seconds));
    setIsAdjusting(true);
  }

  async function handleSaveAdjust() {
    const parsed = parseDurationInput(adjustInput);
    const seconds = Number.isFinite(parsed) ? Math.max(0, Math.round(parsed)) : null;
    if (seconds === null) {
      return;
    }
    await onSave(set.id, { durationSeconds: String(seconds) });
    setIsAdjusting(false);
  }

  const isCompleted = Boolean(set.completed);
  const statusLabel = isCompleted
    ? 'Completed'
    : running
      ? 'Running'
      : elapsed > 0
        ? 'Paused'
        : 'Ready';

  return (
    <View style={[styles.timedSetRow, isCompleted && styles.setRowDone]}>
      <View style={styles.timedTopRow}>
        <View style={styles.setColumn}>
          <View style={[styles.setNumber, isCompleted && styles.setNumberDone]}>
            <Text style={[styles.setNumberText, isCompleted && styles.setNumberTextDone]}>{set.set_number}</Text>
          </View>
        </View>
        <View style={styles.timerDisplay}>
          <MaterialIcons name="timer" size={15} color={isCompleted ? colors.primary : modeInfo.color} />
          <Text style={[styles.timerValue, { color: isCompleted ? colors.primary : modeInfo.color }]}>{timerLabel}</Text>
        </View>
        <View style={styles.timedActions}>
          {isCompleted ? (
            <Pressable style={styles.timedCheckDone} disabled accessibilityRole="button" accessibilityLabel={`Set ${set.set_number} completed`}>
              <MaterialIcons name="check" size={20} color={colors.onPrimary} />
            </Pressable>
          ) : (
            <OverflowMenu
              accessibilityLabel={`Set ${set.set_number} options`}
              style={styles.timedOverflowTrigger}
              disabled={Boolean(saving)}
              options={[
                { label: 'Duplicate set', icon: 'content-copy', disabled: Boolean(saving), onPress: () => onDuplicate(set) },
                { label: 'Delete set', icon: 'delete-outline', destructive: true, disabled: Boolean(saving), onPress: () => onDelete(set) },
              ]}
            />
          )}
        </View>
      </View>

      <View style={styles.timedTimerRow}>
        {isCompleted && isAdjusting ? (
          <>
            <TextInput
              style={[styles.input, styles.timedAdjustInput]}
              value={adjustInput}
              onChangeText={setAdjustInput}
              keyboardType="default"
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={8}
              placeholder="1:30"
              placeholderTextColor={colors.outline}
              editable={!saving}
              accessibilityLabel={`Edit set ${set.set_number} duration`}
            />
            <View style={styles.timerControls}>
              <Button
                variant="ghost"
                title="Cancel"
                icon="close"
                iconSize={15}
                onPress={() => setIsAdjusting(false)}
                disabled={Boolean(saving)}
                style={styles.timerButton}
                textStyle={styles.timerButtonText}
              />
              <Button
                variant="ghost"
                title="Save"
                icon="check"
                iconSize={15}
                onPress={handleSaveAdjust}
                disabled={Boolean(saving)}
                style={styles.timerButton}
                textStyle={styles.timerButtonText}
              />
            </View>
          </>
        ) : isCompleted ? (
          <>
            <Text style={styles.timerDoneText}>{statusLabel}</Text>
            <View style={styles.timerControls}>
              <Button
                variant="ghost"
                title="Edit time"
                icon="edit"
                iconSize={15}
                onPress={handleStartAdjust}
                disabled={Boolean(saving)}
                style={styles.timerButton}
                textStyle={styles.timerButtonText}
              />
            </View>
          </>
        ) : (
          <>
            <Text style={styles.timerHint}>{statusLabel}</Text>
            <View style={styles.timerControls}>
              {running ? (
                <>
                  <Button
                    variant="ghost"
                    title="Pause"
                    icon="pause"
                    iconSize={15}
                    onPress={() => pauseSetTimer(set.id)}
                    disabled={Boolean(saving)}
                    style={styles.timerButton}
                    textStyle={styles.timerButtonText}
                  />
                  <Button
                    variant="ghost"
                    title="Finish"
                    icon="stop"
                    iconSize={15}
                    onPress={handleFinish}
                    disabled={Boolean(saving)}
                    style={styles.timerButton}
                    textStyle={styles.timerButtonText}
                  />
                </>
              ) : elapsed > 0 ? (
                <>
                  <Button
                    variant="ghost"
                    title="Resume"
                    icon="play-arrow"
                    iconSize={15}
                    onPress={() => resumeSetTimer(set.id)}
                    disabled={Boolean(saving)}
                    style={styles.timerButton}
                    textStyle={styles.timerButtonText}
                  />
                  <Button
                    variant="ghost"
                    title="Finish"
                    icon="stop"
                    iconSize={15}
                    onPress={handleFinish}
                    disabled={Boolean(saving)}
                    style={styles.timerButton}
                    textStyle={styles.timerButtonText}
                  />
                </>
              ) : (
                <Button
                  variant="ghost"
                  title="Start"
                  icon="play-arrow"
                  iconSize={15}
                  onPress={handleStart}
                  disabled={Boolean(saving)}
                  style={styles.timerButton}
                  textStyle={styles.timerButtonText}
                />
              )}
            </View>
          </>
        )}
      </View>
    </View>
  );
}

function parseDurationInput(value) {
  const clean = String(value ?? '').trim();
  if (!clean) {
    return null;
  }
  const parts = clean.split(':');
  if (parts.length === 2) {
    const minutes = Number.parseInt(parts[0], 10);
    const seconds = Number.parseInt(parts[1], 10);
    if (!Number.isFinite(minutes) || !Number.isFinite(seconds) || seconds < 0 || seconds > 59) {
      return null;
    }
    return minutes * 60 + seconds;
  }
  const parsed = Number(clean);
  return Number.isFinite(parsed) ? parsed : null;
}

function formatDuration(totalSeconds) {
  const total = Math.max(0, Math.round(Number(totalSeconds || 0)));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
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

function isSetPersonalRecord(set, mode, bestStats) {
  if (!bestStats) {
    return false;
  }
  if (mode === 'weighted') {
    const w = Number(set.weight_kg || 0);
    const r = Number(set.reps || 0);
    const e1rm = w > 0 && r > 0 ? w * (1 + r / 30) : 0;
    return bestStats.bestWeightKg > 0 && (w > bestStats.bestWeightKg || e1rm > bestStats.bestE1rm);
  }
  if (mode === 'reps') {
    const r = Number(set.reps || 0);
    return bestStats.bestReps > 0 && r > bestStats.bestReps;
  }
  return false;
}

function formatLastSummary(previousSets, mode, unit) {
  if (!previousSets || !previousSets.length) {
    return 'No previous sets';
  }
  const first = previousSets[0];
  if (mode === 'reps') {
    return `${previousSets.length} × ${first.reps || 0} reps`;
  }
  if (mode === 'timed') {
    return `${previousSets.length} × ${formatDuration(first.duration_seconds)}`;
  }
  return `${previousSets.length} × ${formatNumber(toDisplayWeight(first.weight_kg, unit))} ${unit} × ${first.reps || 0}`;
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
  restAction: { minHeight: 44, paddingHorizontal: spacing.sm },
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
    backgroundColor: 'rgba(181, 239, 104, 0.1)',
  },
  targetText: { ...typography.caption, color: colors.onSurface, flex: 1 },
  targetStrong: { color: colors.primary, fontWeight: '700' },
  tableHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4 },
  tableHead: { ...typography.label, color: colors.onSurfaceVariant, textTransform: 'uppercase' },
  timedHeader: { gap: 6, paddingHorizontal: 6 },
  timedHeadTimer: { flex: 1, textAlign: 'center' },
  timedHeadActions: { width: 40, textAlign: 'right' },
  setRow: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    padding: 6,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceLow,
  },
  setRowDone: { backgroundColor: 'rgba(181, 239, 104, 0.1)' },
  setRowWarmup: { opacity: 0.85 },
  setColumn: { width: 30 },
  prevColumn: { flex: 1, minWidth: 36 },
  prevColumnCompact: { flex: 1, minWidth: 24 },
  inputColumn: { width: 64 },
  inputColumnCompact: { width: 54 },
  repsColumn: { width: 52 },
  repsColumnCompact: { width: 44 },
  checkColumn: { width: 92, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4 },
  modeBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.sm,
    marginLeft: spacing.sm,
  },
  modeBadgeText: {
    ...typography.label,
    fontSize: 10,
    textTransform: 'uppercase',
  },
  timedSetRow: {
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceLow,
    padding: 6,
    gap: 6,
  },
  timedTopRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  timedAdjustInput: { flex: 1, minWidth: 0, height: 36 },
  timedActions: { width: 40, alignItems: 'center', justifyContent: 'center' },
  timedOverflowTrigger: { width: 40, height: 40, backgroundColor: 'transparent' },
  timedCheckDone: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  timedTimerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingTop: 6,
    paddingHorizontal: 2,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  timerDisplay: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  timerValue: { ...typography.metricSmall, color: colors.onSurface, fontSize: 17, lineHeight: 22 },
  timerHint: {
    ...typography.label,
    fontSize: 10,
    color: colors.onSurfaceVariant,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  timerDoneText: {
    ...typography.label,
    fontSize: 10,
    color: colors.primary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  timerControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 2,
    flexShrink: 1,
    flexWrap: 'wrap',
  },
  timerButton: { minHeight: 34, paddingHorizontal: spacing.sm, gap: 4 },
  timerButtonText: { ...typography.label, fontSize: 11, lineHeight: 14 },
  setNumber: {
    width: 28,
    height: 28,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceVariant,
  },
  setNumberDone: { backgroundColor: 'rgba(181, 239, 104, 0.18)' },
  setNumberWarmup: { backgroundColor: colors.tertiaryTint },
  setNumberFailure: { backgroundColor: colors.secondaryTint },
  setNumberText: { ...typography.label, color: colors.onSurface },
  setNumberTextDone: { color: colors.primary },
  setNumberTextWarmup: { color: colors.tertiary },
  setNumberTextFailure: { color: colors.secondary },
  previousText: { ...typography.labelSmall, color: colors.outline },
  previousTextTappable: { color: colors.onSurfaceVariant },
  inlinePrTag: {
    ...typography.labelSmall,
    fontSize: 9,
    lineHeight: 12,
    color: colors.onSecondary,
    backgroundColor: colors.secondary,
    alignSelf: 'flex-start',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 3,
    marginTop: 2,
    overflow: 'hidden',
  },
  input: {
    height: 44,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceHigh,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.onSurface,
    textAlign: 'center',
    ...typography.metricSmall,
  },
  inputFocused: {
    borderColor: colors.primary,
    borderWidth: 1.5,
  },
  checkButton: {
    width: 44,
    height: 44,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceHigh,
  },
  checkButtonCompact: { width: 44, height: 44 },
  setOverflowTrigger: { width: 44, height: 44, backgroundColor: 'transparent' },
  checkButtonDone: { backgroundColor: colors.primary },
  emptyCheck: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.surfaceVariant },
  cardActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 2,
  },
  addSetButton: { minHeight: 44, paddingHorizontal: spacing.md },
  persistedText: { ...typography.caption, color: colors.onSurfaceVariant },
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
  searchBox: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceLow,
  },
  searchInput: { ...typography.body, color: colors.onSurface, flex: 1, minHeight: 44 },
  filterScroller: { flexGrow: 0 },
  filterRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  filterPill: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceLow,
  },
  filterPillActive: { backgroundColor: colors.primary },
  filterPillText: { ...typography.label, color: colors.onSurfaceVariant },
  filterPillTextActive: { color: colors.onPrimary },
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
  favoriteButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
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
