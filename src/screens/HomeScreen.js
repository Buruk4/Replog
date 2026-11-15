import { MaterialIcons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../constants/theme';
import { getHomeSummary } from '../services/workoutService';

export function HomeScreen({ onStartWorkout, onOpenHistory }) {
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

  return (
    <View style={styles.stack}>
      <View style={styles.statusRow}>
        <View style={styles.localBadge}>
          <View style={styles.pulseDot} />
          <Text style={styles.localBadgeText}>
            {summaryError ? 'Local data unavailable' : summary ? 'Local SQLite Ready' : 'Loading local data'}
          </Text>
        </View>
      </View>
      {summaryError ? (
        <Text style={styles.errorText}>Could not load workout summary: {summaryError.message}</Text>
      ) : null}

      <View>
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
          <View style={styles.actionGrid}>
            <Pressable style={styles.primaryButton} onPress={onStartWorkout}>
              <MaterialIcons name="play-arrow" size={22} color={colors.onPrimary} />
              <Text style={styles.primaryButtonText}>Resume</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      <Pressable style={styles.startButton} onPress={onStartWorkout}>
        <View style={styles.startIcon}>
          <MaterialIcons name="add" size={18} color={colors.onPrimary} />
        </View>
        <Text style={styles.startButtonText}>Start Blank Workout</Text>
      </Pressable>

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
          {weekly.days.map((item, index) => (
            <View key={`${item.key}-${index}`} style={[styles.dayCell, item.state === 'today' && styles.dayToday]}>
              <Text style={[styles.dayLabel, item.state === 'today' && styles.dayLabelActive]}>{item.label}</Text>
              <View
                style={[
                  styles.dayMark,
                  item.state === 'done' && styles.dayMarkDone,
                  item.state === 'missed' && styles.dayMarkMissed,
                ]}
              >
                <Text style={[styles.dayMarkText, item.state === 'done' && styles.dayMarkTextDone]}>
                  {item.state === 'done' ? 'OK' : item.state === 'today' ? 'TOD' : item.state === 'target' ? 'T' : '-'}
                </Text>
              </View>
            </View>
          ))}
        </View>
      </View>

      {lastSession ? (
        <View style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={styles.inline}>
            <MaterialIcons name="history" size={18} color={colors.onSurfaceVariant} />
            <Text style={styles.kicker}>{lastSession.relativeLabel}</Text>
          </View>
          <Pressable onPress={onOpenHistory} accessibilityRole="button">
            <Text style={styles.linkText}>View Log</Text>
          </Pressable>
        </View>
        <View style={styles.rowBetween}>
          <Text style={styles.cardTitle}>{lastSession.title}</Text>
          <Text style={styles.cardSubtle}>{lastSession.durationLabel}</Text>
        </View>
        <View style={styles.statsGrid}>
          <Metric label="Exercises" value={String(lastSession.exercise_count || 0)} />
          <Metric label="Total Sets" value={String(lastSession.set_count || 0)} />
          <Metric label="Volume" value={`${formatWeight(lastSession.volume_kg)}kg`} />
        </View>
        <View style={styles.prBox}>
          <Text style={styles.prBadge}>LOG</Text>
          <View style={styles.flex}>
            <Text style={styles.bodyStrong}>Saved Workout</Text>
            <Text style={styles.primaryNote}>Completed sets are available for history and progress.</Text>
          </View>
          <Text style={styles.metricLabelMuted}>{formatWeight(lastSession.volume_kg)} kg</Text>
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
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
  },
  localBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: colors.surfaceHigh,
  },
  pulseDot: {
    width: 7,
    height: 7,
    borderRadius: 7,
    backgroundColor: colors.primary,
  },
  localBadgeText: {
    ...typography.label,
    color: colors.onSurfaceVariant,
  },
  kicker: {
    ...typography.label,
    color: colors.onSurfaceVariant,
    textTransform: 'uppercase',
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
    borderColor: colors.border,
    gap: spacing.sm,
  },
  resumeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  activeLabel: {
    ...typography.label,
    color: colors.primary,
    textTransform: 'uppercase',
  },
  elapsed: {
    ...typography.label,
    color: colors.onSurfaceVariant,
    backgroundColor: colors.surfaceContainer,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.md,
  },
  cardTitle: {
    ...typography.headline,
    color: colors.onSurface,
  },
  cardSubtle: {
    ...typography.caption,
    color: colors.onSurfaceVariant,
  },
  actionGrid: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  primaryButton: {
    flex: 1,
    height: 48,
    borderRadius: radius.lg,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: spacing.xs,
  },
  primaryButtonText: {
    ...typography.title,
    color: colors.onPrimary,
  },
  startButton: {
    height: 48,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceHigh,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
  },
  startIcon: {
    width: 24,
    height: 24,
    borderRadius: radius.sm,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  startButtonText: {
    ...typography.title,
    color: colors.onSurface,
  },
  bodyStrong: {
    ...typography.bodyStrong,
    color: colors.onSurface,
  },
  primaryNote: {
    ...typography.label,
    color: colors.primary,
  },
  errorText: { ...typography.caption, color: colors.error },
  flex: {
    flex: 1,
  },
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
    backgroundColor: colors.surfaceBright,
  },
  dayLabel: {
    ...typography.label,
    color: colors.onSurfaceVariant,
  },
  dayLabelActive: {
    color: colors.primary,
  },
  dayMark: {
    width: 28,
    height: 24,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceContainer,
  },
  dayMarkDone: {
    backgroundColor: colors.primary,
  },
  dayMarkMissed: {
    opacity: 0.55,
  },
  dayMarkText: {
    ...typography.label,
    color: colors.outline,
    fontSize: 10,
  },
  dayMarkTextDone: {
    color: colors.onPrimary,
  },
  linkText: {
    ...typography.label,
    color: colors.primary,
  },
  statsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceLow,
  },
  metricLabelMuted: {
    ...typography.label,
    color: colors.outline,
    textTransform: 'uppercase',
  },
  metricValue: {
    ...typography.metric,
    color: colors.onSurface,
  },
  prBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceHigh,
  },
  prBadge: {
    ...typography.label,
    color: colors.onPrimary,
    backgroundColor: colors.primary,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
});
