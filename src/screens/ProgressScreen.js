import { MaterialIcons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Button } from '../components/Button';
import { AreaChart, LineChart, ScatterChart, Sparkline } from '../components/Charts';
import { WorkoutAnalysisModal } from '../components/WorkoutAnalysisModal';
import {
  colors,
  radius,
  spacing,
  trackingModeStyle,
  typography,
} from '../constants/theme';
import { getRecentWorkouts } from '../services/analysisService';
import {
  addExerciseToActiveWorkout,
  completeTrainingGoal,
  createTrainingGoal,
  getGoalSummary,
  getProgressSummary,
} from '../services/workoutService';

const PROGRESS_RANGES = ['7D', '30D', '90D'];

export function ProgressScreen({ onStartWorkout }) {
  const [summary, setSummary] = useState(null);
  const [summaryError, setSummaryError] = useState(null);
  const [goals, setGoals] = useState([]);
  const [selectedRange, setSelectedRange] = useState('30D');
  const [viewMode, setViewMode] = useState('overview');
  const [selectedExerciseId, setSelectedExerciseId] = useState(null);
  const [exercisePickerOpen, setExercisePickerOpen] = useState(false);
  const [weeklyGoal, setWeeklyGoal] = useState('4');
  const [goalError, setGoalError] = useState('');
  const [actionError, setActionError] = useState('');
  const [recentWorkouts, setRecentWorkouts] = useState([]);
  const [recentWorkoutsError, setRecentWorkoutsError] = useState('');
  const [analysisWorkoutId, setAnalysisWorkoutId] = useState(null);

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

  useEffect(() => {
    let mounted = true;
    getRecentWorkouts(5)
      .then((rows) => {
        if (mounted) {
          setRecentWorkouts(rows);
          setRecentWorkoutsError('');
        }
      })
      .catch((error) => {
        if (mounted) {
          setRecentWorkoutsError(error.message);
        }
      });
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
  const featuredMode = featured?.tracking_mode || 'weighted';
  const featuredModeInfo = trackingModeStyle[featuredMode] || trackingModeStyle.weighted;

  const overviewChartData = useMemo(
    () =>
      (summary?.recentVolume || []).map((row) => ({
        label: row.label,
        title: row.title || row.label,
        subtitle: `${formatWeight(row.volume_kg)} kg total volume`,
        value: Number(row.volume_kg || 0),
      })),
    [summary],
  );

  const exerciseHistoryData = useMemo(() => {
    let runningBest = null;
    const rows = summary?.exerciseHistory || [];
    return rows.map((row, index) => {
      const value = Number(row.value || 0);
      const isPr = runningBest !== null && value > runningBest;
      if (runningBest === null || value > runningBest) {
        runningBest = value;
      }
      return {
        label: row.label,
        title: row.title || row.label,
        subtitle: formatHistorySubtitle(featuredMode, row),
        value,
        isPr,
        isCurrent: index === rows.length - 1,
        currentTag: 'LATEST',
      };
    });
  }, [featuredMode, summary]);

  const exerciseScatterPoints = useMemo(
    () =>
      (summary?.exerciseSetScatter || []).map((row, index) =>
        buildProgressSetPoint(featuredMode, row, index),
      ),
    [featuredMode, summary],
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
          <Button
            variant="icon"
            icon="tune"
            onPress={() => setExercisePickerOpen(true)}
            disabled={!summary.exerciseProgress.length}
            accessibilityLabel="Choose exercise to analyze"
            iconSize={20}
            style={styles.iconButton}
          />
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
          <MetricCard
            label={featuredPrimaryLabel(featuredMode)}
            value={featured ? formatFeaturedPrimary(featured, featuredMode) : '—'}
            trend="best"
          />
          <MetricCard label="Best Set" value={featured ? formatBestSet(featured) : '—'} trend="top" />
          <MetricCard label="Completed Sets" value={String(featured?.completed_sets || 0)} trend="logged" />
        </View>
      )}

      <View style={styles.chartCard}>
        <View style={styles.rowBetween}>
          <View style={styles.flex}>
            <Text style={styles.cardTitle}>
              {viewMode === 'overview' ? 'Workout Volume Trend' : `${featured?.name || 'Exercise'} History`}
            </Text>
            <Text style={styles.subtle}>
              {viewMode === 'overview'
                ? 'Total volume per completed workout. Tap a point to inspect it.'
                : describeExerciseMetric(featuredMode)}
            </Text>
          </View>
          <Text style={styles.primaryBadge}>
            {(viewMode === 'overview' ? overviewChartData : exerciseHistoryData).length} pts
          </Text>
        </View>
        {viewMode === 'overview' ? (
          <>
            <AreaChart
              data={overviewChartData}
              height={194}
              color={colors.primary}
              formatValue={(value) => `${formatWeight(value)} kg`}
              formatAxis={formatCompact}
              emptyText="Finish workouts in this date range to build the trend."
            />
            {overviewChartData.length ? (
              <Text style={styles.chartHint}>Area line · volume in kilograms across sessions</Text>
            ) : null}
          </>
        ) : (
          <>
            <LineChart
              data={exerciseHistoryData}
              height={194}
              color={featuredModeInfo.color}
              formatValue={(value) => formatHistoryValue(featuredMode, value)}
              formatAxis={formatCompact}
              emptyText="No completed sets for this exercise in the selected date range."
            />
            {exerciseHistoryData.length ? (
              <View style={styles.legendRow}>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: colors.secondary }]} />
                  <Text style={styles.chartHint}>PR marker</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: featuredModeInfo.color }]} />
                  <Text style={styles.chartHint}>Workout point</Text>
                </View>
              </View>
            ) : null}
          </>
        )}
      </View>

      {viewMode === 'exercise' && featured ? (
        <View style={styles.chartCard}>
          <View style={styles.rowBetween}>
            <View style={styles.flex}>
              <Text style={styles.cardTitle}>Set Distribution</Text>
              <Text style={styles.subtle}>{describeSetScatter(featuredMode)}</Text>
            </View>
            <Text style={styles.primaryBadge}>{exerciseScatterPoints.length} sets</Text>
          </View>
          <ScatterChart
            points={exerciseScatterPoints}
            height={186}
            color={featuredModeInfo.color}
            formatValue={(value) => formatScatterValue(featuredMode, value)}
            formatAxis={formatCompact}
            formatX={(value, point) => point.xLabel || `S${value}`}
            emptyText="Complete sets in this exercise to plot set distribution."
          />
          {exerciseScatterPoints.length ? (
            <Text style={styles.chartHint}>Scatter · every completed set in the selected range</Text>
          ) : null}
        </View>
      ) : null}

      <View style={styles.guidanceCard}>
        <View style={styles.inlineTop}>
          <View style={styles.verifiedIcon}>
            <MaterialIcons name="verified" size={24} color={colors.onPrimary} />
          </View>
          <View style={styles.flex}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>{featured ? 'Progress Target' : 'No Target Yet'}</Text>
            </View>
            <Text style={styles.subtle}>
              {featured
                ? formatExerciseSummary(featured)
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
          <View style={styles.goalInputWrap}>
            <TextInput
              style={styles.goalInput}
              value={weeklyGoal}
              onChangeText={setWeeklyGoal}
              keyboardType="number-pad"
              placeholderTextColor={colors.outline}
              accessibilityLabel="Workouts per week"
            />
            <Text style={styles.goalUnit}>/ wk</Text>
          </View>
          <Button
            variant="secondary"
            title="Set weekly goal"
            icon="flag"
            onPress={handleCreateWeeklyGoal}
            style={styles.goalButton}
          />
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
                <Button
                  variant="icon"
                  icon="check"
                  onPress={() => handleCompleteGoal(goal)}
                  accessibilityLabel="Complete training goal"
                  style={styles.completeGoalButton}
                />
              ) : null}
            </View>
          ))
        )}
      </View>

      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={styles.flex}>
            <Text style={styles.cardTitle}>Workout Analysis</Text>
            <Text style={styles.subtle}>Session curves, per-exercise PR comparison and set progression.</Text>
          </View>
          <Text style={styles.primaryBadge}>{recentWorkouts.length}</Text>
        </View>
        {recentWorkoutsError ? <Text style={styles.errorText}>{recentWorkoutsError}</Text> : null}
        {!recentWorkouts.length ? (
          <Text style={styles.subtle}>Finish a workout to unlock per-workout analysis.</Text>
        ) : (
          recentWorkouts.map((workout) => (
            <Pressable
              key={workout.id}
              style={styles.analysisRow}
              onPress={() => setAnalysisWorkoutId(workout.id)}
              accessibilityRole="button"
              accessibilityLabel={`Analyze workout from ${workout.dateLabel}`}
            >
              <View style={styles.flex}>
                <Text style={styles.exerciseName}>{workout.dateLabel}</Text>
                <Text style={styles.subtle} numberOfLines={1}>
                  {workout.durationLabel} · {workout.completedSets}/{workout.totalSets} sets · {formatWeight(workout.volumeKg)} kg
                </Text>
              </View>
              <View style={styles.analysisAction}>
                <MaterialIcons name="insights" size={15} color={colors.secondary} />
                <Text style={styles.analysisActionText}>Analyze</Text>
              </View>
            </Pressable>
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
          summary.exerciseProgress.map((exercise) => {
            const mode = exercise.tracking_mode || 'weighted';
            const modeInfo = trackingModeStyle[mode] || trackingModeStyle.weighted;
            return (
              <Pressable
                key={exercise.id}
                style={({ pressed }) => [styles.progressRow, pressed && styles.progressRowPressed]}
                onPress={() => {
                  setSelectedExerciseId(exercise.id);
                  setViewMode('exercise');
                }}
                accessibilityRole="button"
                accessibilityLabel={`Inspect ${exercise.name} progress`}
              >
                <View style={styles.rowBetween}>
                  <View style={styles.flex}>
                    <Text style={styles.exerciseName}>{exercise.name}</Text>
                    <Text style={styles.subtle}>{exercise.muscle_group}</Text>
                  </View>
                  <Text style={[styles.bestText, { color: modeInfo.color }]}>{formatBestMetric(exercise)}</Text>
                </View>
                <View style={styles.sparkWrap}>
                  <Sparkline
                    data={(exercise.trend || []).map((point) => point.value)}
                    height={38}
                    color={modeInfo.color}
                  />
                </View>
                <Text style={styles.subtle}>{formatVolumeLabel(exercise)}</Text>
              </Pressable>
            );
          })
        )}
      </View>

      {actionError ? <Text style={styles.errorText}>{actionError}</Text> : null}
      <Button
        title="Log top exercise"
        icon="add"
        onPress={handleLogFeaturedExercise}
        disabled={!featured}
        style={styles.logButton}
      />

      <WorkoutAnalysisModal
        visible={Boolean(analysisWorkoutId)}
        workoutId={analysisWorkoutId}
        onClose={() => setAnalysisWorkoutId(null)}
      />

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
              <Button
                variant="icon"
                icon="close"
                onPress={() => setExercisePickerOpen(false)}
                accessibilityLabel="Close exercise selection"
              />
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
      <Text style={styles.metricValue} numberOfLines={1}>{value}</Text>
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

function featuredPrimaryLabel(mode) {
  if (mode === 'reps') {
    return 'Best Reps';
  }
  if (mode === 'timed') {
    return 'Best Hold';
  }
  return 'Est. 1RM';
}

function formatFeaturedPrimary(exercise, mode) {
  if (mode === 'reps') {
    return `${exercise.best_reps || 0} reps`;
  }
  if (mode === 'timed') {
    return formatDuration(exercise.best_duration_seconds);
  }
  const e1rm = Number(exercise.best_e1rm || 0) || estimateOneRepMax(exercise);
  return `${formatWeight(e1rm)} kg`;
}

function estimateOneRepMax(exercise) {
  if (!exercise?.best_weight_kg || !exercise?.best_reps) return 0;
  return Number(exercise.best_weight_kg) * (1 + Number(exercise.best_reps) / 30);
}

function estimateSetOneRepMax(weightKg, reps) {
  const weight = Number(weightKg || 0);
  const count = Number(reps || 0);
  if (!Number.isFinite(weight) || !Number.isFinite(count) || weight <= 0 || count <= 0) {
    return 0;
  }
  return weight * (1 + count / 30);
}

function formatDuration(seconds) {
  const total = Math.max(0, Math.round(Number(seconds || 0)));
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${minutes}:${String(secs).padStart(2, '0')}`;
}

function formatBestSet(exercise) {
  const mode = exercise.tracking_mode || 'weighted';
  if (mode === 'reps') {
    return `${exercise.best_reps || 0} reps`;
  }
  if (mode === 'timed') {
    return formatDuration(exercise.best_duration_seconds);
  }
  return `${formatWeight(exercise.best_weight_kg)}kg × ${exercise.best_reps || 0}`;
}

function formatBestMetric(exercise) {
  const mode = exercise.tracking_mode || 'weighted';
  if (mode === 'reps') {
    return `${exercise.best_reps || 0} reps`;
  }
  if (mode === 'timed') {
    return formatDuration(exercise.best_duration_seconds);
  }
  return `${formatWeight(exercise.best_weight_kg)} kg`;
}

function formatVolumeLabel(exercise) {
  const mode = exercise.tracking_mode || 'weighted';
  if (mode === 'timed') {
    return `${exercise.completed_sets} sets · ${formatDuration(exercise.total_duration_seconds)} total time`;
  }
  if (mode === 'reps') {
    return `${exercise.completed_sets} sets · ${Math.round(Number(exercise.total_reps || 0))} total reps`;
  }
  return `${exercise.completed_sets} sets · ${formatWeight(exercise.volume_kg)} kg total volume`;
}

function formatExerciseSummary(exercise) {
  const mode = exercise.tracking_mode || 'weighted';
  if (mode === 'timed') {
    return `${exercise.name} has ${exercise.completed_sets} completed sets, ${formatDuration(exercise.total_duration_seconds)} total hold time and a best hold of ${formatDuration(exercise.best_duration_seconds)}.`;
  }
  if (mode === 'reps') {
    return `${exercise.name} has ${exercise.completed_sets} completed sets, ${Math.round(Number(exercise.total_reps || 0))} total reps and a best set of ${exercise.best_reps || 0} reps.`;
  }
  return `${exercise.name} has ${exercise.completed_sets} completed sets, ${formatWeight(exercise.volume_kg)} kg total volume and a best set of ${formatWeight(exercise.best_weight_kg)} kg × ${exercise.best_reps || 0}.`;
}

function describeExerciseMetric(mode) {
  if (mode === 'weighted') {
    return 'Estimated 1RM per workout from the best completed set. Amber dots mark new PRs.';
  }
  if (mode === 'reps') {
    return 'Best completed set in reps per workout. Amber dots mark new PRs.';
  }
  return 'Longest completed hold per workout. Amber dots mark new PRs.';
}

function describeSetScatter(mode) {
  if (mode === 'weighted') {
    return 'Weight in kilograms for every completed set across the range.';
  }
  if (mode === 'reps') {
    return 'Reps for every completed set across the range.';
  }
  return 'Hold duration for every completed set across the range.';
}

function formatHistoryValue(mode, value) {
  if (mode === 'weighted') {
    return `${formatWeight(value)} kg`;
  }
  if (mode === 'reps') {
    return `${Math.round(Number(value || 0))} reps`;
  }
  return formatDuration(value);
}

function formatHistorySubtitle(mode, row) {
  if (mode === 'weighted') {
    return `${formatWeight(row.bestWeightKg)} kg × ${row.bestReps || 0} reps · Est. 1RM ${formatWeight(row.value)} kg`;
  }
  if (mode === 'reps') {
    return `Best set ${row.bestReps || 0} reps`;
  }
  return `Best hold ${formatDuration(row.bestDurationSeconds)}`;
}

function formatScatterValue(mode, value) {
  if (mode === 'weighted') {
    return `${formatWeight(value)} kg`;
  }
  if (mode === 'reps') {
    return `${Math.round(Number(value || 0))} reps`;
  }
  return formatDuration(value);
}

function buildProgressSetPoint(mode, row, index) {
  const date = new Date(row.finishedAt);
  const dateLabel = date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
  const setNumber = row.setNumber || index + 1;
  const title = `${dateLabel} · Set ${setNumber}`;
  const xLabel = `S${setNumber}`;
  if (mode === 'weighted') {
    const e1rm = estimateSetOneRepMax(row.weightKg, row.reps);
    return {
      x: index + 1,
      y: row.weightKg,
      value: row.weightKg,
      label: xLabel,
      xLabel,
      title,
      subtitle: `${formatWeight(row.weightKg)} kg × ${row.reps} reps · Est. 1RM ${formatWeight(e1rm)} kg`,
    };
  }
  if (mode === 'reps') {
    return {
      x: index + 1,
      y: row.reps,
      value: row.reps,
      label: xLabel,
      xLabel,
      title,
      subtitle: `${row.reps} reps completed`,
    };
  }
  return {
    x: index + 1,
    y: row.durationSeconds,
    value: row.durationSeconds,
    label: xLabel,
    xLabel,
    title,
    subtitle: `${formatDuration(row.durationSeconds)} hold`,
  };
}

function formatWeight(weight) {
  const rounded = Math.round(Number(weight || 0) * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function formatCompact(value) {
  const number = Number(value || 0);
  if (Math.abs(number) >= 1000000) {
    return `${(number / 1000000).toFixed(1)}M`;
  }
  if (Math.abs(number) >= 10000) {
    return `${Math.round(number / 1000)}k`;
  }
  if (Math.abs(number) >= 1000) {
    return `${(number / 1000).toFixed(1)}k`;
  }
  if (Number.isInteger(number)) {
    return String(number);
  }
  return String(Math.round(number * 10) / 10);
}

const styles = StyleSheet.create({
  stack: { gap: spacing.lg },
  topCluster: { gap: spacing.sm },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  inline: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  inlineTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  flex: { flex: 1, minWidth: 0 },
  heading: { ...typography.headlineLarge, color: colors.onSurface },
  liveBadge: { ...typography.label, color: colors.onSurfaceVariant, paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: 999, backgroundColor: colors.surfaceHigh, textTransform: 'uppercase', overflow: 'hidden' },
  segment: { flexDirection: 'row', padding: 4, borderRadius: radius.xl, backgroundColor: colors.surfaceLow },
  segmentOption: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, borderRadius: radius.lg, paddingHorizontal: spacing.xs },
  segmentOptionText: { ...typography.label, color: colors.onSurfaceVariant, textAlign: 'center' },
  segmentActive: { backgroundColor: colors.surfaceHighest },
  segmentActiveText: { ...typography.label, color: colors.primary },
  heroCard: { padding: spacing.lg, borderRadius: radius.xl, backgroundColor: colors.surfaceContainer, borderWidth: 1, borderColor: colors.border, gap: spacing.md },
  muscleBadge: { ...typography.label, color: colors.primary, paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radius.sm, backgroundColor: 'rgba(181, 239, 104, 0.12)', textTransform: 'uppercase', overflow: 'hidden' },
  subtle: { ...typography.caption, color: colors.onSurfaceVariant },
  heroTitle: { ...typography.headline, color: colors.onSurface, marginTop: 4 },
  iconButton: { width: 44, height: 44 },
  horizonRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  horizonPill: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surfaceLowest },
  horizonPillActive: { backgroundColor: colors.primary },
  rangeText: { ...typography.label, color: colors.onSurfaceVariant },
  rangeTextActive: { color: colors.onPrimary },
  bentoRow: { flexDirection: 'row', gap: spacing.sm },
  metricCard: { flex: 1, minWidth: 0, padding: spacing.md, borderRadius: radius.xl, backgroundColor: colors.surfaceContainer, borderWidth: 1, borderColor: colors.border },
  metricLabel: { ...typography.label, fontSize: 10, color: colors.onSurfaceVariant },
  metricValue: { ...typography.metricSmall, fontSize: 16, lineHeight: 23, color: colors.onSurface, marginTop: spacing.xs },
  primaryLabel: { ...typography.label, fontSize: 10, color: colors.primary, marginTop: spacing.sm },
  chartCard: { padding: spacing.lg, borderRadius: radius.xl, backgroundColor: colors.surfaceContainer, borderWidth: 1, borderColor: colors.border, gap: spacing.md },
  cardTitle: { ...typography.title, fontSize: 16, color: colors.onSurface },
  primaryBadge: { ...typography.label, fontSize: 10, color: colors.primary, paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radius.sm, backgroundColor: colors.surfaceHigh, overflow: 'hidden' },
  chartHint: { ...typography.label, fontSize: 9, lineHeight: 13, color: colors.muted },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 7, height: 7, borderRadius: 4 },
  guidanceCard: { padding: spacing.lg, borderRadius: radius.xl, backgroundColor: colors.surfaceHigh, borderWidth: 1, borderColor: colors.border },
  verifiedIcon: { width: 40, height: 40, borderRadius: radius.xl, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  darkBadge: { ...typography.label, fontSize: 10, color: colors.primary, paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radius.sm, backgroundColor: colors.surfaceLowest, textTransform: 'uppercase', overflow: 'hidden' },
  card: { padding: spacing.md, borderRadius: radius.xl, backgroundColor: colors.surfaceContainer, borderWidth: 1, borderColor: colors.border, gap: spacing.md },
  progressRow: { gap: spacing.xs, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border },
  progressRowPressed: { opacity: 0.78 },
  exerciseName: { ...typography.bodyStrong, color: colors.onSurface },
  bestText: { ...typography.metricSmall, fontSize: 14 },
  sparkWrap: { marginVertical: 2 },
  analysisRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border },
  analysisAction: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 6, borderRadius: radius.md, backgroundColor: 'rgba(255, 185, 95, 0.1)', borderWidth: 1, borderColor: 'rgba(255, 185, 95, 0.2)' },
  analysisActionText: { ...typography.label, fontSize: 10, color: colors.secondary },
  logButton: { width: '100%' },
  goalCreateRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  goalInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    minHeight: 44,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceLow,
    borderWidth: 1,
    borderColor: colors.border,
  },
  goalInput: { width: 38, minHeight: 42, color: colors.onSurface, textAlign: 'center', ...typography.metricSmall },
  goalUnit: { ...typography.labelSmall, color: colors.onSurfaceVariant },
  goalButton: { flex: 1, minHeight: 44, paddingHorizontal: spacing.sm },
  goalRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border },
  completeGoalButton: { width: 44, height: 44, minHeight: 44 },
  errorText: { ...typography.caption, color: colors.error },
  stateCard: { alignItems: 'center', gap: spacing.sm, padding: spacing.xl, borderRadius: radius.xl, backgroundColor: colors.surfaceContainer, borderWidth: 1, borderColor: colors.border },
  modalOverlay: { flex: 1, justifyContent: 'center', padding: spacing.lg, backgroundColor: 'rgba(0, 0, 0, 0.62)' },
  exercisePicker: { maxHeight: '80%', padding: spacing.lg, borderRadius: radius.xl, backgroundColor: colors.surfaceContainer, gap: spacing.sm },
  exerciseChoices: { flexGrow: 0, marginTop: spacing.sm },
  exerciseChoice: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
});
