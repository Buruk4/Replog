import { MaterialIcons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { Button } from '../components/Button';
import { colors, radius, spacing, typography } from '../constants/theme';
import { useWeightUnit } from '../context/UnitContext';
import { discardActiveWorkout, getHomeSummary } from '../services/workoutService';
import { formatWeightWithUnit } from '../utils/units';

export function HomeScreen({ onStartWorkout, onOpenHistory }) {
  const { unit } = useWeightUnit();
  const [summary, setSummary] = useState(null);
  const [summaryError, setSummaryError] = useState(null);

  useEffect(() => {
    let mounted = true;

    getHomeSummary()
      .then((nextSummary) => {
        if (mounted) {
          setSummary(nextSummary);
        }
      })
      .catch((error) => {
        if (mounted) {
          setSummaryError(error);
        }
      });

    return () => {
      mounted = false;
    };
  }, []);

  const activeSession = summary?.activeSession;
  const weekly = summary?.weekly || createFallbackSummary().weekly;
  const lastSession = summary?.lastSession;
  const todayLabel = summary?.todayLabel || new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });

  function handleStartBlank() {
    if (!activeSession) {
      onStartWorkout();
      return;
    }

    Alert.alert(
      'Start blank workout?',
      'An open workout is in progress. Starting blank will discard that session and its sets.',
      [
        { text: 'Keep active workout', style: 'cancel' },
        {
          text: 'Discard & start blank',
          style: 'destructive',
          onPress: async () => {
            try {
              await discardActiveWorkout(activeSession.id);
              onStartWorkout();
            } catch (error) {
              setSummaryError(error);
            }
          },
        },
      ],
    );
  }

  return (
    <View style={styles.stack}>
      {summaryError ? (
        <View style={styles.errorBanner}>
          <MaterialIcons name="error-outline" size={16} color={colors.error} />
          <Text style={styles.errorText}>Could not load workout summary: {summaryError.message}</Text>
        </View>
      ) : null}

      <View style={styles.heroHeader}>
        <Text style={styles.kicker}>{todayLabel}</Text>
        <Text style={styles.heading}>Ready to train?</Text>
      </View>

      {activeSession ? (
        <View style={styles.resumeCard}>
          <View style={styles.resumeHeader}>
            <Text style={styles.activeLabel}>Active Session Paused</Text>
            <Text style={styles.elapsed}>{activeSession.elapsedLabel}</Text>
          </View>
          <Text style={styles.cardTitle}>Strength Session</Text>
          <Text style={styles.cardSubtle}>Unfinished workout saved locally</Text>
          <Button
            title="Resume workout"
            icon="play-arrow"
            onPress={onStartWorkout}
            style={styles.fullButton}
          />
        </View>
      ) : null}

      <Button
        variant={activeSession ? 'secondary' : 'primary'}
        title="Start blank workout"
        icon="add"
        onPress={handleStartBlank}
        style={styles.fullButton}
      />

      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <View>
            <Text style={styles.cardTitle}>Weekly Discipline</Text>
            <Text style={styles.cardSubtle}>
              {weekly.completed} of {weekly.planned} planned sessions finished
            </Text>
          </View>
          <View style={styles.streakBadge}>
            <MaterialIcons name="local-fire-department" size={16} color={colors.primary} />
            <Text style={styles.metricLabel}>{weekly.streak} wk</Text>
          </View>
        </View>
        <View style={styles.weekGrid}>
          {weekly.days.map((item, index) => {
            const isDone = item.state === 'done';
            const isToday = item.state === 'today';
            const isMissed = item.state === 'missed';

            return (
              <View key={`${item.key}-${index}`} style={[styles.dayCell, isToday && styles.dayToday]}>
                <Text style={[styles.dayLabel, isToday && styles.dayLabelActive]}>{item.label}</Text>
                <View
                  style={[
                    styles.dayMark,
                    isDone && styles.dayMarkDone,
                    isToday && !isDone && styles.dayMarkToday,
                    isMissed && styles.dayMarkMissed,
                  ]}
                >
                  {isDone ? (
                    <MaterialIcons name="check" size={15} color={colors.onPrimary} />
                  ) : isToday ? (
                    <View style={styles.todayDot} />
                  ) : (
                    <View style={styles.idleDot} />
                  )}
                </View>
              </View>
            );
          })}
        </View>
      </View>

      {lastSession ? (
        <View style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={styles.inline}>
            <MaterialIcons name="history" size={18} color={colors.onSurfaceVariant} />
            <Text style={styles.kicker}>{lastSession.relativeLabel}</Text>
          </View>
          <Button
            variant="ghost"
            title="View log"
            onPress={onOpenHistory}
            style={styles.historyButton}
            textStyle={styles.linkText}
          />
        </View>
        <View style={styles.rowBetween}>
          <Text style={styles.cardTitle}>{lastSession.title}</Text>
          <Text style={styles.cardSubtle}>{lastSession.durationLabel}</Text>
        </View>
        <View style={styles.statsGrid}>
          <Metric label="Exercises" value={String(lastSession.exercise_count || 0)} />
          <Metric label="Total Sets" value={String(lastSession.set_count || 0)} />
          <Metric label="Volume" value={formatWeightWithUnit(lastSession.volume_kg, unit)} />
        </View>
      </View>
      ) : null}
    </View>
  );
}

