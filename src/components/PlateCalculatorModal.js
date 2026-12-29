import { MaterialIcons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius, spacing, typography } from '../constants/theme';
import { useWeightUnit } from '../context/UnitContext';
import { formatNumber, getAvailablePlates, getBarWeight, getWeightStep } from '../utils/units';
import { Button } from './Button';

function calculatePlates(targetWeight, barWeight, plates) {
  const numericTarget = Number(targetWeight || 0);
  if (!Number.isFinite(numericTarget) || numericTarget <= barWeight) {
    return { perSide: [], exact: numericTarget === barWeight, remainder: 0 };
  }

  let remainingPerSide = (numericTarget - barWeight) / 2;
  const perSide = [];

  for (const plate of plates) {
    const count = Math.floor((remainingPerSide + 1e-6) / plate);
    if (count > 0) {
      perSide.push({ weight: plate, count });
      remainingPerSide = Math.round((remainingPerSide - count * plate) * 1000) / 1000;
    }
  }

  return {
    perSide,
    exact: remainingPerSide < 0.01,
    remainder: remainingPerSide * 2,
  };
}

export function PlateCalculatorModal({ visible, initialWeight = '', onClose }) {
  const { unit } = useWeightUnit();
  const insets = useSafeAreaInsets();
  const barWeight = getBarWeight(unit);
  const plates = getAvailablePlates(unit);
  const step = getWeightStep(unit);
  const [targetInput, setTargetInput] = useState(
    initialWeight ? String(initialWeight) : String(barWeight * 3),
  );

  useEffect(() => {
    if (visible) {
      setTargetInput(initialWeight && Number(initialWeight) > 0 ? String(initialWeight) : String(barWeight * 3));
    }
  }, [barWeight, initialWeight, visible]);

  const result = useMemo(
    () => calculatePlates(targetInput, barWeight, plates),
    [barWeight, plates, targetInput],
  );

  function bumpTarget(delta) {
    const current = Number(targetInput || 0);
    const next = Math.max(barWeight, Math.round((current + delta) * 10) / 10);
    setTargetInput(formatNumber(next));
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close plate calculator"
        />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
          <View style={styles.header}>
            <View style={styles.flex}>
              <Text style={styles.kicker}>BARBELL UTILITY</Text>
              <Text style={styles.title}>Plate Calculator</Text>
            </View>
            <Button
              variant="icon"
              icon="close"
              onPress={onClose}
              accessibilityLabel="Close plate calculator"
            />
          </View>

          <View style={styles.inputRow}>
            <Button
              variant="tonal"
              title={`-${step}`}
              onPress={() => bumpTarget(-step)}
              style={styles.bumpBtn}
            />
            <View style={styles.inputWrap}>
              <TextInput
                style={styles.input}
                value={targetInput}
                onChangeText={setTargetInput}
                keyboardType="decimal-pad"
                placeholder={String(barWeight)}
                placeholderTextColor={colors.outline}
                accessibilityLabel={`Target weight in ${unit}`}
              />
              <Text style={styles.unitLabel}>{unit.toUpperCase()}</Text>
            </View>
            <Button
              variant="tonal"
              title={`+${step}`}
              onPress={() => bumpTarget(step)}
              style={styles.bumpBtn}
            />
          </View>

          <Text style={styles.barNote}>
            Standard {barWeight} {unit} bar · Load per side:
          </Text>

          <View style={styles.resultBox}>
            {Number(targetInput || 0) <= barWeight ? (
              <Text style={styles.emptyText}>
                Bar only ({barWeight} {unit}) — no plates needed.
              </Text>
            ) : result.perSide.length === 0 ? (
              <Text style={styles.emptyText}>Enter a weight above {barWeight} {unit}.</Text>
            ) : (
              <View style={styles.plateList}>
                {result.perSide.map((item) => (
                  <View key={item.weight} style={styles.plateChip}>
                    <Text style={styles.plateWeight}>{formatNumber(item.weight)} {unit}</Text>
                    <Text style={styles.plateCount}>× {item.count}</Text>
                  </View>
                ))}
              </View>
            )}
            {!result.exact && result.remainder > 0.01 ? (
              <View style={styles.remainderRow}>
                <MaterialIcons name="info-outline" size={14} color={colors.secondary} />
                <Text style={styles.remainderText}>
                  {formatNumber(result.remainder)} {unit} short of target with standard plates.
                </Text>
              </View>
            ) : null}
          </View>

          <Button title="Done" onPress={onClose} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: colors.scrim,
  },
  sheet: {
    padding: spacing.lg,
    gap: spacing.md,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.border,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  flex: { flex: 1 },
  kicker: { ...typography.kicker, color: colors.primary },
  title: { ...typography.headline, color: colors.onSurface, marginTop: 2 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  bumpBtn: {
    minWidth: 64,
    paddingHorizontal: spacing.md,
  },
  inputWrap: {
    flex: 1,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceLow,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  input: {
    ...typography.metric,
    fontSize: 22,
    lineHeight: 28,
    color: colors.onSurface,
    textAlign: 'center',
    minWidth: 64,
  },
  unitLabel: {
    ...typography.label,
    color: colors.onSurfaceVariant,
  },
  barNote: {
    ...typography.caption,
    color: colors.onSurfaceVariant,
  },
  resultBox: {
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceLow,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
  },
  emptyText: {
    ...typography.body,
    color: colors.onSurfaceVariant,
    textAlign: 'center',
  },
  plateList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  plateChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.primaryTint,
    borderWidth: 1,
    borderColor: 'rgba(181, 239, 104, 0.28)',
  },
  plateWeight: {
    ...typography.metricSmall,
    color: colors.primary,
  },
  plateCount: {
    ...typography.label,
    color: colors.onSurface,
  },
  remainderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  remainderText: {
    ...typography.caption,
    color: colors.secondary,
  },
});
