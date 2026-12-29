import { MaterialIcons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius, spacing, trackingModeStyle, typography } from '../constants/theme';
import { useWeightUnit } from '../context/UnitContext';
import { getWorkoutAnalysis } from '../services/analysisService';
import { formatNumber, formatWeightWithUnit, toDisplayWeight } from '../utils/units';
import { Button } from './Button';
import { AreaChart, LineChart, ScatterChart } from './Charts';

const CURVE_OPTIONS = [
  { key: 'volume', label: 'Volume', color: colors.primary },
  { key: 'reps', label: 'Reps', color: colors.secondary },
  { key: 'time', label: 'Time', color: colors.tertiary },
];

const PR_BADGES = {
  pr: {
    label: 'New PR',
    color: colors.secondary,
    background: 'rgba(255, 185, 95, 0.14)',
  },
  matched: {
    label: 'Matched PR',
    color: colors.primary,
    background: 'rgba(181, 239, 104, 0.12)',
  },
  baseline: {
    label: 'Baseline',
    color: colors.tertiary,
    background: 'rgba(161, 219, 255, 0.12)',
  },
  below: {
    label: 'Below PR',
    color: colors.onSurfaceVariant,
    background: colors.surfaceHigh,
  },
};

export function WorkoutAnalysisModal({ visible, workoutId, onClose }) {
  const { unit } = useWeightUnit();
  const insets = useSafeAreaInsets();
  const [analysis, setAnalysis] = useState(null);
  const [error, setError] = useState(null);
  const [curveMetric, setCurveMetric] = useState('volume');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!visible || !workoutId) {
      return;
    }
    let mounted = true;
    setAnalysis(null);
    setError(null);
    getWorkoutAnalysis(workoutId)
      .then((nextAnalysis) => {
        if (!mounted) {
          return;
        }
        setAnalysis(nextAnalysis);
        const curves = nextAnalysis.sessionCurves || {};
        if (curves.volume?.length) {
          setCurveMetric('volume');
        } else if (curves.reps?.length) {
          setCurveMetric('reps');
        } else if (curves.time?.length) {
          setCurveMetric('time');
        } else {
          setCurveMetric('volume');
        }
      })
      .catch((loadError) => {
        if (mounted) {
          setError(loadError);
        }
      });
    return () => {
      mounted = false;
    };
  }, [reloadKey, visible, workoutId]);

  const activeCurve = CURVE_OPTIONS.find((option) => option.key === curveMetric) || CURVE_OPTIONS[0];
  const curveData = useMemo(
    () =>
      (analysis?.sessionCurves?.[curveMetric] || []).map((point) => ({
        ...point,
        value: curveMetric === 'volume' ? toDisplayWeight(point.value, unit) : point.value,
      })),
    [analysis, curveMetric, unit],
  );

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close workout analysis"
        />
        <View
          style={[
            styles.sheet,
            {
              paddingTop: Math.max(insets.top, 14),
              paddingBottom: Math.max(insets.bottom, 14),
            },
          ]}
        >
          <View style={styles.header}>
            <View style={styles.flex}>
              <Text style={styles.kicker}>WORKOUT ANALYSIS</Text>
              <Text style={styles.title} numberOfLines={1}>
                {analysis?.session?.dateLabel || 'Session breakdown'}
              </Text>
              {analysis?.session ? (
                <Text style={styles.subtle}>
                  {analysis.session.durationLabel} · {analysis.exercises.length}{' '}
                  {analysis.exercises.length === 1 ? 'exercise' : 'exercises'} ·{' '}
                  {analysis.totals.completedSets}/{analysis.totals.totalSets} sets
                </Text>
              ) : null}
            </View>
            <Button
              variant="icon"
              icon="close"
              onPress={onClose}
              accessibilityLabel="Close workout analysis"
              style={styles.closeButton}
            />
          </View>

          {!analysis ? (
            <View style={styles.stateBox}>
              {error ? (
                <>
                  <MaterialIcons name="error-outline" size={24} color={colors.error} />
                  <Text style={styles.cardTitle}>Analysis unavailable</Text>
                  <Text style={styles.subtle}>{error.message}</Text>
                  <Button
                    variant="secondary"
                    title="Try again"
                    icon="refresh"
                    onPress={() => setReloadKey((value) => value + 1)}
                    style={styles.retryButton}
                  />
                </>
              ) : (
                <>
                  <ActivityIndicator color={colors.primary} />
                  <Text style={styles.subtle}>Reading sets and historical bests from SQLite.</Text>
                </>
              )}
            </View>
          ) : (
            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.scrollContent}
              showsVerticalScrollIndicator={false}
            >
              {analysis.session.notes ? (
                <View style={styles.notesBox}>
                  <MaterialIcons name="notes" size={15} color={colors.outline} />
                  <Text style={styles.notesText}>{analysis.session.notes}</Text>
                </View>
              ) : null}

              <View style={styles.metricGrid}>
                <SummaryMetric
                  label="Completed Sets"
                  value={`${analysis.totals.completedSets}/${analysis.totals.totalSets}`}
                  accent={colors.primary}
                />
                {analysis.totals.volumeKg > 0 ? (
                  <SummaryMetric
                    label="Total Volume"
                    value={formatWeightWithUnit(analysis.totals.volumeKg, unit)}
                    accent={colors.primary}
                  />
                ) : null}
                {analysis.totals.totalReps > 0 ? (
                  <SummaryMetric
                    label="Total Reps"
                    value={String(analysis.totals.totalReps)}
                    accent={colors.secondary}
                  />
                ) : null}
                {analysis.totals.timedSeconds > 0 ? (
                  <SummaryMetric
                    label="Timed Work"
                    value={formatDuration(analysis.totals.timedSeconds)}
                    accent={colors.tertiary}
                  />
                ) : null}
                <SummaryMetric
                  label="PR Markers"
                  value={String(analysis.totals.prCount)}
                  accent={colors.secondary}
                />
              </View>

              <View style={styles.card}>
                <View style={styles.rowBetween}>
                  <View style={styles.flex}>
                    <Text style={styles.cardTitle}>Session Curve</Text>
                    <Text style={styles.subtle}>
                      Cumulative work through the workout. Tap a point to inspect that set.
                    </Text>
                  </View>
                  <Text style={styles.countBadge}>{curveData.length} pts</Text>
                </View>
                <View style={styles.segment}>
                  {CURVE_OPTIONS.map((option) => {
                    const active = option.key === curveMetric;
                    return (
                      <Pressable
                        key={option.key}
                        style={[styles.segmentOption, active && styles.segmentOptionActive]}
                        onPress={() => setCurveMetric(option.key)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                      >
                        <View
                          style={[
                            styles.segmentDot,
                            { backgroundColor: active ? option.color : colors.outlineVariant },
                          ]}
                        />
                        <Text
                          style={[
                            styles.segmentText,
                            active && { color: option.color },
                          ]}
                        >
                          {option.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <AreaChart
                  data={curveData}
                  height={196}
                  color={activeCurve.color}
                  formatValue={(value) => formatCurveValue(curveMetric, value, unit)}
                  formatAxis={formatCompact}
                  emptyText={`No completed ${activeCurve.label.toLowerCase()} sets in this workout.`}
                />
              </View>

              <View style={styles.sectionHead}>
                <Text style={styles.sectionTitle}>Exercise Breakdown</Text>
                <Text style={styles.subtle}>
                  {analysis.exercises.length} {analysis.exercises.length === 1 ? 'movement' : 'movements'}
                </Text>
              </View>

              {!analysis.exercises.length ? (
                <View style={styles.stateBox}>
                  <MaterialIcons name="fitness-center" size={22} color={colors.primary} />
                  <Text style={styles.subtle}>This workout has no exercises.</Text>
                </View>
              ) : (
                analysis.exercises.map((exercise) => (
                  <ExerciseAnalysisCard key={exercise.id} exercise={exercise} unit={unit} />
                ))
              )}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
}

function SummaryMetric({ label, value, accent }) {
  return (
    <View style={styles.metricCard}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={[styles.metricValue, { color: accent }]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

function ExerciseAnalysisCard({ exercise, unit = 'kg' }) {
  const mode = exercise.trackingMode || 'weighted';
  const modeInfo = trackingModeStyle[mode] || trackingModeStyle.weighted;
  const badge = exercise.history?.prStatus ? PR_BADGES[exercise.history.prStatus] : null;
  const stats = buildExerciseStats(mode, exercise.stats, unit);
  const historyData = (exercise.history?.points || []).map((point) => ({
    ...point,
    label: point.label,
    title: point.title,
    subtitle: point.subtitle,
    value: mode === 'weighted' ? toDisplayWeight(point.value, unit) : point.value,
    isPr: point.isPr,
    isCurrent: point.isCurrent,
  }));
  const setPoints = (exercise.sets || [])
    .filter((set) => set.completed)
    .map((set) => buildSetPoint(mode, set, exercise.name, unit));
  const comparison = buildComparisonText(mode, exercise.history, unit);

  return (
    <View style={styles.exerciseCard}>
      <View style={styles.exerciseHead}>
        <View style={styles.flex}>
          <Text style={styles.exerciseName}>{exercise.name}</Text>
          <Text style={styles.subtle}>
            {exercise.muscleGroup} · {exercise.completedSets}/{exercise.totalSets} sets completed
          </Text>
        </View>
        <View style={styles.badgeColumn}>
          <View style={[styles.modeBadge, { backgroundColor: modeInfo.background }]}>
            <Text style={[styles.modeBadgeText, { color: modeInfo.color }]}>
              {modeInfo.label}
            </Text>
          </View>
          {badge ? (
            <View style={[styles.prBadge, { backgroundColor: badge.background }]}>
              <MaterialIcons name="military-tech" size={11} color={badge.color} />
              <Text style={[styles.prBadgeText, { color: badge.color }]}>{badge.label}</Text>
            </View>
          ) : null}
        </View>
      </View>

      {exercise.notes ? (
        <View style={styles.exerciseNotes}>
          <MaterialIcons name="notes" size={14} color={colors.outline} />
          <Text style={styles.notesText}>{exercise.notes}</Text>
        </View>
      ) : null}

      <View style={styles.statGrid}>
        {stats.map((stat) => (
          <View key={stat.label} style={styles.statChip}>
            <Text style={styles.statLabel}>{stat.label}</Text>
            <Text style={styles.statValue}>{stat.value}</Text>
          </View>
        ))}
      </View>

      <View style={styles.comparisonBox}>
        <MaterialIcons
          name={
            exercise.history?.prStatus === 'pr'
              ? 'trending-up'
              : exercise.history?.prStatus === 'below'
                ? 'trending-down'
                : 'insights'
          }
          size={16}
          color={badge?.color || colors.onSurfaceVariant}
        />
        <View style={styles.flex}>
          <Text style={styles.comparisonTitle}>{comparison.headline}</Text>
          {comparison.detail ? (
            <Text style={styles.comparisonDetail}>{comparison.detail}</Text>
          ) : null}
        </View>
      </View>

      {historyData.length ? (
        <View style={styles.subChart}>
          <View style={styles.rowBetween}>
            <Text style={styles.subChartTitle}>Historical Trend</Text>
            <Text style={styles.legendText}>
              <Text style={{ color: colors.secondary }}>●</Text> PR ·{' '}
              <Text style={{ color: colors.primary }}>●</Text> This session
            </Text>
          </View>
          <Text style={styles.subtle}>{describeHistoryMetric(mode, unit)}</Text>
          <LineChart
            data={historyData}
            height={174}
            color={colors.primary}
            formatValue={(value) => formatHistoryValue(mode, value, unit)}
            formatAxis={formatCompact}
            emptyText="No completed history for this exercise yet."
          />
        </View>
      ) : null}

      {setPoints.length ? (
        <View style={styles.subChart}>
          <View style={styles.rowBetween}>
            <Text style={styles.subChartTitle}>Set Progression</Text>
            <Text style={styles.legendText}>{setPoints.length} completed</Text>
          </View>
          <Text style={styles.subtle}>{describeScatterMetric(mode, unit)}</Text>
          <ScatterChart
            points={setPoints}
            height={166}
            color={modeInfo.color}
            formatValue={(value) => formatScatterValue(mode, value, unit)}
            formatAxis={formatCompact}
            formatX={(value) => `S${value}`}
            emptyText="No completed sets to plot."
          />
        </View>
      ) : null}

      {exercise.sets.length ? (
        <View style={styles.setList}>
          {exercise.sets.map((set) => (
            <View key={set.id} style={styles.setRow}>
              <View
                style={[
                  styles.setStatusDot,
                  { backgroundColor: set.completed ? modeInfo.color : colors.outlineVariant },
                ]}
              />
              <Text style={styles.setNumber}>Set {set.setNumber}</Text>
              <Text style={styles.setValue} numberOfLines={1}>
                {formatSetSummary(mode, set, unit)}
              </Text>
              <Text
                style={[
                  styles.setStatus,
                  { color: set.completed ? modeInfo.color : colors.muted },
                ]}
              >
                {set.completed ? 'Done' : 'Skipped'}
              </Text>
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.subtle}>No sets logged for this exercise.</Text>
      )}
    </View>
  );
}

function buildExerciseStats(mode, stats = {}, unit = 'kg') {
  if (mode === 'weighted') {
    return [
      { label: 'Volume', value: formatWeightWithUnit(stats.totalVolumeKg, unit) },
      { label: 'Best Weight', value: formatWeightWithUnit(stats.bestWeightKg, unit) },
      { label: 'Best Reps', value: `${Math.round(Number(stats.bestReps || 0))} reps` },
      { label: 'Est. 1RM', value: formatWeightWithUnit(stats.bestE1rm, unit) },
    ];
  }
  if (mode === 'reps') {
    return [
      { label: 'Total Reps', value: String(Math.round(Number(stats.totalReps || 0))) },
      { label: 'Best Set', value: `${Math.round(Number(stats.bestReps || 0))} reps` },
      { label: 'Average', value: `${formatWeight(stats.averageReps)} reps` },
    ];
  }
  return [
    { label: 'Total Time', value: formatDuration(stats.totalDurationSeconds) },
    { label: 'Best Hold', value: formatDuration(stats.bestDurationSeconds) },
    { label: 'Average Hold', value: formatDuration(stats.averageDurationSeconds) },
  ];
}

function buildSetPoint(mode, set, exerciseName, unit = 'kg') {
  if (mode === 'weighted') {
    const estimatedMax = estimateOneRepMax(set.weightKg, set.reps);
    const displayWeight = toDisplayWeight(set.weightKg, unit);
    return {
      x: set.setNumber,
      y: displayWeight,
      value: displayWeight,
      label: `Set ${set.setNumber}`,
      title: `${exerciseName} · Set ${set.setNumber}`,
      subtitle: `${formatWeightWithUnit(set.weightKg, unit)} × ${set.reps} reps · Est. 1RM ${formatWeightWithUnit(estimatedMax, unit)} · Volume ${formatWeightWithUnit(set.weightKg * set.reps, unit)}`,
    };
  }
  if (mode === 'reps') {
    return {
      x: set.setNumber,
      y: set.reps,
      value: set.reps,
      label: `Set ${set.setNumber}`,
      title: `${exerciseName} · Set ${set.setNumber}`,
      subtitle: `${set.reps} reps completed`,
    };
  }
  return {
    x: set.setNumber,
    y: set.durationSeconds,
    value: set.durationSeconds,
    label: `Set ${set.setNumber}`,
    title: `${exerciseName} · Set ${set.setNumber}`,
    subtitle: `${formatDuration(set.durationSeconds)} hold`,
  };
}

function buildComparisonText(mode, history = {}, unit = 'kg') {
  const { currentValue, previousValue, delta, prStatus, points = [] } = history;
  if (currentValue === null || currentValue === undefined || !points.some((point) => point.isCurrent)) {
    return {
      headline: 'No completed sets in this session',
      detail: 'Finish at least one set to compare against previous workouts.',
    };
  }

  const displayCurrent = mode === 'weighted' ? toDisplayWeight(currentValue, unit) : currentValue;
  const displayPrevious = previousValue !== null && previousValue !== undefined && mode === 'weighted'
    ? toDisplayWeight(previousValue, unit)
    : previousValue;
  const currentLabel = formatHistoryValue(mode, displayCurrent, unit);
  if (previousValue === null || previousValue === undefined) {
    return {
      headline: `Baseline session · ${currentLabel}`,
      detail: `${describeHistoryMetricShort(mode)} for this exercise starts here.`,
    };
  }

  const displayDelta = mode === 'weighted' ? toDisplayWeight(delta, unit) : delta;
  const deltaLabel = formatHistoryDelta(mode, displayDelta, unit);
  let headline = `${currentLabel} vs ${formatHistoryValue(mode, displayPrevious, unit)} last time`;
  if (prStatus === 'pr') {
    headline = `New PR · ${currentLabel}`;
  } else if (prStatus === 'matched') {
    headline = `Matched best · ${currentLabel}`;
  } else if (prStatus === 'below') {
    headline = `Below previous best · ${currentLabel}`;
  }
  const previousBest = points
    .filter((point) => !point.isCurrent)
    .reduce((best, point) => Math.max(best, Number(point.value || 0)), 0);
  const displayPrevBest = mode === 'weighted' ? toDisplayWeight(previousBest, unit) : previousBest;
  const detail = [
    `${deltaLabel} vs last session`,
    previousBest > 0 ? `Previous best ${formatHistoryValue(mode, displayPrevBest, unit)}` : null,
    `${points.length} ${points.length === 1 ? 'session' : 'sessions'} tracked`,
  ]
    .filter(Boolean)
    .join(' · ');
  return { headline, detail };
}

function describeHistoryMetric(mode, unit = 'kg') {
  if (mode === 'weighted') {
    return `Estimated 1RM (${unit}) per workout, using the best completed set.`;
  }
  if (mode === 'reps') {
    return 'Best completed set in reps per workout.';
  }
  return 'Longest completed hold per workout.';
}

function describeHistoryMetricShort(mode) {
  if (mode === 'weighted') {
    return 'Estimated 1RM history';
  }
  if (mode === 'reps') {
    return 'Best-set history';
  }
  return 'Longest-hold history';
}

function describeScatterMetric(mode, unit = 'kg') {
  if (mode === 'weighted') {
    return `Weight in ${unit} for each completed set in this workout.`;
  }
  if (mode === 'reps') {
    return 'Reps completed for each set in this workout.';
  }
  return 'Hold duration for each completed set in this workout.';
}

function formatHistoryValue(mode, value, unit = 'kg') {
  if (mode === 'weighted') {
    return `${formatNumber(value)} ${unit}`;
  }
  if (mode === 'reps') {
    return `${Math.round(Number(value || 0))} reps`;
  }
  return formatDuration(value);
}

function formatHistoryDelta(mode, delta, unit = 'kg') {
  const value = Number(delta || 0);
  if (mode === 'weighted') {
    return `${value > 0 ? '+' : value < 0 ? '-' : ''}${formatNumber(Math.abs(value))} ${unit}`;
  }
  if (mode === 'reps') {
    return `${value > 0 ? '+' : value < 0 ? '-' : ''}${Math.round(Math.abs(value))} reps`;
  }
  const rounded = Math.round(Math.abs(value));
  return `${value > 0 ? '+' : value < 0 ? '-' : ''}${rounded}s`;
}

function formatScatterValue(mode, value, unit = 'kg') {
  if (mode === 'weighted') {
    return `${formatNumber(value)} ${unit}`;
  }
  if (mode === 'reps') {
    return `${Math.round(Number(value || 0))} reps`;
  }
  return formatDuration(value);
}

function formatCurveValue(metric, value, unit = 'kg') {
  if (metric === 'volume') {
    return `${formatNumber(value)} ${unit}`;
  }
  if (metric === 'reps') {
    return `${Math.round(Number(value || 0))} reps`;
  }
  return formatDuration(value);
}

function formatSetSummary(mode, set, unit = 'kg') {
  if (mode === 'weighted') {
    return `${formatWeightWithUnit(set.weightKg, unit)} × ${set.reps} reps`;
  }
  if (mode === 'reps') {
    return `${set.reps} reps`;
  }
  return formatDuration(set.durationSeconds);
}

function estimateOneRepMax(weightKg, reps) {
  const weight = Number(weightKg || 0);
  const count = Number(reps || 0);
  if (!Number.isFinite(weight) || !Number.isFinite(count) || weight <= 0 || count <= 0) {
    return 0;
  }
  return weight * (1 + count / 30);
}

function formatWeight(weight) {
  const rounded = Math.round(Number(weight || 0) * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function formatDuration(seconds) {
  const total = Math.max(0, Math.round(Number(seconds || 0)));
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${minutes}:${String(secs).padStart(2, '0')}`;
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
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
  },
  sheet: {
    width: '100%',
    maxHeight: '95%',
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  flex: { flex: 1, minWidth: 0 },
  kicker: {
    ...typography.label,
    fontSize: 10,
    lineHeight: 14,
    letterSpacing: 0.8,
    color: colors.primary,
  },
  title: {
    ...typography.headline,
    fontSize: 20,
    lineHeight: 26,
    color: colors.onSurface,
  },
  subtle: {
    ...typography.caption,
    color: colors.onSurfaceVariant,
  },
  closeButton: {
    width: 40,
    height: 40,
    minHeight: 40,
  },
  scroll: { flexShrink: 1 },
  scrollContent: {
    gap: spacing.lg,
    paddingBottom: spacing.xl,
  },
  stateBox: {
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.xl,
    marginBottom: spacing.xl,
    borderRadius: radius.xl,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.border,
  },
  retryButton: { marginTop: spacing.sm },
  notesBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceLow,
    borderWidth: 1,
    borderColor: colors.border,
  },
  notesText: {
    ...typography.caption,
    flex: 1,
    color: colors.onSurfaceVariant,
    fontStyle: 'italic',
  },
  metricGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  metricCard: {
    flexGrow: 1,
    flexBasis: '30%',
    minWidth: 96,
    padding: spacing.md,
    gap: 4,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.border,
  },
  metricLabel: {
    ...typography.label,
    fontSize: 9,
    lineHeight: 13,
    color: colors.onSurfaceVariant,
    textTransform: 'uppercase',
  },
  metricValue: {
    ...typography.metricSmall,
    fontSize: 15,
    lineHeight: 21,
  },
  card: {
    padding: spacing.lg,
    gap: spacing.md,
    borderRadius: radius.xl,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.border,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  cardTitle: {
    ...typography.title,
    fontSize: 16,
    color: colors.onSurface,
  },
  countBadge: {
    ...typography.label,
    fontSize: 10,
    color: colors.primary,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceHigh,
    overflow: 'hidden',
  },
  segment: {
    flexDirection: 'row',
    padding: 4,
    gap: 4,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceLow,
  },
  segmentOption: {
    flex: 1,
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderRadius: radius.md,
  },
  segmentOptionActive: {
    backgroundColor: colors.surfaceHighest,
  },
  segmentDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  segmentText: {
    ...typography.label,
    fontSize: 11,
    color: colors.onSurfaceVariant,
  },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  sectionTitle: {
    ...typography.title,
    fontSize: 17,
    color: colors.onSurface,
  },
  exerciseCard: {
    padding: spacing.lg,
    gap: spacing.md,
    borderRadius: radius.xl,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.border,
  },
  exerciseHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  exerciseName: {
    ...typography.title,
    fontSize: 16,
    lineHeight: 21,
    color: colors.onSurface,
  },
  badgeColumn: {
    alignItems: 'flex-end',
    gap: 5,
  },
  modeBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  modeBadgeText: {
    ...typography.label,
    fontSize: 9,
    lineHeight: 13,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  prBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  prBadgeText: {
    ...typography.label,
    fontSize: 9,
    lineHeight: 13,
  },
  exerciseNotes: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 7,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceLow,
  },
  statGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  statChip: {
    flexGrow: 1,
    flexBasis: '44%',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: 2,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceLow,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statLabel: {
    ...typography.label,
    fontSize: 9,
    lineHeight: 13,
    color: colors.onSurfaceVariant,
    textTransform: 'uppercase',
  },
  statValue: {
    ...typography.metricSmall,
    fontSize: 14,
    lineHeight: 20,
    color: colors.onSurface,
  },
  comparisonBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceLow,
    borderWidth: 1,
    borderColor: colors.border,
  },
  comparisonTitle: {
    ...typography.bodyStrong,
    fontSize: 13,
    lineHeight: 18,
    color: colors.onSurface,
  },
  comparisonDetail: {
    ...typography.caption,
    fontSize: 11,
    lineHeight: 16,
    color: colors.onSurfaceVariant,
    marginTop: 2,
  },
  subChart: {
    gap: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  subChartTitle: {
    ...typography.label,
    fontSize: 11,
    lineHeight: 16,
    color: colors.onSurface,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  legendText: {
    ...typography.label,
    fontSize: 9,
    lineHeight: 13,
    color: colors.onSurfaceVariant,
  },
  setList: {
    gap: 4,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  setRow: {
    minHeight: 30,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  setStatusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  setNumber: {
    ...typography.label,
    width: 44,
    fontSize: 10,
    color: colors.outline,
  },
  setValue: {
    ...typography.label,
    flex: 1,
    fontSize: 11,
    color: colors.onSurface,
  },
  setStatus: {
    ...typography.label,
    fontSize: 9,
  },
});