function Metric({ label, value }) {
  return (
    <View>
      <Text style={styles.metricLabelMuted}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
    </View>
  );
}

function createFallbackSummary() {
  const now = new Date();
  const start = startOfWeek(now);
  return {
    weekly: {
      completed: 0,
      planned: 4,
      streak: 0,
      days: Array.from({ length: 7 }, (_, index) => {
        const date = addDays(start, index);
        return {
          key: date.toISOString(),
          label: date.toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 1),
          state: isSameLocalDay(date, now) ? 'today' : date < startOfDay(now) ? 'missed' : 'target',
        };
      }),
    },
  };
}

function startOfWeek(date) {
  const next = startOfDay(date);
  const day = next.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  next.setDate(next.getDate() + diff);
  return next;
}

function startOfDay(date) {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function isSameLocalDay(left, right) {
  return (
    left.getFullYear() === right.getFullYear()
    && left.getMonth() === right.getMonth()
    && left.getDate() === right.getDate()
  );
}

function formatWeight(weight) {
  const rounded = Math.round(Number(weight || 0) * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

const styles = StyleSheet.create({
  stack: {
    gap: spacing.lg,
  },
  heroHeader: {
    paddingTop: spacing.xs,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.errorTint,
  },
  kicker: {
    ...typography.kicker,
    color: colors.onSurfaceVariant,
  },
  heading: {
    ...typography.headlineLarge,
    color: colors.onSurface,
    marginTop: 4,
  },
  resumeCard: {
    padding: spacing.md,
    borderRadius: radius.xl,
    backgroundColor: colors.surfaceHigh,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    gap: spacing.sm,
  },
  resumeHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  activeLabel: {
    ...typography.kicker,
    color: colors.primary,
  },
  elapsed: {
    ...typography.label,
    color: colors.onSurfaceVariant,
    backgroundColor: colors.surfaceContainer,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  cardTitle: {
    ...typography.headline,
    color: colors.onSurface,
  },
  cardSubtle: {
    ...typography.caption,
    color: colors.onSurfaceVariant,
  },
  fullButton: { width: '100%' },
  errorText: { ...typography.caption, color: colors.error, flex: 1 },
  card: {
    padding: spacing.md,
    borderRadius: radius.xl,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.md,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  inline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  streakBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: colors.surfaceHighest,
  },
  metricLabel: {
    ...typography.label,
    color: colors.onSurface,
  },
  weekGrid: {
    flexDirection: 'row',
    gap: 6,
  },
  dayCell: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceLow,
  },
  dayToday: {
    backgroundColor: colors.surfaceHigh,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  dayLabel: {
    ...typography.labelSmall,
    color: colors.onSurfaceVariant,
  },
  dayLabelActive: {
    color: colors.primary,
  },
  dayMark: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceContainer,
  },
  dayMarkDone: {
    backgroundColor: colors.primary,
  },
  dayMarkToday: {
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: colors.primaryTint,
  },
  dayMarkMissed: {
    opacity: 0.45,
  },
  todayDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.primary,
  },
  idleDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: colors.outlineVariant,
  },
  linkText: {
    ...typography.label,
    color: colors.primary,
  },
  historyButton: { minHeight: 40, paddingHorizontal: spacing.xs },
  statsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceLow,
  },
  metricLabelMuted: {
    ...typography.labelSmall,
    color: colors.outline,
    textTransform: 'uppercase',
  },
  metricValue: {
    ...typography.metric,
    fontSize: 22,
    lineHeight: 28,
    color: colors.onSurface,
    marginTop: 2,
  },
});
