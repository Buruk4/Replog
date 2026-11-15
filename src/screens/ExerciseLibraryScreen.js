import { MaterialIcons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, radius, spacing, typography } from '../constants/theme';
import { addExerciseToActiveWorkout, archiveCustomExercise, createCustomExercise, getExerciseLibrarySummary, toggleExerciseFavorite } from '../services/workoutService';

const FILTERS = ['All', 'Chest', 'Back', 'Shoulders', 'Legs', 'Arms', 'Core'];

export function ExerciseLibraryScreen() {
  const [exercises, setExercises] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All');
  const [toast, setToast] = useState('');
  const [customOpen, setCustomOpen] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customMuscle, setCustomMuscle] = useState('');
  const [customEquipment, setCustomEquipment] = useState('');

  useEffect(() => {
    let mounted = true;
    getExerciseLibrarySummary()
      .then((rows) => mounted && setExercises(rows))
      .catch((error) => mounted && setLoadError(error));
    return () => {
      mounted = false;
    };
  }, []);

  const groups = useMemo(() => groupExercises(exercises || [], query, filter), [exercises, query, filter]);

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
            <MaterialIcons name="search" size={20} color={colors.outline} />
            <TextInput
              style={styles.searchInput}
              value={query}
              onChangeText={setQuery}
              placeholder={`Search ${exercises.length} exercises...`}
              placeholderTextColor={colors.outline}
            />
            {query ? (
              <Pressable onPress={() => setQuery('')}>
                <MaterialIcons name="close" size={16} color={colors.onSurfaceVariant} />
              </Pressable>
            ) : null}
          </View>
          <Pressable style={styles.customButton} onPress={() => setCustomOpen(true)}>
            <MaterialIcons name="add" size={20} color={colors.primary} />
            <Text style={styles.customText}>Custom</Text>
          </Pressable>
        </View>
        <View style={styles.syncStrip}>
          <View style={styles.inline}>
            <View style={styles.liveDot} />
            <Text style={styles.subtle}>SQLite local mirror active</Text>
          </View>
          <View style={styles.inline}>
            <MaterialIcons name="cloud-done" size={14} color={colors.primary} />
            <Text style={styles.subtle}>Offline cached</Text>
          </View>
        </View>
      </View>

      <View style={styles.filterRow}>
        {FILTERS.map((item) => {
          const active = item === filter;
          return (
            <Pressable key={item} style={[styles.filterPill, active && styles.filterPillActive]} onPress={() => setFilter(item)}>
              {active ? <MaterialIcons name="check" size={16} color={colors.onPrimary} /> : null}
              <Text style={[styles.filterText, active && styles.filterTextActive]}>{item}</Text>
            </Pressable>
          );
        })}
      </View>

      {!groups.length ? (
        <View style={styles.stateCard}>
          <MaterialIcons name="search-off" size={24} color={colors.primary} />
          <Text style={styles.cardTitle}>No matching exercises</Text>
          <Text style={styles.subtle}>Try a different muscle filter or search term.</Text>
        </View>
      ) : (
        groups.map((group) => (
          <View key={group.name} style={styles.group}>
            <View style={styles.groupHeader}>
              <View style={styles.inline}>
                <View style={styles.groupMarker} />
                <Text style={styles.groupTitle}>{group.name}</Text>
                <Text style={styles.countBadge}>{group.items.length}</Text>
              </View>
              <Text style={styles.subtle}>{group.name} movements</Text>
            </View>
            <View style={styles.groupCards}>
              {group.items.map((exercise) => (
                <ExerciseCard
                  key={exercise.id}
                  exercise={exercise}
                  onAdd={handleAdd}
                  onArchive={handleArchive}
                  onToggleFavorite={handleToggleFavorite}
                />
              ))}
            </View>
          </View>
        ))
      )}

      {toast ? (
        <View style={styles.toast}>
          <MaterialIcons name="check-circle" size={20} color={colors.primary} />
          <Text style={styles.toastText}>{toast}</Text>
          <Text style={styles.toastAction}>Logged</Text>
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
                  <Text style={styles.subtle}>Create it locally and add it to the active workout.</Text>
                </View>
                <Pressable style={styles.closeButton} onPress={() => setCustomOpen(false)}>
                  <MaterialIcons name="close" size={20} color={colors.onSurfaceVariant} />
                </Pressable>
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
              <Pressable style={styles.createButton} onPress={handleCreateCustom}>
                <MaterialIcons name="check" size={20} color={colors.onPrimary} />
                <Text style={styles.createButtonText}>Create & Add</Text>
              </Pressable>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

function ExerciseCard({ exercise, onAdd, onArchive, onToggleFavorite }) {
  const hasRecord = Number(exercise.completed_sets || 0) > 0;
  const isFavorite = Boolean(exercise.favorite_at);
  return (
    <View style={styles.exerciseCard}>
      <Pressable style={styles.favorite} onPress={() => onToggleFavorite(exercise)}>
        <MaterialIcons name={isFavorite ? 'star' : 'star-border'} size={20} color={isFavorite || hasRecord ? colors.secondary : colors.onSurfaceVariant} />
      </Pressable>
      <View style={styles.flex}>
        <View style={styles.inline}>
          <Text style={styles.exerciseTitle} numberOfLines={1}>{exercise.name}</Text>
          {hasRecord ? <Text style={styles.prBadge}>PR</Text> : null}
        </View>
        <Text style={styles.subtle} numberOfLines={1}>
          Primary: <Text style={styles.strong}>{exercise.muscle_group}</Text>
          {exercise.equipment ? ` - ${exercise.equipment}` : ''}
        </Text>
        <View style={styles.inline}>
          <Text style={styles.recordLabel}>Best Record</Text>
          <Text style={styles.recordValue}>{formatWeight(exercise.best_weight_kg)} kg</Text>
        </View>
      </View>
      <Pressable style={[styles.addButton, hasRecord && styles.addButtonPrimary]} onPress={() => onAdd(exercise)}>
        <MaterialIcons name="add" size={22} color={hasRecord ? colors.onPrimary : colors.onSurfaceVariant} />
      </Pressable>
      {exercise.is_custom ? (
        <Pressable style={styles.archiveButton} onPress={() => onArchive(exercise)}>
          <MaterialIcons name="archive" size={18} color={colors.error} />
        </Pressable>
      ) : null}
    </View>
  );
}

function groupExercises(exercises, query, filter) {
  const lowered = query.trim().toLowerCase();
  const filtered = exercises.filter((exercise) => {
    const muscle = exercise.muscle_group || 'Other';
    const matchesFilter = filter === 'All' || muscle.toLowerCase().includes(filter.toLowerCase());
    const matchesQuery = !lowered || `${exercise.name} ${muscle} ${exercise.equipment || ''}`.toLowerCase().includes(lowered);
    return matchesFilter && matchesQuery;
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
  stack: { gap: spacing.lg },
  controlCluster: { gap: spacing.sm },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  searchBox: { flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surfaceContainer },
  searchInput: { ...typography.body, color: colors.onSurface, flex: 1 },
  customButton: { height: 48, paddingHorizontal: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surfaceHigh, flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  customText: { ...typography.label, color: colors.primary },
  syncStrip: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm, paddingHorizontal: spacing.sm, paddingVertical: 7, borderRadius: radius.lg, backgroundColor: colors.surfaceLowest },
  inline: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  liveDot: { width: 6, height: 6, borderRadius: 6, backgroundColor: colors.primary },
  subtle: { ...typography.caption, color: colors.onSurfaceVariant },
  strong: { color: colors.onSurface },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  filterPill: { minHeight: 36, paddingHorizontal: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surfaceContainer, flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  filterPillActive: { backgroundColor: colors.primary },
  filterText: { ...typography.label, color: colors.onSurfaceVariant },
  filterTextActive: { color: colors.onPrimary },
  group: { gap: spacing.sm },
  groupHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  groupMarker: { width: 8, height: 16, borderRadius: 8, backgroundColor: colors.primary },
  groupTitle: { ...typography.title, color: colors.onSurface, textTransform: 'uppercase' },
  countBadge: { ...typography.label, color: colors.onSurfaceVariant, paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: 999, backgroundColor: colors.surfaceContainer },
  groupCards: { gap: spacing.sm },
  exerciseCard: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surfaceContainer },
  favorite: { width: 36, height: 36, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceHigh },
  flex: { flex: 1 },
  exerciseTitle: { ...typography.title, color: colors.onSurface, flexShrink: 1 },
  prBadge: { ...typography.label, color: colors.primary, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999, backgroundColor: 'rgba(158, 233, 57, 0.12)' },
  recordLabel: { ...typography.label, color: colors.outline, textTransform: 'uppercase', marginTop: spacing.sm },
  recordValue: { ...typography.metricSmall, color: colors.primary, marginTop: spacing.sm },
  addButton: { width: 44, height: 44, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceVariant },
  addButtonPrimary: { backgroundColor: colors.primaryContainer },
  archiveButton: { width: 36, height: 44, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255, 180, 171, 0.08)' },
  cardTitle: { ...typography.title, color: colors.onSurface },
  stateCard: { alignItems: 'center', gap: spacing.sm, padding: spacing.xl, borderRadius: radius.xl, backgroundColor: colors.surfaceContainer },
  toast: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surfaceBright },
  toastText: { ...typography.bodyStrong, color: colors.onSurface, flex: 1 },
  toastAction: { ...typography.label, color: colors.primary, textTransform: 'uppercase' },
  errorText: { ...typography.caption, color: colors.error },
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0, 0, 0, 0.62)' },
  modalScroll: { flexGrow: 1, justifyContent: 'flex-end' },
  modalSheet: { maxHeight: '85%', padding: spacing.lg, gap: spacing.md, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, backgroundColor: colors.surfaceContainer, borderWidth: 1, borderColor: colors.border },
  modalHeading: { flex: 1, gap: spacing.xs },
  closeButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: radius.lg, backgroundColor: colors.surfaceHigh },
  field: { minHeight: 48, borderRadius: radius.lg, paddingHorizontal: spacing.md, backgroundColor: colors.surfaceLow, color: colors.onSurface, ...typography.body },
  createButton: { height: 48, borderRadius: radius.lg, backgroundColor: colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  createButtonText: { ...typography.title, color: colors.onPrimary },
});
