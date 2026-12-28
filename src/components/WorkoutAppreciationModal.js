import { MaterialIcons } from '@expo/vector-icons';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius, spacing, typography } from '../constants/theme';
import { Button } from './Button';

export function WorkoutAppreciationModal({ visible, appreciation, onClose }) {
  const insets = useSafeAreaInsets();

  if (!visible || !appreciation?.message) {
    return null;
  }

  const summary = appreciation.summary;
  const stats = [];

  if (summary?.exerciseCount > 0) {
    stats.push({
      key: 'exercises',
      icon: 'fitness-center',
      label: summary.exerciseCount === 1 ? 'Exercise' : 'Exercises',
      value: String(summary.exerciseCount),
    });
  }
  if (summary?.completedSets > 0) {
    stats.push({
      key: 'sets',
      icon: 'done-all',
      label: summary.completedSets === 1 ? 'Set completed' : 'Sets completed',
      value: String(summary.completedSets),
    });
  }
  if (summary?.durationLabel) {
    stats.push({
      key: 'duration',
      icon: 'timer',
      label: 'Session time',
      value: summary.durationLabel,
    });
  }
  if (summary?.prCount > 0) {
    stats.push({
      key: 'prs',
      icon: 'emoji-events',
      label: summary.prCount === 1 ? 'Personal record' : 'Personal records',
      value: String(summary.prCount),
    });
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close workout appreciation"
        />
        <View style={styles.sheet}>
          <View style={styles.accentLine} />
          <ScrollView
            style={styles.sheetScroll}
            contentContainerStyle={[
              styles.sheetContent,
              {
                paddingTop: Math.max(insets.top, 20),
                paddingBottom: Math.max(insets.bottom, 20),
              },
            ]}
            showsVerticalScrollIndicator={false}
            bounces={false}
          >
            <View style={styles.headerRow}>
              <View style={styles.iconTile}>
                <MaterialIcons name="celebration" size={22} color={colors.primary} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.kicker}>WORKOUT SAVED</Text>
                <Text style={styles.title}>A moment for your effort</Text>
              </View>
              <Button
                variant="icon"
                icon="close"
                iconSize={18}
                onPress={onClose}
                accessibilityLabel="Close workout appreciation"
                style={styles.closeButton}
              />
            </View>

            <View style={styles.messageCard}>
              <MaterialIcons name="format-quote" size={26} color={colors.primary} />
              <Text style={styles.messageText}>{appreciation.message.text}</Text>
              <View style={styles.categoryBadge}>
                <MaterialIcons name="favorite" size={12} color={colors.primary} />
                <Text style={styles.categoryText}>Appreciation</Text>
              </View>
            </View>

            {stats.length ? (
              <View style={styles.summaryBlock}>
                <Text style={styles.summaryLabel}>THIS SESSION</Text>
                <View style={styles.statsGrid}>
                  {stats.map((stat) => (
                    <View key={stat.key} style={styles.statTile}>
                      <MaterialIcons name={stat.icon} size={16} color={colors.onSurfaceVariant} />
                      <Text style={styles.statValue}>{stat.value}</Text>
                      <Text style={styles.statCaption}>{stat.label}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            <Text style={styles.footnote}>
              Saved locally to your workout history. Keep going at your own pace.
            </Text>
            <Button title="Continue" icon="check" onPress={onClose} style={styles.continueButton} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.68)',
  },
  sheet: {
    maxHeight: '92%',
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  sheetScroll: {
    flexShrink: 1,
  },
  sheetContent: {
    paddingHorizontal: spacing.lg,
    gap: spacing.lg,
  },
  accentLine: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 4,
    backgroundColor: colors.primary,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  flex: { flex: 1 },
  iconTile: {
    width: 44,
    height: 44,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(181, 239, 104, 0.12)',
  },
  closeButton: {
    width: 40,
    height: 40,
    minHeight: 40,
    backgroundColor: colors.surfaceHigh,
  },
  kicker: {
    ...typography.label,
    color: colors.primary,
    textTransform: 'uppercase',
  },
  title: {
    ...typography.title,
    color: colors.onSurface,
    marginTop: 2,
  },
  messageCard: {
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radius.xl,
    backgroundColor: colors.surfaceLow,
    borderWidth: 1,
    borderColor: colors.border,
  },
  messageText: {
    ...typography.headline,
    color: colors.onSurfaceStrong,
    textAlign: 'center',
    lineHeight: 30,
  },
  categoryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.sm,
    backgroundColor: 'rgba(181, 239, 104, 0.12)',
  },
  categoryText: {
    ...typography.label,
    fontSize: 10,
    color: colors.primary,
    textTransform: 'uppercase',
  },
  summaryBlock: {
    gap: spacing.sm,
  },
  summaryLabel: {
    ...typography.label,
    color: colors.onSurfaceVariant,
    textTransform: 'uppercase',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  statTile: {
    flexGrow: 1,
    flexBasis: '45%',
    minWidth: 120,
    gap: 4,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceLow,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statValue: {
    ...typography.metricSmall,
    color: colors.onSurfaceStrong,
    fontSize: 18,
    lineHeight: 24,
  },
  statCaption: {
    ...typography.caption,
    color: colors.onSurfaceVariant,
  },
  footnote: {
    ...typography.caption,
    color: colors.onSurfaceVariant,
    textAlign: 'center',
  },
  continueButton: {
    width: '100%',
  },
});
