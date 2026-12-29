import { MaterialIcons } from "@expo/vector-icons";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Button } from "../components/Button";
import { SearchBar, StateCard, ToastBanner } from "../components/ScreenPrimitives";
import {
  colors,
  radius,
  spacing,
  trackingModeStyle,
  typography,
} from "../constants/theme";
import { OverflowMenu } from "../components/OverflowMenu";
import { WorkoutAnalysisModal } from "../components/WorkoutAnalysisModal";
import { useWeightUnit } from "../context/UnitContext";
import { formatNumber, formatWeightWithUnit, toDisplayWeight, toStorageKg } from "../utils/units";
import {
  createTemplateFromWorkout,
  deleteCompletedWorkout,
  getHistorySummary,
  repeatWorkoutFromSession,
  updateCompletedWorkoutSets,
} from "../services/workoutService";

export function HistoryScreen() {
  const { unit } = useWeightUnit();
  const [sessions, setSessions] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [query, setQuery] = useState("");
  const [selectedMonthKey, setSelectedMonthKey] = useState(null);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [expandedId, setExpandedId] = useState(null);
  const [toast, setToast] = useState("");
  const [editingSession, setEditingSession] = useState(null);
  const [editValues, setEditValues] = useState({});
  const [editError, setEditError] = useState("");
  const [savingEdits, setSavingEdits] = useState(false);
  const [analysisWorkoutId, setAnalysisWorkoutId] = useState(null);

  useEffect(() => {
    let mounted = true;
    getHistorySummary()
      .then((rows) => mounted && setSessions(rows))
      .catch((error) => mounted && setLoadError(error));
    return () => {
      mounted = false;
    };
  }, []);

  const model = useMemo(
    () => buildHistoryModel(sessions || [], query, selectedMonthKey),
    [sessions, query, selectedMonthKey],
  );

  async function refreshHistory() {
    setSessions(await getHistorySummary());
  }

  function handleEditSession(session) {
    setEditingSession(session);
    setEditError("");
    setEditValues(
      Object.fromEntries(
        session.exercises.flatMap((exercise) =>
          exercise.sets.map((set) => [
            set.id,
            {
              weightKg: formatNumber(toDisplayWeight(set.weight_kg, unit)),
              reps: String(set.reps),
              durationSeconds: set.duration_seconds
                ? formatDuration(set.duration_seconds)
                : "",
            },
          ]),
        ),
      ),
    );
  }

  async function handleSaveEdits() {
    if (!editingSession) {
      return;
    }

    const updates = editingSession.exercises.flatMap((exercise) =>
      exercise.sets.map((set) => {
        const draft = editValues[set.id] || {};
        return {
          setId: set.id,
          ...draft,
          weightKg: String(toStorageKg(draft.weightKg, unit)),
        };
      }),
    );

    setSavingEdits(true);
    setEditError("");
    try {
      await updateCompletedWorkoutSets(editingSession.id, updates);
      await refreshHistory();
      setEditingSession(null);
      setToast("Workout updated");
      setTimeout(() => setToast(""), 2000);
    } catch (error) {
      setEditError(error.message);
    } finally {
      setSavingEdits(false);
    }
  }

  function handleDeleteSession(session) {
    Alert.alert(
      "Delete completed workout?",
      "This removes the completed workout, its exercise rows, and its sets from history and progress. This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await deleteCompletedWorkout(session.id);
              await refreshHistory();
              setToast("Workout deleted");
              setTimeout(() => setToast(""), 2000);
            } catch (error) {
              setToast(error.message);
              setTimeout(() => setToast(""), 2400);
            }
          },
        },
      ],
    );
  }

  async function handleSaveTemplate(session) {
    try {
      await createTemplateFromWorkout(
        session.id,
        `${session.dateLabel} Template`,
      );
      setToast("Template saved");
      setTimeout(() => setToast(""), 2000);
    } catch (error) {
      setToast(error.message);
      setTimeout(() => setToast(""), 2400);
    }
  }

  if (!sessions) {
    return (
      <StateCard
        loading={!loadError}
        error={Boolean(loadError)}
        icon="history"
        title={loadError ? "History unavailable" : "Loading history"}
        body={loadError?.message || "Reading local workout sessions."}
      />
    );
  }

  return (
    <View style={styles.stack}>
      <View style={styles.topRow}>
        <Pressable
          style={styles.monthTrigger}
          onPress={() => setCalendarOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={`Choose month, ${model.monthLabel}`}
        >
          <MaterialIcons
            name="calendar-month"
            size={16}
            color={colors.primary}
          />
          <Text style={styles.monthTitle}>{model.monthLabel}</Text>
          <MaterialIcons name="expand-more" size={16} color={colors.outline} />
        </Pressable>
        <Text style={styles.sessionCount}>
          {model.monthSessions}{" "}
          {model.monthSessions === 1 ? "session" : "sessions"}
        </Text>
      </View>

      <View style={styles.weekStrip}>
        <Text style={styles.sectionLabel}>7-DAY</Text>
        <View style={styles.weekDots}>
          {model.weekActivity.map((level, index) => (
            <View
              key={index}
              style={[
                styles.weekDot,
                level > 0 && styles.weekDotActive,
                {
                  width: level > 0 ? 6 + Math.round(level * 4) : 5,
                  height: level > 0 ? 6 + Math.round(level * 4) : 5,
                  borderRadius: 6,
                  opacity: level > 0 ? 0.5 + level * 0.5 : 1,
                },
              ]}
            />
          ))}
        </View>
        <Text style={styles.weekAverage}>{model.weeklyAverage} avg/wk</Text>
      </View>

      <SearchBar
        value={query}
        onChangeText={setQuery}
        placeholder="Search workouts"
      />

      <ToastBanner message={toast} />

      {!model.filtered.length ? (
        <StateCard
          icon="history"
          title="No logged workouts"
          body={selectedMonthKey ? "No workouts in this month. Try switching to All Months." : "Finish a workout and it will appear here."}
        />
      ) : (
        model.groups.map((group) => (
          <View key={group.key} style={styles.monthGroup}>
            <Text style={styles.monthGroupTitle}>{group.label}</Text>
            {group.items.map((session) => (
              <SessionCard
                key={session.id}
                session={session}
                unit={unit}
                expanded={expandedId === session.id}
                onToggleExpanded={() =>
                  setExpandedId(expandedId === session.id ? null : session.id)
                }
                onRepeat={async () => {
                  try {
                    await repeatWorkoutFromSession(session.id);
                    setToast("Workout repeated into active session");
                    setTimeout(() => setToast(""), 2000);
                  } catch (error) {
                    setToast(error.message);
                    setTimeout(() => setToast(""), 2400);
                  }
                }}
                onEdit={() => handleEditSession(session)}
                onDelete={() => handleDeleteSession(session)}
                onSaveTemplate={() => handleSaveTemplate(session)}
                onAnalyze={() => setAnalysisWorkoutId(session.id)}
              />
            ))}
          </View>
        ))
      )}

      <WorkoutAnalysisModal
        visible={Boolean(analysisWorkoutId)}
        workoutId={analysisWorkoutId}
        onClose={() => setAnalysisWorkoutId(null)}
      />

      <Modal
        visible={calendarOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCalendarOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <Text style={styles.cardTitle}>Filter by Month</Text>
            <ScrollView style={styles.monthList} showsVerticalScrollIndicator={false}>
              <Pressable
                style={[styles.monthOption, selectedMonthKey === null && styles.monthOptionActive]}
                onPress={() => {
                  setSelectedMonthKey(null);
                  setCalendarOpen(false);
                }}
              >
                <Text style={[styles.monthOptionText, selectedMonthKey === null && styles.monthOptionTextActive]}>
                  All Months
                </Text>
                <Text style={styles.subtle}>{sessions.length} total</Text>
              </Pressable>
              {model.availableMonths.map((month) => {
                const active = selectedMonthKey === month.key;
                return (
                  <Pressable
                    key={month.key}
                    style={[styles.monthOption, active && styles.monthOptionActive]}
                    onPress={() => {
                      setSelectedMonthKey(month.key);
                      setCalendarOpen(false);
                    }}
                  >
                    <Text style={[styles.monthOptionText, active && styles.monthOptionTextActive]}>
                      {month.label}
                    </Text>
                    <Text style={styles.subtle}>{month.count}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <Button
              variant="secondary"
              title="Close"
              onPress={() => setCalendarOpen(false)}
              style={styles.doneButton}
            />
          </View>
        </View>
      </Modal>

      <Modal
        visible={Boolean(editingSession)}
        transparent
        animationType="slide"
        onRequestClose={() => !savingEdits && setEditingSession(null)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <View style={[styles.modalSheet, styles.editModalSheet]}>
            <View style={styles.editModalHeader}>
              <View style={styles.flex}>
                <Text style={styles.cardTitle}>Edit workout</Text>
                <Text style={styles.subtle}>{editingSession?.dateLabel}</Text>
              </View>
              <Button
                variant="icon"
                icon="close"
                accessibilityLabel="Close workout editor"
                onPress={() => setEditingSession(null)}
                disabled={savingEdits}
                style={styles.closeEditorButton}
              />
            </View>
            <ScrollView
              style={styles.editScroll}
              contentContainerStyle={styles.editScrollContent}
              keyboardShouldPersistTaps="handled"
            >
              {editingSession?.exercises.map((exercise) => (
                <View key={exercise.id} style={styles.editExercise}>
                  <Text style={styles.editExerciseName}>{exercise.name}</Text>
                  {exercise.sets.map((set) => {
                    const mode = exercise.tracking_mode || "weighted";
                    return (
                      <View key={set.id} style={styles.editSetRow}>
                        <Text style={styles.editSetNumber}>
                          Set {set.set_number}
                        </Text>
                        {mode !== "reps" && mode !== "timed" ? (
                          <TextInput
                            style={styles.editInput}
                            value={editValues[set.id]?.weightKg ?? ""}
                            onChangeText={(weightKg) =>
                              setEditValues((current) => ({
                                ...current,
                                [set.id]: { ...current[set.id], weightKg },
                              }))
                            }
                            keyboardType="decimal-pad"
                            editable={!savingEdits}
                            accessibilityLabel={`Set ${set.set_number} weight in ${unit}`}
                            placeholder={unit}
                            placeholderTextColor={colors.outline}
                          />
                        ) : null}
                        {(mode === "reps" || mode === "weighted") && (
                          <TextInput
                            style={styles.editInput}
                            value={editValues[set.id]?.reps ?? ""}
                            onChangeText={(reps) =>
                              setEditValues((current) => ({
                                ...current,
                                [set.id]: { ...current[set.id], reps },
                              }))
                            }
                            keyboardType="number-pad"
                            editable={!savingEdits}
                            accessibilityLabel={`Set ${set.set_number} reps`}
                            placeholder="reps"
                            placeholderTextColor={colors.outline}
                          />
                        )}
                        {mode === "timed" && (
                          <>
                            <TextInput
                              style={styles.editInput}
                              value={editValues[set.id]?.durationSeconds ?? ""}
                              onChangeText={(durationSeconds) =>
                                setEditValues((current) => ({
                                  ...current,
                                  [set.id]: {
                                    ...current[set.id],
                                    durationSeconds,
                                  },
                                }))
                              }
                              keyboardType="number-pad"
                              editable={!savingEdits}
                              accessibilityLabel={`Set ${set.set_number} duration in seconds`}
                              placeholder="2:00 or seconds"
                              placeholderTextColor={colors.outline}
                            />
                          </>
                        )}
                      </View>
                    );
                  })}
                </View>
              ))}
              {editingSession &&
              !editingSession.exercises.some(
                (exercise) => exercise.sets.length,
              ) ? (
                <Text style={styles.subtle}>
                  This workout has no sets to edit.
                </Text>
              ) : null}
            </ScrollView>
            {editError ? (
              <Text style={styles.editError}>{editError}</Text>
            ) : null}
            <View style={styles.editModalActions}>
              <Button
                variant="secondary"
                title="Cancel"
                onPress={() => setEditingSession(null)}
                disabled={savingEdits}
                style={styles.editActionBtn}
              />
              <Button
                title={savingEdits ? "Saving..." : "Save changes"}
                onPress={handleSaveEdits}
                disabled={savingEdits}
                style={styles.editActionBtn}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

function SessionCard({
  session,
  unit,
  expanded,
  onToggleExpanded,
  onRepeat,
  onEdit,
  onDelete,
  onSaveTemplate,
  onAnalyze,
}) {
  return (
    <View style={styles.sessionCard}>
      <View style={styles.sessionHead}>
        <View style={styles.flex}>
          <Text style={styles.sessionDate}>{session.dateLabel}</Text>
          <Text style={styles.sessionMeta} numberOfLines={1}>
            {session.durationLabel} · {session.set_count || 0} sets ·{" "}
            {formatWeightWithUnit(session.volume_kg, unit)}
          </Text>
        </View>
        <OverflowMenu
          accessibilityLabel={`Workout from ${session.dateLabel} options`}
          style={styles.sessionMenu}
          options={[
            { label: "Edit workout", icon: "edit", onPress: onEdit },
            {
              label: "Save as template",
              icon: "assignment",
              onPress: onSaveTemplate,
            },
            {
              label: "Delete completed workout",
              icon: "delete-outline",
              destructive: true,
              onPress: onDelete,
            },
          ]}
        />
      </View>

      <View style={styles.exerciseList}>
        {session.exercises.slice(0, 4).map((exercise, index) => {
          const mode = exercise.tracking_mode || "weighted";
          const modeInfo =
            trackingModeStyle[mode] || trackingModeStyle.weighted;
          return (
            <View
              key={exercise.id ?? `${session.id}-${exercise.name}-${index}`}
              style={styles.exerciseLine}
            >
              <View style={styles.exerciseNameRow}>
                <View
                  style={[styles.modeDot, { backgroundColor: modeInfo.color }]}
                />
                <Text style={styles.exerciseName} numberOfLines={1}>
                  {exercise.name}
                </Text>
              </View>
              <Text style={styles.exerciseSets}>{exercise.set_count} sets</Text>
            </View>
          );
        })}
        {session.exercises.length > 4 ? (
          <Text style={styles.moreExercises}>
            +{session.exercises.length - 4} more
          </Text>
        ) : null}
      </View>

      <View style={styles.sessionActions}>
        <Pressable
          style={styles.viewSetsButton}
          onPress={onToggleExpanded}
          accessibilityRole="button"
          accessibilityLabel={`${expanded ? "Hide" : "View"} sets for workout from ${session.dateLabel}`}
          accessibilityState={{ expanded }}
        >
          <Text style={styles.viewSetsText}>
            {expanded ? "Hide sets" : "View sets"}
          </Text>
          <MaterialIcons
            name={expanded ? "expand-less" : "expand-more"}
            size={17}
            color={colors.onSurfaceVariant}
          />
        </Pressable>
        <View style={styles.sessionActionGroup}>
          <Pressable
            style={styles.analyzeButton}
            onPress={onAnalyze}
            accessibilityRole="button"
            accessibilityLabel={`Analyze workout from ${session.dateLabel}`}
          >
            <MaterialIcons
              name="insights"
              size={14}
              color={colors.secondary}
            />
            <Text style={styles.analyzeText}>Analyze</Text>
          </Pressable>
          <Pressable
            style={styles.repeatButton}
            onPress={onRepeat}
            accessibilityRole="button"
            accessibilityLabel={`Repeat workout from ${session.dateLabel}`}
          >
            <MaterialIcons
              name="replay"
              size={14}
              color={colors.onSurfaceVariant}
            />
            <Text style={styles.repeatText}>Repeat</Text>
          </Pressable>
        </View>
      </View>

      {expanded ? (
        <View style={styles.detailBox}>
          {session.notes ? (
            <Text style={styles.noteText}>{session.notes}</Text>
          ) : null}
          {session.exercises.map((exercise, index) => {
            const mode = exercise.tracking_mode || "weighted";
            const modeInfo =
              trackingModeStyle[mode] || trackingModeStyle.weighted;
            return (
              <View
                key={
                  exercise.id ??
                  `${session.id}-${exercise.name}-${index}-detail`
                }
                style={styles.detailExercise}
              >
                <View style={styles.exerciseLine}>
                  <View style={styles.exerciseNameRow}>
                    <View
                      style={[
                        styles.modeDot,
                        { backgroundColor: modeInfo.color },
                      ]}
                    />
                    <Text style={styles.exerciseName} numberOfLines={1}>
                      {exercise.name}
                    </Text>
                    <Text
                      style={[styles.detailMode, { color: modeInfo.color }]}
                    >
                      {modeInfo.label}
                    </Text>
                  </View>
                  <Text style={styles.exerciseSets}>
                    {exercise.set_count} sets
                  </Text>
                </View>
                {exercise.sets.length ? (
                  <View style={styles.setList}>
                    {exercise.sets.map((set) => (
                      <View key={set.id} style={styles.setDetail}>
                        <Text style={styles.setDetailText}>
                          <Text style={styles.setDetailIndex}>
                            Set {set.set_number}
                          </Text>
                          {"  "}
                          {formatSetDisplay(set, unit)}
                        </Text>
                        <Text
                          style={[
                            styles.setStatus,
                            {
                              color: set.completed
                                ? modeInfo.color
                                : colors.outline,
                            },
                          ]}
                        >
                          {set.completed ? "Completed" : "Not completed"}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : (
                  <Text style={styles.subtle}>No sets logged</Text>
                )}
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

function buildHistoryModel(sessions, query, selectedMonthKey) {
  const now = new Date();
  const monthMap = new Map();
  for (const session of sessions) {
    const date = new Date(session.finished_at);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    const label = date.toLocaleDateString(undefined, {
      month: "long",
      year: "numeric",
    });
    const existing = monthMap.get(key) || { key, label, count: 0 };
    existing.count += 1;
    monthMap.set(key, existing);
  }
  const availableMonths = Array.from(monthMap.values());

  const monthFiltered = selectedMonthKey
    ? sessions.filter((session) => {
        const date = new Date(session.finished_at);
        const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
        return key === selectedMonthKey;
      })
    : sessions;

  const dayCounts = Array(7).fill(0);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  sessions.forEach((session) => {
    const finished = new Date(session.finished_at);
    const day = new Date(
      finished.getFullYear(),
      finished.getMonth(),
      finished.getDate(),
    );
    const diffDays = Math.round((today - day) / 86400000);
    if (diffDays >= 0 && diffDays < 7) {
      dayCounts[6 - diffDays] += 1;
    }
  });
  const maxDayCount = Math.max(...dayCounts, 1);
  const lowered = query.trim().toLowerCase();

  const filtered = lowered
    ? monthFiltered.filter((session) =>
        [
          session.dateLabel,
          ...session.exercises.map((exercise) => exercise.name),
        ]
          .join(" ")
          .toLowerCase()
          .includes(lowered),
      )
    : monthFiltered;

  const groupMap = new Map();
  for (const session of filtered) {
    const date = new Date(session.finished_at);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    const label = date.toLocaleDateString(undefined, {
      month: "long",
      year: "numeric",
    });
    if (!groupMap.has(key)) {
      groupMap.set(key, { key, label, items: [] });
    }
    groupMap.get(key).items.push(session);
  }

  const activeMonth = selectedMonthKey ? monthMap.get(selectedMonthKey) : null;

  return {
    monthLabel: activeMonth ? activeMonth.label : "All Months",
    monthSessions: monthFiltered.length,
    weeklyAverage: (sessions.length / Math.max(1, availableMonths.length * 4)).toFixed(1),
    weekActivity: dayCounts.map((count) => count / maxDayCount),
    availableMonths,
    filtered,
    groups: Array.from(groupMap.values()),
  };
}

function formatDuration(seconds) {
  const total = Math.max(0, Number(seconds || 0));
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${minutes}:${String(secs).padStart(2, "0")}`;
}

function formatSetDisplay(set, unit = "kg") {
  const mode = (set.tracking_mode || "weighted").toString();
  if (mode === "weighted") {
    return `${formatWeightWithUnit(set.weight_kg, unit)} × ${set.reps} reps`;
  }
  if (mode === "reps") {
    return `${set.reps} reps`;
  }
  return formatDuration(set.duration_seconds);
}

const styles = StyleSheet.create({
  stack: { gap: 10 },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  monthTrigger: {
    minHeight: 36,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceLow,
    borderWidth: 1,
    borderColor: colors.border,
  },
  monthTitle: {
    ...typography.bodyStrong,
    fontSize: 13,
    color: colors.onSurface,
  },
  sessionCount: {
    ...typography.label,
    fontSize: 11,
    color: colors.onSurfaceVariant,
  },
  weekStrip: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceLow,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sectionLabel: {
    ...typography.label,
    fontSize: 10,
    lineHeight: 14,
    color: colors.outline,
    letterSpacing: 0.6,
  },
  weekDots: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    height: 20,
  },
  weekDot: {
    backgroundColor: colors.surfaceHigh,
  },
  weekDotActive: { backgroundColor: colors.primary },
  weekAverage: {
    ...typography.label,
    fontSize: 10,
    lineHeight: 14,
    color: colors.onSurfaceVariant,
  },
  searchBox: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceLow,
    borderWidth: 1,
    borderColor: colors.border,
  },
  searchInput: {
    ...typography.body,
    fontSize: 13,
    color: colors.onSurface,
    flex: 1,
    minHeight: 38,
    paddingVertical: 0,
  },
  searchClear: {
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  subtle: { ...typography.caption, color: colors.onSurfaceVariant },
  flex: { flex: 1, minWidth: 0 },
  cardTitle: { ...typography.title, fontSize: 16, color: colors.onSurface },
  sessionCard: {
    padding: 10,
    paddingLeft: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceLow,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
  },
  sessionHead: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  sessionDate: {
    ...typography.label,
    fontSize: 13,
    lineHeight: 18,
    color: colors.onSurface,
  },
  sessionMeta: {
    ...typography.label,
    fontSize: 10,
    lineHeight: 14,
    color: colors.onSurfaceVariant,
    marginTop: 1,
  },
  sessionMenu: {
    width: 32,
    height: 32,
    backgroundColor: "transparent",
    borderRadius: radius.md,
  },
  exerciseList: { gap: 5 },
  exerciseLine: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  exerciseNameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  modeDot: { width: 6, height: 6, borderRadius: 3 },
  exerciseName: {
    ...typography.body,
    fontSize: 13,
    color: colors.onSurface,
    flexShrink: 1,
  },
  exerciseSets: { ...typography.label, fontSize: 10, color: colors.outline },
  moreExercises: {
    ...typography.caption,
    fontSize: 11,
    color: colors.outline,
    paddingLeft: 12,
  },
  sessionActions: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 4,
    marginTop: 2,
  },
  viewSetsButton: {
    minHeight: 36,
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingRight: spacing.xs,
  },
  viewSetsText: {
    ...typography.label,
    fontSize: 11,
    color: colors.onSurfaceVariant,
  },
  sessionActionGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  analyzeButton: {
    minHeight: 36,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    borderRadius: radius.sm,
    backgroundColor: colors.secondaryTint,
  },
  analyzeText: {
    ...typography.label,
    fontSize: 11,
    color: colors.secondary,
  },
  repeatButton: {
    minHeight: 36,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceHigh,
  },
  repeatText: {
    ...typography.label,
    fontSize: 11,
    color: colors.onSurfaceVariant,
  },
  detailBox: {
    gap: spacing.sm,
    padding: 10,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  noteText: {
    ...typography.caption,
    color: colors.onSurfaceVariant,
    fontStyle: "italic",
  },
  detailExercise: { gap: 4, paddingVertical: 2 },
  detailMode: {
    ...typography.label,
    fontSize: 9,
    lineHeight: 12,
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
  setList: { gap: 3, paddingLeft: 12 },
  setDetail: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  setDetailText: {
    ...typography.label,
    fontSize: 11,
    lineHeight: 16,
    color: colors.onSurfaceVariant,
    flex: 1,
  },
  setDetailIndex: { color: colors.outline },
  setStatus: { ...typography.label, fontSize: 9, lineHeight: 12 },
  stateCard: {
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.xl,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceLow,
    borderWidth: 1,
    borderColor: colors.border,
  },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceHigh,
    borderWidth: 1,
    borderColor: colors.border,
  },
  toastText: {
    ...typography.bodyStrong,
    fontSize: 13,
    color: colors.onSurface,
    flex: 1,
  },
  modalOverlay: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.lg,
    backgroundColor: "rgba(0, 0, 0, 0.68)",
  },
  modalSheet: {
    width: "100%",
    maxWidth: 420,
    padding: spacing.lg,
    gap: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.border,
  },
  editModalSheet: { maxHeight: "90%" },
  editModalHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  closeEditorButton: { width: 36, height: 36, minHeight: 36 },
  editScroll: { flexShrink: 1 },
  editScrollContent: { gap: spacing.sm },
  editExercise: {
    gap: 6,
    padding: 10,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceLow,
    borderWidth: 1,
    borderColor: colors.border,
  },
  editExerciseName: {
    ...typography.bodyStrong,
    fontSize: 13,
    color: colors.onSurface,
  },
  editSetRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  editSetNumber: {
    ...typography.label,
    fontSize: 10,
    color: colors.outline,
    width: 38,
  },
  editInput: {
    ...typography.body,
    fontSize: 13,
    flex: 1,
    minWidth: 0,
    minHeight: 38,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceHigh,
    color: colors.onSurface,
  },
  editError: { ...typography.caption, color: colors.error },
  calendarControls: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  monthButton: { minHeight: 40, paddingHorizontal: spacing.xs },
  doneButton: { width: "100%" },
  editModalActions: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  editActionBtn: {
    flex: 1,
  },
  monthGroup: {
    gap: 10,
  },
  monthGroupTitle: {
    ...typography.kicker,
    color: colors.onSurfaceVariant,
    marginTop: spacing.xs,
  },
  monthList: {
    maxHeight: 280,
  },
  monthOption: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    marginBottom: 4,
  },
  monthOptionActive: {
    backgroundColor: colors.primaryTint,
  },
  monthOptionText: {
    ...typography.bodyStrong,
    color: colors.onSurface,
  },
  monthOptionTextActive: {
    color: colors.primary,
  },
});
