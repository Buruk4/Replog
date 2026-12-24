import { MaterialIcons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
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
} from 'react-native';
import { Button } from '../components/Button';
import { OverflowMenu } from '../components/OverflowMenu';
import { colors, radius, spacing, trackingModeStyle, typography } from '../constants/theme';
import { EXERCISE_TRACKING_MODES } from '../db/database';
import {
  EXERCISE_FILTERS,
  TRACKING_MODE_FILTERS,
  matchesExerciseMuscleFilter,
  matchesExerciseTrackingFilter,
} from '../constants/exerciseFilters';
import {
  addExerciseToActiveWorkout,
  archiveCustomExercise,
  createCustomExercise,
  getExerciseLibrarySummary,
  toggleExerciseFavorite,
  updateExercise,
} from '../services/workoutService';

export function ExerciseLibraryScreen() {
  const [exercises, setExercises] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All');
  const [modeFilter, setModeFilter] = useState('All');
  const [toast, setToast] = useState('');
  const [customOpen, setCustomOpen] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customMuscle, setCustomMuscle] = useState('');
  const [customEquipment, setCustomEquipment] = useState('');
  const [customTrackingMode, setCustomTrackingMode] = useState('weighted');
  const [editOpen, setEditOpen] = useState(false);
  const [editingExercise, setEditingExercise] = useState(null);
  const [editName, setEditName] = useState('');
  const [editMuscle, setEditMuscle] = useState('');
  const [editEquipment, setEditEquipment] = useState('');
  const [editTrackingMode, setEditTrackingMode] = useState('weighted');

  useEffect(() => {
    let mounted = true;
    getExerciseLibrarySummary()
      .then((rows) => mounted && setExercises(rows))
      .catch((error) => mounted && setLoadError(error));
    return () => {
      mounted = false;
    };
  }, []);

  const groups = useMemo(() => groupExercises(exercises || [], query, filter, modeFilter), [
    exercises,
    query,
    filter,
    modeFilter,
  ]);

  async function handleAdd(exercise) {
    try {
      await addExerciseToActiveWorkout(exercise.id);
      setToast(`Added ${exercise.name}`);
      setTimeout(() => setToast(''), 1800);
    } catch (error) {
      setToast(error.message);
      setTimeout(() => setToast(''), 2400);
    }
  }

  async function refreshExercises() {
    setExercises(await getExerciseLibrarySummary());
  }

  async function handleCreateCustom() {
    try {
      const exercise = await createCustomExercise({
        name: customName,
        muscleGroup: customMuscle,
        equipment: customEquipment,
      });
      await addExerciseToActiveWorkout(exercise.id);
      await refreshExercises();
      setCustomName('');
      setCustomMuscle('');
      setCustomEquipment('');
      setCustomOpen(false);
      setToast(`Created and added ${exercise.name}`);
      setTimeout(() => setToast(''), 1800);
    } catch (error) {
      setToast(error.message);
      setTimeout(() => setToast(''), 2200);
    }
  }

  function handleArchive(exercise) {
    Alert.alert(
      'Archive custom exercise?',
      `${exercise.name} will be hidden from new workouts. Existing workout history will remain readable.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Archive',
          style: 'destructive',
          onPress: async () => {
            try {
              await archiveCustomExercise(exercise.id);
              await refreshExercises();
              setToast(`Archived ${exercise.name}`);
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

  async function handleToggleFavorite(exercise) {
    try {
      await toggleExerciseFavorite(exercise.id);
      await refreshExercises();
    } catch (error) {
      setToast(error.message);
      setTimeout(() => setToast(''), 2400);
    }
  }

  function handleEdit(exercise) {
    setEditingExercise(exercise);
    setEditName(exercise.name);
    setEditMuscle(exercise.muscle_group);
    setEditEquipment(exercise.equipment || '');
    setEditTrackingMode(exercise.tracking_mode || 'weighted');
    setEditOpen(true);
  }

  async function handleSaveEdit() {
    if (!editingExercise) {
      return;
    }
    try {
      await updateExercise(editingExercise.id, {
        name: editName,
        muscleGroup: editMuscle,
        equipment: editEquipment,
        trackingMode: editTrackingMode,
      });
      await refreshExercises();
      setEditOpen(false);
      setEditingExercise(null);
      setToast(`Updated ${editName}`);
      setTimeout(() => setToast(''), 2000);
    } catch (error) {
      setToast(error.message);
      setTimeout(() => setToast(''), 2400);
    }
  }

  if (!exercises) {
    return (
      <View style={styles.stateCard}>
        {loadError ? null : <ActivityIndicator color={colors.primary} />}
        <Text style={loadError ? styles.errorText : styles.subtle}>
          {loadError ? `Exercise library unavailable: ${loadError.message}` : 'Loading exercise library'}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.stack}>
      <View style={styles.controlCluster}>
        <View style={styles.searchRow}>
          <View style={styles.searchBox}>
            <MaterialIcons name="search" size={17} color={colors.outline} />
            <TextInput
              style={styles.searchInput}
              value={query}
              onChangeText={setQuery}
              placeholder="Search exercises"
              placeholderTextColor={colors.outline}
            />
            {query ? (
              <Pressable style={styles.searchClear} onPress={() => setQuery('')} accessibilityRole="button" accessibilityLabel="Clear search">
                <MaterialIcons name="close" size={15} color={colors.onSurfaceVariant} />
              </Pressable>
            ) : null}
          </View>
          <Button
            variant="secondary"
            title="Custom"
            icon="add"
            iconSize={16}
            onPress={() => setCustomOpen(true)}
            style={styles.customButton}
            textStyle={styles.customButtonText}
          />
        </View>

        <ScrollView
          horizontal
          style={styles.filterScroller}
          contentContainerStyle={styles.filterRow}
          showsHorizontalScrollIndicator={false}
        >
          <Pressable
            style={[
              styles.filterPill,
              filter === 'All' && modeFilter === 'All' && styles.filterPillActive,
            ]}
            onPress={() => {
              setFilter('All');
              setModeFilter('All');
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: filter === 'All' && modeFilter === 'All' }}
          >
            <Text
              style={[
                styles.filterText,
                filter === 'All' && modeFilter === 'All' && styles.filterTextActive,
              ]}
            >
              All
            </Text>
          </Pressable>
          {EXERCISE_FILTERS.filter((item) => item !== 'All').map((item) => {
            const active = filter === item;
            return (
              <Pressable
                key={item}
                style={[styles.filterPill, active && styles.filterPillActive]}
                onPress={() => setFilter(active ? 'All' : item)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>{item}</Text>
              </Pressable>
            );
          })}
          <View style={styles.filterSpacer} />
          {TRACKING_MODE_FILTERS.filter((item) => item !== 'All').map((item) => {
            const active = modeFilter === item;
            const mode = item.toLowerCase();
            const modeStyle = trackingModeStyle[mode];
            return (
              <Pressable
                key={item}
                style={[styles.filterPill, active && styles.filterPillActive]}
                onPress={() => setModeFilter(active ? 'All' : item)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <View
                  style={[
                    styles.modeDot,
                    { backgroundColor: active ? colors.onPrimary : modeStyle?.color || colors.onSurfaceVariant },
                  ]}
                />
                <Text style={[styles.filterText, active && styles.filterTextActive]}>{item}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {!groups.length ? (
        <View style={styles.stateCard}>
          <MaterialIcons name="search-off" size={22} color={colors.primary} />
          <Text style={styles.emptyTitle}>No matching exercises</Text>
          <Text style={styles.subtle}>Try a different muscle filter or search term.</Text>
        </View>
      ) : (
        groups.map((group) => (
          <View key={group.name} style={styles.group}>
            <View style={styles.groupHeader}>
              <Text style={styles.groupTitle}>
                {group.name.toUpperCase()} · {group.items.length}
              </Text>
              <View style={styles.groupLine} />
            </View>
            <View style={styles.groupCards}>
              {group.items.map((exercise) => (
                <ExerciseCard
                  key={exercise.id}
                  exercise={exercise}
                  onAdd={handleAdd}
                  onArchive={handleArchive}
                  onToggleFavorite={handleToggleFavorite}
                  onEdit={handleEdit}
                />
              ))}
            </View>
          </View>
        ))
      )}

      {toast ? (
        <View style={styles.toast}>
          <MaterialIcons name="check-circle" size={17} color={colors.primary} />
          <Text style={styles.toastText}>{toast}</Text>
        </View>
      ) : null}

      <Modal visible={customOpen} transparent animationType="slide" onRequestClose={() => setCustomOpen(false)}>
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView
            contentContainerStyle={styles.modalScroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.modalSheet}>
              <View style={styles.rowBetween}>
                <View style={styles.modalHeading}>
                  <Text style={styles.cardTitle}>Custom Exercise</Text>
                  <Text style={styles.subtle}>Create a movement and add it to the active workout.</Text>
                </View>
                <Button
                  variant="icon"
                  icon="close"
                  onPress={() => setCustomOpen(false)}
                  accessibilityLabel="Close custom exercise form"
                />
              </View>

              <TextInput
                style={styles.field}
                value={customName}
                onChangeText={setCustomName}
                placeholder="Exercise name"
                placeholderTextColor={colors.outline}
                returnKeyType="next"
              />
              <TextInput
                style={styles.field}
                value={customMuscle}
                onChangeText={setCustomMuscle}
                placeholder="Muscle group"
                placeholderTextColor={colors.outline}
                returnKeyType="next"
              />
              <TextInput
                style={styles.field}
                value={customEquipment}
                onChangeText={setCustomEquipment}
                placeholder="Equipment optional"
                placeholderTextColor={colors.outline}
                returnKeyType="done"
              />
              <Text style={styles.fieldLabel}>Tracking mode</Text>
              <View style={styles.segment}>
                {Object.entries(EXERCISE_TRACKING_MODES).map(([key, value]) => (
                  <Pressable
                    key={key}
                    style={[styles.segmentButton, customTrackingMode === value && styles.segmentButtonActive]}
                    onPress={() => setCustomTrackingMode(value)}
                  >
                    <Text style={[styles.segmentText, customTrackingMode === value && styles.segmentTextActive]}>
                      {value.charAt(0).toUpperCase() + value.slice(1)}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Button
                title="Create and add"
                icon="check"
                onPress={handleCreateCustom}
                style={styles.createButton}
              />
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={editOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setEditOpen(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView
            contentContainerStyle={styles.modalScroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.modalSheet}>
              <View style={styles.rowBetween}>
                <View style={styles.modalHeading}>
                  <Text style={styles.cardTitle}>Edit Exercise</Text>
                  <Text style={styles.subtle}>
                    Changes update workout history, favorites, and templates.
                  </Text>
                </View>
                <Button
                  variant="icon"
                  icon="close"
                  onPress={() => setEditOpen(false)}
                  accessibilityLabel="Close exercise editor"
                />
              </View>

              <TextInput
                style={styles.field}
                value={editName}
                onChangeText={setEditName}
                placeholder="Exercise name"
                placeholderTextColor={colors.outline}
                returnKeyType="next"
              />
              <TextInput
                style={styles.field}
                value={editMuscle}
                onChangeText={setEditMuscle}
                placeholder="Muscle group"
                placeholderTextColor={colors.outline}
                returnKeyType="next"
              />
              <TextInput
                style={styles.field}
                value={editEquipment}
                onChangeText={setEditEquipment}
                placeholder="Equipment optional"
                placeholderTextColor={colors.outline}
                returnKeyType="next"
              />
              <Text style={styles.fieldLabel}>Tracking mode</Text>
              <View style={styles.segment}>
                {Object.entries(EXERCISE_TRACKING_MODES).map(([key, value]) => (
                  <Pressable
                    key={key}
                    style={[styles.segmentButton, editTrackingMode === value && styles.segmentButtonActive]}
                    onPress={() => setEditTrackingMode(value)}
                  >
                    <Text style={[styles.segmentText, editTrackingMode === value && styles.segmentTextActive]}>
                      {value.charAt(0).toUpperCase() + value.slice(1)}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Button
                title={editingExercise ? 'Save changes' : ''}
                icon="check"
                onPress={handleSaveEdit}
                style={styles.createButton}
              />
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

function ExerciseCard({ exercise, onAdd, onArchive, onToggleFavorite, onEdit }) {
  const hasRecord = Number(exercise.completed_sets || 0) > 0;
  const isFavorite = Boolean(exercise.favorite_at);
  const mode = exercise.tracking_mode || 'weighted';
  const modeInfo = trackingModeStyle[mode] || trackingModeStyle.weighted;

  return (
    <View style={styles.exerciseCard}>
      <Pressable
        style={styles.favorite}
        onPress={() => onToggleFavorite(exercise)}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={isFavorite ? `Remove ${exercise.name} from favorites` : `Favorite ${exercise.name}`}
        accessibilityState={{ selected: isFavorite }}
      >
        <MaterialIcons
          name={isFavorite ? 'star' : 'star-border'}
          size={18}
          color={isFavorite ? colors.secondary : colors.outline}
        />
      </Pressable>
      <View style={styles.exerciseMain}>
        <View style={styles.exerciseNameRow}>
          <Text style={styles.exerciseTitle} numberOfLines={1}>{exercise.name}</Text>
          {hasRecord ? <Text style={styles.prBadge}>PR</Text> : null}
        </View>
        <View style={styles.exerciseModeRow}>
          <View style={[styles.modeDot, { backgroundColor: modeInfo.color }]} />
          <Text style={[styles.modeLabel, { color: modeInfo.color }]}>{modeInfo.label}</Text>
        </View>
      </View>
      <Text style={styles.recordValue} numberOfLines={1}>{formatRecord(exercise)}</Text>
      <Pressable
        style={styles.addButton}
        onPress={() => onAdd(exercise)}
        hitSlop={4}
        accessibilityRole="button"
        accessibilityLabel={`Add ${exercise.name} to active workout`}
      >
        <MaterialIcons name="add" size={20} color={colors.primary} />
      </Pressable>
      <OverflowMenu
        accessibilityLabel={`${exercise.name} options`}
        style={styles.moreButton}
        options={[
          { label: 'Edit exercise', icon: 'edit', onPress: () => onEdit(exercise) },
          ...(exercise.is_custom
            ? [{ label: 'Archive exercise', icon: 'archive', destructive: true, onPress: () => onArchive(exercise) }]
            : []),
        ]}
      />
    </View>
  );
}

function formatRecord(exercise) {
  const mode = exercise.tracking_mode || 'weighted';
  if (mode === 'weighted') {
    return Number(exercise.best_weight_kg || 0) > 0
      ? `${formatWeight(exercise.best_weight_kg)} kg`
      : '—';
  }
  if (mode === 'reps') {
    return Number(exercise.completed_sets || 0) > 0
      ? `${exercise.completed_sets} sets done`
      : '—';
  }
  return Number(exercise.best_duration_seconds || 0) > 0
    ? formatDuration(exercise.best_duration_seconds)
    : '—';
}

function formatDuration(seconds) {
  const total = Math.max(0, Number(seconds || 0));
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${minutes}:${String(secs).padStart(2, '0')}`;
}

function groupExercises(exercises, query, filter, modeFilter) {
  const lowered = query.trim().toLowerCase();
  const filtered = exercises.filter((exercise) => {
    const muscle = exercise.muscle_group || 'Other';
    const matchesFilter = matchesExerciseMuscleFilter(muscle, filter);
    const matchesMode = matchesExerciseTrackingFilter(exercise.tracking_mode, modeFilter);
    const matchesQuery = !lowered || `${exercise.name} ${muscle} ${exercise.equipment || ''}`.toLowerCase().includes(lowered);
    return matchesFilter && matchesMode && matchesQuery;
  });

  const grouped = filtered.reduce((acc, exercise) => {
    const key = exercise.muscle_group || 'Other';
    if (!acc[key]) acc[key] = [];
    acc[key].push(exercise);
    return acc;
  }, {});

  return Object.entries(grouped).map(([name, items]) => ({ name, items }));
}

function formatWeight(weight) {
  const rounded = Math.round(Number(weight || 0) * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  controlCluster: { gap: spacing.sm },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  searchBox: {
    flex: 1,
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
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
    minHeight: 40,
    paddingVertical: 0,
  },
  searchClear: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  customButton: {
    minHeight: 42,
    height: 42,
    paddingHorizontal: 10,
    borderRadius: radius.md,
    borderColor: colors.border,
    backgroundColor: colors.surfaceLow,
    gap: 4,
  },
  customButtonText: { ...typography.label, fontSize: 12, color: colors.onSurface },
  subtle: { ...typography.caption, color: colors.onSurfaceVariant },
  filterScroller: { flexGrow: 0 },
  filterRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: spacing.xs },
  filterPill: {
    minHeight: 32,
    paddingHorizontal: 10,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceLow,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  filterPillActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  filterText: { ...typography.label, fontSize: 11, color: colors.onSurfaceVariant },
  filterTextActive: { color: colors.onPrimary },
  filterSpacer: { width: 2 },
  modeDot: { width: 6, height: 6, borderRadius: 3 },
  group: { gap: 6 },
  groupHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: 2 },
  groupTitle: {
    ...typography.label,
    fontSize: 11,
    lineHeight: 14,
    color: colors.outline,
    letterSpacing: 0.8,
  },
  groupLine: { flex: 1, height: 1, backgroundColor: colors.border },
  groupCards: { gap: 6 },
  exerciseCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingLeft: 6,
    paddingRight: 4,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceLow,
    borderWidth: 1,
    borderColor: colors.border,
  },
  favorite: { width: 32, height: 38, alignItems: 'center', justifyContent: 'center' },
  exerciseMain: { flex: 1, minWidth: 0, gap: 1 },
  exerciseNameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  exerciseTitle: { ...typography.bodyStrong, fontSize: 14, color: colors.onSurface, flexShrink: 1 },
  prBadge: {
    ...typography.label,
    fontSize: 9,
    lineHeight: 12,
    color: colors.primary,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: radius.sm,
    backgroundColor: 'rgba(181, 239, 104, 0.12)',
    overflow: 'hidden',
  },
  exerciseModeRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  modeLabel: {
    ...typography.label,
    fontSize: 9,
    lineHeight: 12,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  recordValue: {
    ...typography.metricSmall,
    fontSize: 12,
    lineHeight: 16,
    color: colors.onSurface,
    textAlign: 'right',
    maxWidth: 84,
  },
  addButton: { width: 34, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md },
  moreButton: { width: 30, height: 38, backgroundColor: 'transparent', borderRadius: radius.md },
  cardTitle: { ...typography.title, color: colors.onSurface },
  emptyTitle: { ...typography.bodyStrong, color: colors.onSurface },
  stateCard: {
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.xl,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceLow,
    borderWidth: 1,
    borderColor: colors.border,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceHigh,
    borderWidth: 1,
    borderColor: colors.border,
  },
  toastText: { ...typography.bodyStrong, fontSize: 13, color: colors.onSurface, flex: 1 },
  errorText: { ...typography.caption, color: colors.error },
  fieldLabel: { ...typography.label, color: colors.onSurfaceVariant, textTransform: 'uppercase', marginTop: spacing.sm },
  segment: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceLow,
    gap: 3,
  },
  segmentButton: {
    flex: 1,
    minHeight: 40,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentButtonActive: { backgroundColor: colors.primary },
  segmentText: { ...typography.label, color: colors.onSurfaceVariant, textAlign: 'center' },
  segmentTextActive: { color: colors.onPrimary },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0, 0, 0, 0.68)' },
  modalScroll: { flexGrow: 1, justifyContent: 'flex-end' },
  modalSheet: {
    maxHeight: '85%',
    padding: spacing.lg,
    gap: spacing.md,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modalHeading: { flex: 1, gap: spacing.xs },
  field: {
    minHeight: 46,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surfaceLow,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.onSurface,
    ...typography.body,
  },
  createButton: { width: '100%' },
});
