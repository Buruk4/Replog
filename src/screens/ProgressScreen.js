import { MaterialIcons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, radius, spacing, typography } from '../constants/theme';
import { addExerciseToActiveWorkout, completeTrainingGoal, createTrainingGoal, getGoalSummary, getProgressSummary } from '../services/workoutService';

const PROGRESS_RANGES = ['1M', '3M', '6M', '1Y', 'ALL'];

export function ProgressScreen({ onStartWorkout }) {
  const [summary, setSummary] = useState(null);
  const [summaryError, setSummaryError] = useState(null);
  const [goals, setGoals] = useState([]);
  const [selectedRange, setSelectedRange] = useState('3M');
  const [viewMode, setViewMode] = useState('overview');
  const [selectedExerciseId, setSelectedExerciseId] = useState(null);
  const [exercisePickerOpen, setExercisePickerOpen] = useState(false);
  const [weeklyGoal, setWeeklyGoal] = useState('4');
  const [goalError, setGoalError] = useState('');
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    let mounted = true;
    setSummary(null);
    setSummaryError(null);
    getProgressSummary(selectedRange, selectedExerciseId)
      .then((nextSummary) => {
        if (mounted) {
          setSummary(nextSummary);
          if (selectedExerciseId === null && nextSummary.exerciseProgress.length) {
            setSelectedExerciseId(nextSummary.exerciseProgress[0].id);
          }
        }
      })
      .catch((error) => mounted && setSummaryError(error));
    return () => {
      mounted = false;
    };
  }, [selectedRange, selectedExerciseId]);

  useEffect(() => {
    let mounted = true;
    getGoalSummary()
      .then((nextGoals) => mounted && setGoals(nextGoals))
      .catch((error) => mounted && setGoalError(error.message));
    return () => {
      mounted = false;
    };
  }, []);

  async function refreshGoals() {
    setGoals(await getGoalSummary());
  }

  async function handleCreateWeeklyGoal() {
    try {
      setGoalError('');
      await createTrainingGoal({
        goalType: 'weekly_workouts',
        targetValue: weeklyGoal,
        notes: 'Weekly workout frequency goal',
      });
      await refreshGoals();
    } catch (error) {
      setGoalError(error.message);
    }
  }

  async function handleCompleteGoal(goal) {
    try {
      await completeTrainingGoal(goal.id);
      await refreshGoals();
    } catch (error) {
      setGoalError(error.message);
    }
  }

  async function handleLogFeaturedExercise() {
    if (!featured) {
      return;
    }

    try {
      setActionError('');
      await addExerciseToActiveWorkout(featured.id);
      onStartWorkout();
    } catch (error) {
      setActionError(error.message);
    }
  }

  const featured = summary?.exerciseProgress?.find((exercise) => exercise.id === selectedExerciseId)
    || summary?.exerciseProgress?.[0]
    || null;
  const maxVolume = useMemo(() => {
    if (!summary?.exerciseProgress?.length) return 1;
    return Math.max(...summary.exerciseProgress.map((row) => Number(row.volume_kg || 0)), 1);
  }, [summary]);
  const chartRows = viewMode === 'overview' ? summary?.recentVolume || [] : summary?.exerciseHistory || [];
  const maxChartValue = Math.max(
    ...chartRows.map((row) => Number(viewMode === 'overview' ? row.volume_kg : row.best_weight_kg) || 0),
    1,
  );

  if (!summary) {
    return (
      <StateCard
        loading={!summaryError}
        title={summaryError ? 'Analytics unavailable' : 'Loading analytics'}
        body={summaryError?.message || 'Reading completed sets from SQLite.'}
      />
    );
  }

  return (
    <View style={styles.stack}>
      <View style={styles.topCluster}>
        <View style={styles.rowBetween}>
          <Text style={styles.heading}>Analytics</Text>
          <Text style={styles.liveBadge}>Live Local</Text>
        </View>
        <View style={styles.segment}>
          <Pressable
            style={[styles.segmentOption, viewMode === 'overview' && styles.segmentActive]}
            onPress={() => setViewMode('overview')}
            accessibilityRole="button"
            accessibilityState={{ selected: viewMode === 'overview' }}
          >
            <Text style={[styles.segmentOptionText, viewMode === 'overview' && styles.segmentActiveText]}>Overview</Text>
          </Pressable>
          <Pressable
            style={[styles.segmentOption, viewMode === 'exercise' && styles.segmentActive]}
            onPress={() => setViewMode('exercise')}
            accessibilityRole="button"
            accessibilityState={{ selected: viewMode === 'exercise' }}
          >
            <MaterialIcons name="query-stats" size={16} color={viewMode === 'exercise' ? colors.primary : colors.onSurfaceVariant} />
            <Text style={[styles.segmentOptionText, viewMode === 'exercise' && styles.segmentActiveText]}>Exercise Deep-Dive</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.heroCard}>
        <View style={styles.rowBetween}>
          <View style={styles.flex}>
            <View style={styles.inline}>
              <Text style={styles.muscleBadge}>{featured?.muscle_group || 'No Data'}</Text>
              <Text style={styles.subtle}>- Top tracked movement</Text>
            </View>
            <Text style={styles.heroTitle}>{featured?.name || 'Finish a Workout'}</Text>
          </View>
          <Pressable
            style={styles.iconButton}
            onPress={() => setExercisePickerOpen(true)}
            disabled={!summary.exerciseProgress.length}
            accessibilityRole="button"
            accessibilityLabel="Choose exercise to analyze"
            accessibilityState={{ disabled: !summary.exerciseProgress.length }}
          >
            <MaterialIcons name="tune" size={20} color={colors.onSurfaceVariant} />
          </Pressable>
        </View>
        <View style={styles.horizonRow}>
          {PROGRESS_RANGES.map((item) => (
            <Pressable
              key={item}
              style={[styles.horizonPill, item === selectedRange && styles.horizonPillActive]}
              onPress={() => {
                setSelectedRange(item);
                setSelectedExerciseId(null);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: item === selectedRange }}
            >
              <Text style={[styles.rangeText, item === selectedRange && styles.rangeTextActive]}>{item}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      {viewMode === 'overview' ? (
        <View style={styles.bentoRow}>
          <MetricCard label="Workouts" value={String(summary.totals.workouts || 0)} trend={selectedRange} />
          <MetricCard label="Completed Sets" value={String(summary.totals.completed_sets || 0)} trend="logged" />
          <MetricCard label="Total Volume" value={`${formatWeight(summary.totals.volume_kg)} kg`} trend="moved" />
        </View>
      ) : (
        <View style={styles.bentoRow}>
          <MetricCard label="Est. 1RM" value={`${estimateOneRepMax(featured)}kg`} trend="+ calc" />
          <MetricCard label="Best Set" value={featured ? `${formatWeight(featured.best_weight_kg)} x ${featured.best_reps}` : '0 x 0'} trend="PR" />
          <MetricCard label="Completed Sets" value={String(featured?.completed_sets || 0)} trend="logged" />
        </View>
      )}

      <View style={styles.chartCard}>
        <View style={styles.rowBetween}>
          <View>
            <Text style={styles.cardTitle}>
              {viewMode === 'overview' ? 'Workout Volume' : `${featured?.name || 'Exercise'} Progression`}
            </Text>
            <Text style={styles.subtle}>
              {viewMode === 'overview' ? 'Total volume per completed workout' : 'Best completed-set weight per workout'}
            </Text>
          </View>
          <Text style={styles.primaryBadge}>{chartRows.length} pts</Text>
        </View>
        {chartRows.length ? (
          <View style={styles.chartArea}>
            {chartRows.map((row) => {
              const value = Number(viewMode === 'overview' ? row.volume_kg : row.best_weight_kg) || 0;
              return (
                <View key={row.workout_id || row.finished_at} style={styles.barWrap}>
                  <Text style={styles.chartValue}>{formatWeight(value)} kg</Text>
                  <View style={[styles.bar, { height: Math.max(12, (value / maxChartValue) * 120) }]} />
                  <Text style={styles.barLabel}>{row.label}</Text>
                </View>
              );
            })}
          </View>
        ) : (
          <Text style={styles.subtle}>
            {viewMode === 'overview'
              ? 'Finish workouts in this date range to build the chart.'
              : 'No completed sets for this exercise in the selected date range.'}
          </Text>
        )}
      </View>

      <View style={styles.guidanceCard}>
        <View style={styles.inlineTop}>
          <View style={styles.verifiedIcon}>
            <MaterialIcons name="verified" size={24} color={colors.onPrimary} />
          </View>
          <View style={styles.flex}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>{featured ? 'Progress Target' : 'No Target Yet'}</Text>
              <Text style={styles.darkBadge}>SQLite</Text>
            </View>
            <Text style={styles.subtle}>
              {featured
                ? `${featured.name} has ${featured.completed_sets} completed sets and ${formatWeight(featured.volume_kg)} kg total volume.`
                : 'Complete sets in an active workout to unlock data-driven target suggestions.'}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.cardTitle}>Training Goals</Text>
          <Text style={styles.subtle}>Optional targets</Text>
        </View>
        <View style={styles.goalCreateRow}>
          <TextInput
            style={styles.goalInput}
            value={weeklyGoal}
            onChangeText={setWeeklyGoal}
            keyboardType="number-pad"
            placeholderTextColor={colors.outline}
          />
          <Pressable style={styles.goalButton} onPress={handleCreateWeeklyGoal}>
            <MaterialIcons name="flag" size={18} color={colors.onPrimary} />
            <Text style={styles.goalButtonText}>Set weekly goal</Text>
          </Pressable>
        </View>
        {goalError ? <Text style={styles.errorText}>{goalError}</Text> : null}
        {!goals.length ? (
          <Text style={styles.subtle}>No goals yet. Goals are local and can be completed manually.</Text>
        ) : (
          goals.map((goal) => (
            <View key={goal.id} style={styles.goalRow}>
              <View style={styles.flex}>
                <Text style={styles.exerciseName}>
                  {goal.goal_type === 'weekly_workouts' ? `${formatWeight(goal.target_value)} workouts / week` : `${goal.exercise_name || 'Exercise'} target`}
                </Text>
                <Text style={styles.subtle}>{goal.status === 'complete' ? 'Completed' : goal.notes || 'Active goal'}</Text>
              </View>
              {goal.status !== 'complete' ? (
                <Pressable style={styles.completeGoalButton} onPress={() => handleCompleteGoal(goal)}>
                  <MaterialIcons name="check" size={18} color={colors.primary} />
                </Pressable>
              ) : null}
            </View>
          ))
        )}
      </View>

      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.cardTitle}>Recent Sessions</Text>
          <Text style={styles.subtle}>{summary.exerciseProgress.length} exercises tracked</Text>
        </View>
        {!summary.exerciseProgress.length ? (
          <StateCard title="No completed sets" body="Progress appears after finished workouts with checked sets." />
        ) : (
          summary.exerciseProgress.map((exercise) => (
            <View key={exercise.id} style={styles.progressRow}>
              <View style={styles.rowBetween}>
                <View style={styles.flex}>
                  <Text style={styles.exerciseName}>{exercise.name}</Text>
                  <Text style={styles.subtle}>{exercise.muscle_group}</Text>
                </View>
                <Text style={styles.bestText}>{formatWeight(exercise.best_weight_kg)} kg</Text>
              </View>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${Math.max(4, (Number(exercise.volume_kg || 0) / maxVolume) * 100)}%` }]} />
              </View>
              <Text style={styles.subtle}>{exercise.completed_sets} sets - {formatWeight(exercise.volume_kg)} kg total volume</Text>
            </View>
          ))
        )}
      </View>

      {actionError ? <Text style={styles.errorText}>{actionError}</Text> : null}
      <Pressable
        style={[styles.logButton, !featured && styles.disabledButton]}
        onPress={handleLogFeaturedExercise}
        disabled={!featured}
        accessibilityRole="button"
      >
        <MaterialIcons name="add-circle" size={22} color={colors.onPrimary} />
        <Text style={styles.logButtonText}>Log Top Exercise in Active Workout</Text>
      </Pressable>

      <Modal
        visible={exercisePickerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setExercisePickerOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setExercisePickerOpen(false)}
            accessibilityRole="button"
            accessibilityLabel="Close exercise selection"
          />
          <View style={styles.exercisePicker}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>Choose an exercise</Text>
              <Pressable
                style={styles.iconButton}
                onPress={() => setExercisePickerOpen(false)}
                accessibilityRole="button"
                accessibilityLabel="Close exercise selection"
              >
                <MaterialIcons name="close" size={20} color={colors.onSurfaceVariant} />
              </Pressable>
            </View>
            <Text style={styles.subtle}>Select a movement to view its progress.</Text>
            <ScrollView style={styles.exerciseChoices} keyboardShouldPersistTaps="handled">
              {summary.exerciseProgress.map((exercise) => (
                <Pressable
                  key={exercise.id}
                  style={styles.exerciseChoice}
                  onPress={() => {
                    setSelectedExerciseId(exercise.id);
                    setViewMode('exercise');
                    setExercisePickerOpen(false);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: exercise.id === selectedExerciseId }}
                >
                  <View style={styles.flex}>
                    <Text style={styles.exerciseName}>{exercise.name}</Text>
                    <Text style={styles.subtle}>{exercise.muscle_group}</Text>
                  </View>
                  {exercise.id === selectedExerciseId ? (
                    <MaterialIcons name="check-circle" size={20} color={colors.primary} />
                  ) : (
                    <MaterialIcons name="chevron-right" size={20} color={colors.onSurfaceVariant} />
                  )}
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function MetricCard({ label, value, trend }) {
  return (
    <View style={styles.metricCard}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.primaryLabel}>{trend}</Text>
    </View>
  );
}

function StateCard({ title, body, loading }) {
  return (
    <View style={styles.stateCard}>
      {loading ? <ActivityIndicator color={colors.primary} /> : <MaterialIcons name="show-chart" size={22} color={colors.primary} />}
      <Text style={styles.cardTitle}>{title}</Text>
      <Text style={styles.subtle}>{body}</Text>
    </View>
  );
}

function estimateOneRepMax(exercise) {
  if (!exercise?.best_weight_kg || !exercise?.best_reps) return '0';
  return formatWeight(Number(exercise.best_weight_kg) * (1 + Number(exercise.best_reps) / 30));
}

function formatWeight(weight) {
  const rounded = Math.round(Number(weight || 0) * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

const styles = StyleSheet.create({
  stack: { gap: spacing.lg },
  topCluster: { gap: spacing.sm },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  inline: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  inlineTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  flex: { flex: 1 },
  heading: { ...typography.headlineLarge, color: colors.onSurface },
  liveBadge: { ...typography.label, color: colors.onSurfaceVariant, paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: 999, backgroundColor: colors.surfaceHigh, textTransform: 'uppercase' },
  segment: { flexDirection: 'row', padding: 4, borderRadius: radius.xl, backgroundColor: colors.surfaceLow },
  segmentOption: { flex: 1, minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, borderRadius: radius.lg, paddingHorizontal: spacing.xs },
  segmentOptionText: { ...typography.label, color: colors.onSurfaceVariant, textAlign: 'center' },
  segmentActive: { backgroundColor: colors.surfaceHighest },
  segmentActiveText: { ...typography.label, color: colors.primary },
  heroCard: { padding: spacing.lg, borderRadius: radius.xl, backgroundColor: colors.surfaceContainer, gap: spacing.md },
  muscleBadge: { ...typography.label, color: colors.primary, paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radius.sm, backgroundColor: 'rgba(158, 233, 57, 0.12)', textTransform: 'uppercase' },
  subtle: { ...typography.caption, color: colors.onSurfaceVariant },
  heroTitle: { ...typography.headline, color: colors.onSurface, marginTop: 4 },
  iconButton: { width: 40, height: 40, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceHigh },
  horizonRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  horizonPill: { minHeight: 32, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surfaceLowest },
  horizonPillActive: { backgroundColor: colors.primary },
  rangeText: { ...typography.label, color: colors.onSurfaceVariant },
  rangeTextActive: { color: colors.onPrimary },
  bentoRow: { flexDirection: 'row', gap: spacing.sm },
  metricCard: { flex: 1, padding: spacing.md, borderRadius: radius.xl, backgroundColor: colors.surfaceContainer },
  metricLabel: { ...typography.label, color: colors.onSurfaceVariant },
  metricValue: { ...typography.metricSmall, color: colors.onSurface, marginTop: spacing.xs },
  primaryLabel: { ...typography.label, color: colors.primary, marginTop: spacing.sm },
  chartCard: { padding: spacing.lg, borderRadius: radius.xl, backgroundColor: colors.surfaceContainer, gap: spacing.md },
  cardTitle: { ...typography.title, color: colors.onSurface },
  primaryBadge: { ...typography.label, color: colors.primary, paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radius.sm, backgroundColor: colors.surfaceHigh },
  chartArea: { minHeight: 150, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: spacing.sm },
  barWrap: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'flex-end', gap: spacing.xs },
  chartValue: { ...typography.label, fontSize: 9, color: colors.onSurfaceVariant },
  bar: { width: '80%', borderRadius: radius.sm, backgroundColor: colors.primary },
  barLabel: { ...typography.label, fontSize: 10, color: colors.onSurfaceVariant },
  guidanceCard: { padding: spacing.lg, borderRadius: radius.xl, backgroundColor: colors.surfaceHigh },
  verifiedIcon: { width: 40, height: 40, borderRadius: radius.xl, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  darkBadge: { ...typography.label, color: colors.primary, paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radius.sm, backgroundColor: colors.surfaceLowest, textTransform: 'uppercase' },
  card: { padding: spacing.md, borderRadius: radius.xl, backgroundColor: colors.surfaceContainer, borderWidth: 1, borderColor: colors.border, gap: spacing.md },
  progressRow: { gap: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border },
  exerciseName: { ...typography.bodyStrong, color: colors.onSurface },
  bestText: { ...typography.metricSmall, color: colors.primary },
  track: { height: 8, borderRadius: radius.sm, backgroundColor: colors.surfaceLow, overflow: 'hidden' },
  fill: { height: 8, borderRadius: radius.sm, backgroundColor: colors.primary },
  logButton: { height: 48, borderRadius: radius.xl, backgroundColor: colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  disabledButton: { opacity: 0.5 },
  logButtonText: { ...typography.title, color: colors.onPrimary },
  goalCreateRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  goalInput: { width: 62, minHeight: 44, borderRadius: radius.lg, backgroundColor: colors.surfaceLow, color: colors.onSurface, textAlign: 'center', ...typography.metricSmall },
  goalButton: { flex: 1, minHeight: 44, borderRadius: radius.lg, backgroundColor: colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
  goalButtonText: { ...typography.label, color: colors.onPrimary },
  goalRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border },
  completeGoalButton: { width: 40, height: 40, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceHigh },
  errorText: { ...typography.caption, color: colors.error },
  stateCard: { alignItems: 'center', gap: spacing.sm, padding: spacing.xl, borderRadius: radius.xl, backgroundColor: colors.surfaceContainer },
  modalOverlay: { flex: 1, justifyContent: 'center', padding: spacing.lg, backgroundColor: 'rgba(0, 0, 0, 0.62)' },
  exercisePicker: { maxHeight: '80%', padding: spacing.lg, borderRadius: radius.xl, backgroundColor: colors.surfaceContainer, gap: spacing.sm },
  exerciseChoices: { flexGrow: 0, marginTop: spacing.sm },
  exerciseChoice: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
});
