import { MaterialIcons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { colors, radius, spacing, typography } from '../constants/theme';
import { OverflowMenu } from '../components/OverflowMenu';
import { createTemplateFromWorkout, deleteCompletedWorkout, getHistorySummary, repeatWorkoutFromSession } from '../services/workoutService';

export function HistoryScreen() {
  const { width } = useWindowDimensions();
  const compact = width < 380;
  const [sessions, setSessions] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [query, setQuery] = useState('');
  const [monthOffset, setMonthOffset] = useState(0);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [expandedId, setExpandedId] = useState(null);
  const [toast, setToast] = useState('');

  useEffect(() => {
    let mounted = true;
    getHistorySummary()
      .then((rows) => mounted && setSessions(rows))
      .catch((error) => mounted && setLoadError(error));
    return () => {
      mounted = false;
    };
  }, []);

  const model = useMemo(() => buildHistoryModel(sessions || [], query, monthOffset), [sessions, query, monthOffset]);

  async function refreshHistory() {
    setSessions(await getHistorySummary());
  }

  function handleDeleteSession(session) {
    Alert.alert(
      'Delete completed workout?',
      'This removes the completed workout, its exercise rows, and its sets from history and progress. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteCompletedWorkout(session.id);
              await refreshHistory();
              setToast('Workout deleted');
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

  async function handleSaveTemplate(session) {
    try {
      await createTemplateFromWorkout(session.id, `${session.dateLabel} Template`);
      setToast('Template saved');
      setTimeout(() => setToast(''), 2000);
    } catch (error) {
      setToast(error.message);
      setTimeout(() => setToast(''), 2400);
    }
  }

  if (!sessions) {
    return (
      <StateCard
        loading={!loadError}
        icon="history"
        title={loadError ? 'History unavailable' : 'Loading history'}
        body={loadError?.message || 'Reading local workout sessions.'}
      />
    );
  }

  return (
    <View style={styles.stack}>
      <View style={styles.monthBlock}>
        <View style={styles.rowBetween}>
          <Pressable style={styles.inline} onPress={() => setCalendarOpen(true)}>
            <MaterialIcons name="calendar-month" size={20} color={colors.primary} />
            <Text style={styles.monthTitle}>{model.monthLabel}</Text>
            <MaterialIcons name="expand-more" size={18} color={colors.outline} />
          </Pressable>
          <Text style={styles.sessionBadge}>{model.monthSessions} sessions</Text>
        </View>
        <Text style={styles.subtle}>
          {model.monthSessions} sessions completed this month - {formatWeight(model.monthVolume)} kg moved
        </Text>
      </View>

      <View style={styles.densityCard}>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionLabel}>Weekly Density</Text>
          <Text style={styles.primaryLabel}>{model.weeklyAverage} avg / wk</Text>
        </View>
        <View style={styles.densityBars}>
          {model.density.map((height, index) => (
            <View
              key={`${index}-${height}`}
              style={[
                styles.densityBar,
                height > 0 && styles.densityBarActive,
                { height: `${Math.max(18, height * 100)}%` },
              ]}
            />
          ))}
        </View>
      </View>

      <View style={styles.searchBox}>
        <MaterialIcons name="search" size={20} color={colors.outline} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          style={styles.searchInput}
          placeholder="Search workouts, exercises..."
          placeholderTextColor={colors.outline}
        />
        <Pressable onPress={() => setQuery('')}>
          <MaterialIcons name={query ? 'close' : 'tune'} size={18} color={colors.onSurfaceVariant} />
        </Pressable>
      </View>

      <View style={styles.rowBetween}>
        <Text style={styles.sectionLabel}>Logged Workouts</Text>
        <Text style={styles.subtle}>Reverse Chronological</Text>
      </View>

      {!model.filtered.length ? (
        <StateCard icon="history" title="No logged workouts" body="Finish a workout and it will appear here." />
      ) : (
        model.filtered.map((session) => (
          <SessionCard
            key={session.id}
            session={session}
            compact={compact}
            expanded={expandedId === session.id}
            onToggleExpanded={() => setExpandedId(expandedId === session.id ? null : session.id)}
            onRepeat={async () => {
              try {
                await repeatWorkoutFromSession(session.id);
                setToast('Workout repeated into active session');
                setTimeout(() => setToast(''), 2000);
              } catch (error) {
                setToast(error.message);
                setTimeout(() => setToast(''), 2400);
              }
            }}
            onDelete={() => handleDeleteSession(session)}
            onSaveTemplate={() => handleSaveTemplate(session)}
          />
        ))
      )}

      <View style={styles.offlineStamp}>
        <MaterialIcons name="cloud-done" size={16} color={colors.primary} />
        <Text style={styles.subtle}>Synced locally on this device - Offline first SQLite storage</Text>
      </View>

      {toast ? (
        <View style={styles.toast}>
          <MaterialIcons name="check-circle" size={18} color={colors.primary} />
          <Text style={styles.toastText}>{toast}</Text>
        </View>
      ) : null}

      <Modal visible={calendarOpen} transparent animationType="fade" onRequestClose={() => setCalendarOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <Text style={styles.cardTitle}>Choose Month</Text>
            <View style={styles.calendarControls}>
              <Pressable style={styles.monthButton} onPress={() => setMonthOffset(monthOffset - 1)}>
                <MaterialIcons name="chevron-left" size={24} color={colors.primary} />
                <Text style={styles.repeatText}>Previous</Text>
              </Pressable>
              <Text style={styles.monthTitle}>{model.monthLabel}</Text>
              <Pressable style={styles.monthButton} onPress={() => setMonthOffset(Math.min(0, monthOffset + 1))}>
                <Text style={styles.repeatText}>Next</Text>
                <MaterialIcons name="chevron-right" size={24} color={colors.primary} />
              </Pressable>
            </View>
            <Pressable style={styles.doneButton} onPress={() => setCalendarOpen(false)}>
              <Text style={styles.doneText}>Done</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function SessionCard({ session, expanded, onToggleExpanded, onRepeat, onDelete, onSaveTemplate, compact }) {
  return (
    <View style={styles.sessionCard}>
      <View style={styles.rowBetween}>
        <View style={styles.flex}>
          <View style={styles.inline}>
            <MaterialIcons name="timer" size={15} color={colors.primary} />
            <Text style={styles.subtle}>{session.dateLabel}</Text>
            <Text style={styles.subtle}>-</Text>
            <Text style={styles.metricSmall}>{session.durationLabel}</Text>
          </View>
          <Text style={styles.cardTitle}>Logged Workout</Text>
        </View>
        <View style={styles.cardHeaderActions}>
          <Text style={styles.localBadge}>LOCAL</Text>
          <OverflowMenu
            accessibilityLabel={`Workout from ${session.dateLabel} options`}
            options={[
              { label: 'Save as template', icon: 'assignment', onPress: onSaveTemplate },
              { label: 'Delete completed workout', icon: 'delete-outline', destructive: true, onPress: onDelete },
            ]}
          />
        </View>
      </View>

      <View style={[styles.metricGrid, compact && styles.metricGridCompact]}>
        <Metric label="Exercises" value={String(session.exercise_count || 0)} compact={compact} />
        <Metric label="Total Sets" value={String(session.set_count || 0)} compact={compact} />
        <Metric label="Volume" value={`${formatWeight(session.volume_kg)}kg`} accent compact={compact} />
      </View>

      <View style={styles.exerciseList}>
        {session.exercises.slice(0, 4).map((exercise, index) => (
          <View key={exercise.id ?? `${session.id}-${exercise.name}-${index}`} style={styles.exerciseLine}>
            <View style={styles.inlineShrink}>
              <View style={[styles.dot, index === 0 && styles.dotActive]} />
              <Text style={[styles.exerciseName, index > 0 && styles.exerciseNameMuted]} numberOfLines={1}>
                {exercise.name}
              </Text>
            </View>
            <Text style={styles.subtle}>{exercise.set_count} sets</Text>
          </View>
        ))}
      </View>

      <View style={[styles.rowBetween, styles.sessionActions]}>
        <Pressable style={styles.inline} onPress={onToggleExpanded}>
          <Text style={styles.subtle}>View {session.set_count || 0} Sets</Text>
          <MaterialIcons name={expanded ? 'expand-less' : 'chevron-right'} size={16} color={colors.onSurfaceVariant} />
        </Pressable>
        <Pressable style={styles.repeatButton} onPress={onRepeat}>
          <MaterialIcons name="replay" size={16} color={colors.primary} />
          <Text style={styles.repeatText} numberOfLines={1}>Repeat Workout</Text>
        </Pressable>
      </View>
      {expanded ? (
        <View style={styles.detailBox}>
          {session.notes ? (
            <Text style={styles.noteText}>{session.notes}</Text>
          ) : null}
          {session.exercises.map((exercise, index) => (
            <View key={exercise.id ?? `${session.id}-${exercise.name}-${index}-detail`} style={styles.detailExercise}>
              <View style={styles.exerciseLine}>
                <Text style={styles.exerciseName}>{exercise.name}</Text>
                <Text style={styles.subtle}>{exercise.set_count} logged sets</Text>
              </View>
              {exercise.sets.length ? (
                <View style={styles.setList}>
                  {exercise.sets.map((set) => (
                    <View key={set.id} style={styles.setDetail}>
                      <Text style={styles.setDetailText}>
                        Set {set.set_number}: {formatWeight(set.weight_kg)} kg x {set.reps} reps
                      </Text>
                      <Text style={[styles.setStatus, set.completed ? styles.setStatusDone : styles.setStatusIncomplete]}>
                        {set.completed ? 'Completed' : 'Not completed'}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : (
                <Text style={styles.subtle}>No sets logged</Text>
              )}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function Metric({ label, value, accent, compact }) {
  return (
    <View style={[styles.metricCell, compact && styles.metricCellCompact]}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={[styles.metricValue, accent && styles.metricValueAccent]}>{value}</Text>
    </View>
  );
}

function StateCard({ icon, title, body, loading }) {
  return (
    <View style={styles.stateCard}>
      {loading ? <ActivityIndicator color={colors.primary} /> : <MaterialIcons name={icon} size={24} color={colors.primary} />}
      <Text style={styles.cardTitle}>{title}</Text>
      <Text style={styles.subtle}>{body}</Text>
    </View>
  );
}

function buildHistoryModel(sessions, query, monthOffset) {
  const now = new Date();
  const selected = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
  const monthSessions = sessions.filter((session) => {
    const date = new Date(session.finished_at);
    return date.getMonth() === selected.getMonth() && date.getFullYear() === selected.getFullYear();
  });
  const monthVolume = monthSessions.reduce((sum, session) => sum + Number(session.volume_kg || 0), 0);
  const densityCounts = Array(8).fill(0);
  monthSessions.forEach((session) => {
    const bucket = Math.min(7, Math.floor((new Date(session.finished_at).getDate() - 1) / 4));
    densityCounts[bucket] += 1;
  });
  const maxDensity = Math.max(...densityCounts, 1);
  const lowered = query.trim().toLowerCase();

  return {
    monthLabel: selected.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }),
    monthSessions: monthSessions.length,
    monthVolume,
    weeklyAverage: (monthSessions.length / 4).toFixed(1),
    density: densityCounts.map((count) => count / maxDensity),
    filtered: (lowered
      ? monthSessions.filter((session) => [session.dateLabel, ...session.exercises.map((exercise) => exercise.name)].join(' ').toLowerCase().includes(lowered))
      : monthSessions),
  };
}

function formatWeight(weight) {
  const rounded = Math.round(Number(weight || 0) * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

const styles = StyleSheet.create({
  stack: { gap: spacing.lg },
  monthBlock: { gap: spacing.xs },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, flexWrap: 'wrap' },
  inline: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  inlineShrink: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  monthTitle: { ...typography.title, color: colors.onSurface },
  subtle: { ...typography.caption, color: colors.onSurfaceVariant },
  sessionBadge: { ...typography.label, color: colors.primary, textTransform: 'uppercase', paddingHorizontal: spacing.sm, paddingVertical: 5, borderRadius: 999, backgroundColor: colors.surfaceHigh },
  densityCard: { padding: spacing.md, borderRadius: radius.xl, backgroundColor: colors.surfaceLow, gap: spacing.sm },
  sectionLabel: { ...typography.label, color: colors.outline, textTransform: 'uppercase' },
  primaryLabel: { ...typography.label, color: colors.primary },
  densityBars: { height: 34, flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  densityBar: { flex: 1, borderRadius: radius.sm, backgroundColor: colors.surfaceHigh },
  densityBarActive: { backgroundColor: colors.primary },
  searchBox: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radius.xl, backgroundColor: colors.surfaceLow },
  searchInput: { ...typography.body, color: colors.onSurface, flex: 1, minHeight: 44 },
  sessionCard: { padding: spacing.md, borderRadius: radius.xl, backgroundColor: colors.surfaceLow, gap: spacing.md },
  cardTitle: { ...typography.title, color: colors.onSurface },
  metricSmall: { ...typography.metricSmall, color: colors.onSurface },
  localBadge: { ...typography.label, color: colors.onPrimary, paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radius.lg, backgroundColor: colors.primaryContainer },
  metricGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surfaceContainer },
  metricGridCompact: { padding: spacing.sm, gap: spacing.xs },
  metricCell: { flex: 1, minWidth: 78 },
  metricCellCompact: { minWidth: 68 },
  metricLabel: { ...typography.label, color: colors.outline, textTransform: 'uppercase' },
  metricValue: { ...typography.metricSmall, color: colors.onSurface, marginTop: 2, flexShrink: 1 },
  metricValueAccent: { color: colors.primary },
  exerciseList: { gap: spacing.sm },
  exerciseLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  detailExercise: { gap: spacing.xs, paddingVertical: spacing.xs },
  setList: { gap: spacing.xs, paddingLeft: spacing.md },
  setDetail: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  setDetailText: { ...typography.caption, color: colors.onSurface, flex: 1 },
  setStatus: { ...typography.label, fontSize: 10 },
  setStatusDone: { color: colors.primary },
  setStatusIncomplete: { color: colors.outline },
  dot: { width: 6, height: 6, borderRadius: 6, backgroundColor: colors.surfaceVariant },
  dotActive: { backgroundColor: colors.primary },
  exerciseName: { ...typography.bodyStrong, color: colors.onSurface, flex: 1 },
  exerciseNameMuted: { color: colors.onSurfaceVariant },
  repeatButton: { minHeight: 40, maxWidth: '100%', paddingHorizontal: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surfaceHigh, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexShrink: 1 },
  sessionActions: { alignItems: 'center' },
  repeatText: { ...typography.label, color: colors.onSurface },
  cardHeaderActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginLeft: 'auto' },
  offlineStamp: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radius.xl, backgroundColor: colors.surfaceLowest },
  detailBox: { gap: spacing.sm, padding: spacing.sm, borderRadius: radius.lg, backgroundColor: colors.surfaceContainer },
  noteText: { ...typography.caption, color: colors.onSurface, paddingBottom: spacing.xs },
  toast: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surfaceBright },
  toastText: { ...typography.bodyStrong, color: colors.onSurface, flex: 1 },
  modalOverlay: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg, backgroundColor: 'rgba(0, 0, 0, 0.62)' },
  modalSheet: { width: '100%', maxWidth: 420, padding: spacing.lg, gap: spacing.lg, borderRadius: radius.xl, backgroundColor: colors.surfaceContainer, borderWidth: 1, borderColor: colors.border },
  calendarControls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  monthButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.sm, borderRadius: radius.lg, backgroundColor: colors.surfaceHigh },
  doneButton: { height: 48, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  doneText: { ...typography.title, color: colors.onPrimary },
  stateCard: { alignItems: 'center', gap: spacing.sm, padding: spacing.xl, borderRadius: radius.xl, backgroundColor: colors.surfaceContainer, borderWidth: 1, borderColor: colors.border },
});
