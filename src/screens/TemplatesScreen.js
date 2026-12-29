import { MaterialIcons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import {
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../components/Button';
import { SearchBar, StateCard, ToastBanner } from '../components/ScreenPrimitives';
import { colors, radius, spacing, typography } from '../constants/theme';
import {
  deleteWorkoutTemplate,
  listAllExercises,
  listWorkoutTemplates,
  saveTemplate,
  startWorkoutFromTemplate,
} from '../services/workoutService';

export function TemplatesScreen({ onStartWorkout }) {
  const [templates, setTemplates] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [toast, setToast] = useState('');
  const [toastTone, setToastTone] = useState('info');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState(null);

  useEffect(() => {
    let mounted = true;
    listWorkoutTemplates()
      .then((rows) => mounted && setTemplates(rows))
      .catch((error) => mounted && setLoadError(error));
    return () => {
      mounted = false;
    };
  }, []);

  async function refreshTemplates() {
    setTemplates(await listWorkoutTemplates());
  }

  function showToast(message, tone = 'info', duration = 2200) {
    setToast(message);
    setToastTone(tone);
    setTimeout(() => setToast(''), duration);
  }

  async function handleStart(template) {
    try {
      await startWorkoutFromTemplate(template.id);
      onStartWorkout();
    } catch (error) {
      showToast(error.message, 'error', 2600);
    }
  }

  function handleOpenCreate() {
    setEditingTemplate(null);
    setEditorOpen(true);
  }

  function handleOpenEdit(template) {
    setEditingTemplate(template);
    setEditorOpen(true);
  }

  function handleDelete(template) {
    Alert.alert(
      'Delete template?',
      `${template.name} will be removed. Past workouts created from it will not change.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteWorkoutTemplate(template.id);
              await refreshTemplates();
              showToast('Template deleted', 'success');
            } catch (error) {
              showToast(error.message, 'error', 2600);
            }
          },
        },
      ],
    );
  }

  if (!templates) {
    return (
      <StateCard
        loading={!loadError}
        error={Boolean(loadError)}
        icon="assignment"
        title={loadError ? 'Templates unavailable' : 'Loading templates'}
        body={loadError ? loadError.message : 'Reading saved workout templates.'}
      />
    );
  }

  return (
    <View style={styles.stack}>
      <View style={styles.headerRow}>
        <View style={styles.flex}>
          <Text style={styles.kicker}>Routine Builder</Text>
          <Text style={styles.heading}>Workout Templates</Text>
        </View>
        <Button
          variant="tonal"
          title="New"
          icon="add"
          iconSize={18}
          onPress={handleOpenCreate}
          style={styles.newButton}
        />
      </View>

      <ToastBanner message={toast} tone={toastTone} />

      {!templates.length ? (
        <StateCard
          icon="assignment"
          title="No templates yet"
          body="Create a custom workout routine or save a finished workout from History."
          action={
            <Button
              title="Create template"
              icon="add"
              onPress={handleOpenCreate}
              style={styles.emptyCreateBtn}
            />
          }
        />
      ) : (
        templates.map((template) => (
          <View key={template.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <View style={styles.flex}>
                <Text style={styles.cardTitle}>{template.name}</Text>
                <Text style={styles.subtle}>
                  {template.exercise_count || 0}{' '}
                  {template.exercise_count === 1 ? 'exercise' : 'exercises'} planned
                </Text>
              </View>
            </View>

            <View style={styles.exerciseList}>
              {template.exercises.slice(0, 5).map((exercise) => (
                <View key={exercise.id} style={styles.exerciseRow}>
                  <Text style={styles.exerciseName} numberOfLines={1}>{exercise.name}</Text>
                  <Text style={styles.subtle}>
                    {exercise.planned_sets} sets{exercise.target_reps ? ` × ${exercise.target_reps}` : ''}
                  </Text>
                </View>
              ))}
              {template.exercises.length > 5 ? (
                <Text style={styles.moreText}>+{template.exercises.length - 5} more</Text>
              ) : null}
            </View>

            <View style={styles.actions}>
              <Button
                variant="primary"
                title="Start workout"
                icon="play-arrow"
                onPress={() => handleStart(template)}
                style={styles.startButton}
              />
              <Button
                variant="tonal"
                icon="edit"
                onPress={() => handleOpenEdit(template)}
                accessibilityLabel={`Edit ${template.name}`}
                style={styles.actionIconBtn}
              />
              <Button
                variant="danger"
                icon="delete-outline"
                onPress={() => handleDelete(template)}
                accessibilityLabel={`Delete ${template.name}`}
                style={styles.actionIconBtn}
              />
            </View>
          </View>
        ))
      )}

      <TemplateEditorModal
        visible={editorOpen}
        template={editingTemplate}
        onClose={() => setEditorOpen(false)}
        onSaved={async () => {
          setEditorOpen(false);
          await refreshTemplates();
          showToast(editingTemplate ? 'Template updated' : 'Template created', 'success');
        }}
      />
    </View>
  );
}

function TemplateEditorModal({ visible, template, onClose, onSaved }) {
  const insets = useSafeAreaInsets();
  const [name, setName] = useState('');
  const [items, setItems] = useState([]);
  const [allExercises, setAllExercises] = useState([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) {
      return;
    }
    setError('');
    setPickerOpen(false);
    setSearch('');
    setName(template?.name || '');
    setItems(
      (template?.exercises || []).map((ex) => ({
        key: `${ex.exercise_id}-${Math.random()}`,
        exerciseId: ex.exercise_id,
        name: ex.name,
        muscleGroup: ex.muscle_group,
        plannedSets: Number(ex.planned_sets || 3),
        targetReps: ex.target_reps || '8-10',
      })),
    );
    listAllExercises()
      .then((rows) => setAllExercises(rows))
      .catch(() => {});
  }, [template, visible]);

  function addExercise(exercise) {
    setItems((prev) => [
      ...prev,
      {
        key: `${exercise.id}-${Date.now()}-${Math.random()}`,
        exerciseId: exercise.id,
        name: exercise.name,
        muscleGroup: exercise.muscle_group,
        plannedSets: 3,
        targetReps: exercise.tracking_mode === 'timed' ? '45s' : '8-10',
      },
    ]);
    setPickerOpen(false);
    setSearch('');
  }

  function updateItem(key, patch) {
    setItems((prev) => prev.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  }

  function removeItem(key) {
    setItems((prev) => prev.filter((item) => item.key !== key));
  }

  function moveItem(index, delta) {
    setItems((prev) => {
      const nextIndex = index + delta;
      if (nextIndex < 0 || nextIndex >= prev.length) {
        return prev;
      }
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(nextIndex, 0, moved);
      return copy;
    });
  }

  async function handleSave() {
    setSaving(true);
    setError('');
    try {
      await saveTemplate({
        id: template?.id || null,
        name,
        exercises: items.map((item) => ({
          exerciseId: item.exerciseId,
          plannedSets: item.plannedSets,
          targetReps: item.targetReps,
        })),
      });
      await onSaved();
    } catch (err) {
      setError(err?.message || 'Could not save template.');
    } finally {
      setSaving(false);
    }
  }

  const filteredExercises = allExercises.filter((ex) => {
    const q = search.trim().toLowerCase();
    return !q || `${ex.name} ${ex.muscle_group || ''}`.toLowerCase().includes(q);
  });

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={() => !saving && onClose()}>
      <KeyboardAvoidingView
        style={styles.modalOverlay}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={[styles.modalSheet, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
          <View style={styles.rowBetween}>
            <View style={styles.flex}>
              <Text style={styles.kicker}>{template ? 'EDIT ROUTINE' : 'NEW ROUTINE'}</Text>
              <Text style={styles.modalTitle}>{template ? 'Edit Template' : 'Create Template'}</Text>
            </View>
            <Button
              variant="icon"
              icon="close"
              onPress={onClose}
              disabled={saving}
              accessibilityLabel="Close template editor"
            />
          </View>

          {pickerOpen ? (
            <>
              <SearchBar
                value={search}
                onChangeText={setSearch}
                placeholder="Search exercises to add..."
              />
              <ScrollView style={styles.pickerList} keyboardShouldPersistTaps="handled">
                {filteredExercises.map((ex) => (
                  <Pressable
                    key={ex.id}
                    style={styles.pickerRow}
                    onPress={() => addExercise(ex)}
                  >
                    <View style={styles.flex}>
                      <Text style={styles.exerciseName}>{ex.name}</Text>
                      <Text style={styles.subtle}>{ex.muscle_group}</Text>
                    </View>
                    <MaterialIcons name="add" size={20} color={colors.primary} />
                  </Pressable>
                ))}
              </ScrollView>
              <Button variant="secondary" title="Back to template" onPress={() => setPickerOpen(false)} />
            </>
          ) : (
            <>
              <TextInput
                style={styles.nameInput}
                value={name}
                onChangeText={setName}
                placeholder="Template name (e.g. Upper Body)"
                placeholderTextColor={colors.outline}
              />

              <ScrollView style={styles.editorList} contentContainerStyle={styles.editorListContent} keyboardShouldPersistTaps="handled">
                {items.length === 0 ? (
                  <Text style={styles.emptyEditorText}>No exercises added yet.</Text>
                ) : (
                  items.map((item, index) => (
                    <View key={item.key} style={styles.editorRow}>
                      <View style={styles.rowBetween}>
                        <Text style={styles.exerciseName} numberOfLines={1}>{item.name}</Text>
                        <View style={styles.reorderRow}>
                          <Pressable onPress={() => moveItem(index, -1)} hitSlop={6} disabled={index === 0}>
                            <MaterialIcons name="keyboard-arrow-up" size={20} color={index === 0 ? colors.outlineVariant : colors.onSurfaceVariant} />
                          </Pressable>
                          <Pressable onPress={() => moveItem(index, 1)} hitSlop={6} disabled={index === items.length - 1}>
                            <MaterialIcons name="keyboard-arrow-down" size={20} color={index === items.length - 1 ? colors.outlineVariant : colors.onSurfaceVariant} />
                          </Pressable>
                          <Pressable onPress={() => removeItem(item.key)} hitSlop={6}>
                            <MaterialIcons name="close" size={18} color={colors.error} />
                          </Pressable>
                        </View>
                      </View>
                      <View style={styles.editorControls}>
                        <View style={styles.setStepper}>
                          <Pressable
                            style={styles.stepperBtn}
                            onPress={() => updateItem(item.key, { plannedSets: Math.max(1, item.plannedSets - 1) })}
                          >
                            <MaterialIcons name="remove" size={16} color={colors.onSurface} />
                          </Pressable>
                          <Text style={styles.stepperValue}>{item.plannedSets} sets</Text>
                          <Pressable
                            style={styles.stepperBtn}
                            onPress={() => updateItem(item.key, { plannedSets: Math.min(20, item.plannedSets + 1) })}
                          >
                            <MaterialIcons name="add" size={16} color={colors.onSurface} />
                          </Pressable>
                        </View>
                        <TextInput
                          style={styles.repsInput}
                          value={item.targetReps}
                          onChangeText={(targetReps) => updateItem(item.key, { targetReps })}
                          placeholder="Target reps"
                          placeholderTextColor={colors.outline}
                        />
                      </View>
                    </View>
                  ))
                )}
              </ScrollView>

              <Button
                variant="tonal"
                title="Add exercise"
                icon="add"
                onPress={() => setPickerOpen(true)}
              />

              {error ? <Text style={styles.errorText}>{error}</Text> : null}

              <View style={styles.modalActions}>
                <Button variant="secondary" title="Cancel" onPress={onClose} disabled={saving} style={styles.modalActionBtn} />
                <Button title={saving ? 'Saving...' : 'Save template'} onPress={handleSave} disabled={saving} style={styles.modalActionBtn} />
              </View>
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.lg },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  kicker: { ...typography.kicker, color: colors.onSurfaceVariant },
  heading: { ...typography.headlineLarge, color: colors.onSurface, marginTop: 4 },
  newButton: { minHeight: 42, paddingHorizontal: spacing.md },
  emptyCreateBtn: { marginTop: spacing.xs },
  card: {
    padding: spacing.md,
    borderRadius: radius.xl,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.md,
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  flex: { flex: 1, minWidth: 0 },
  cardTitle: { ...typography.title, color: colors.onSurface },
  subtle: { ...typography.caption, color: colors.onSurfaceVariant },
  exerciseList: {
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceLow,
  },
  exerciseRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md },
  exerciseName: { ...typography.bodyStrong, color: colors.onSurface, flex: 1 },
  moreText: { ...typography.labelSmall, color: colors.outline },
  actions: { flexDirection: 'row', gap: spacing.sm },
  startButton: { flex: 1 },
  actionIconBtn: { width: 48, minHeight: 48, paddingHorizontal: 0 },
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.scrim },
  modalSheet: {
    maxHeight: '88%',
    padding: spacing.lg,
    gap: spacing.md,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modalTitle: { ...typography.headline, color: colors.onSurface, marginTop: 2 },
  nameInput: {
    minHeight: 46,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surfaceLow,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.onSurface,
    ...typography.bodyStrong,
  },
  editorList: { maxHeight: 280 },
  editorListContent: { gap: spacing.sm },
  emptyEditorText: { ...typography.body, color: colors.onSurfaceVariant, textAlign: 'center', paddingVertical: spacing.lg },
  editorRow: {
    padding: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceLow,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
  },
  reorderRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  editorControls: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  setStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.surfaceHigh,
    borderRadius: radius.md,
    padding: 4,
  },
  stepperBtn: {
    width: 30,
    height: 30,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceContainer,
  },
  stepperValue: { ...typography.label, color: colors.onSurface, minWidth: 52, textAlign: 'center' },
  repsInput: {
    flex: 1,
    minHeight: 38,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.surfaceHigh,
    color: colors.onSurface,
    ...typography.label,
  },
  pickerList: { maxHeight: 300 },
  pickerRow: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  errorText: { ...typography.caption, color: colors.error },
  modalActions: { flexDirection: 'row', gap: spacing.sm },
  modalActionBtn: { flex: 1 },
});
