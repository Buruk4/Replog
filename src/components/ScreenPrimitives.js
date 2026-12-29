import { MaterialIcons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, radius, spacing, typography } from '../constants/theme';

export function SectionHeader({ icon, title, right }) {
  return (
    <View style={styles.sectionHeader}>
      <View style={styles.inline}>
        {icon ? <MaterialIcons name={icon} size={17} color={colors.primary} /> : null}
        <Text style={styles.kicker}>{title}</Text>
      </View>
      {right ? <Text style={styles.subtle}>{right}</Text> : null}
    </View>
  );
}

export function StateCard({ icon = 'info-outline', title, body, loading = false, error = false, action = null }) {
  return (
    <View style={styles.stateCard}>
      {loading ? (
        <ActivityIndicator color={colors.primary} />
      ) : (
        <View style={[styles.stateIcon, error && styles.stateIconError]}>
          <MaterialIcons
            name={error ? 'error-outline' : icon}
            size={22}
            color={error ? colors.error : colors.primary}
          />
        </View>
      )}
      {title ? <Text style={[styles.stateTitle, error && styles.stateTitleError]}>{title}</Text> : null}
      {body ? <Text style={styles.stateBody}>{body}</Text> : null}
      {action}
    </View>
  );
}

export function SearchBar({ value, onChangeText, placeholder = 'Search', clearLabel = 'Clear search' }) {
  return (
    <View style={styles.searchBox}>
      <MaterialIcons name="search" size={18} color={colors.outline} />
      <TextInput
        style={styles.searchInput}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.outline}
        returnKeyType="search"
      />
      {value ? (
        <Pressable
          style={styles.searchClear}
          onPress={() => onChangeText('')}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={clearLabel}
        >
          <MaterialIcons name="close" size={16} color={colors.onSurfaceVariant} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function ToastBanner({ message, tone = 'success' }) {
  if (!message) {
    return null;
  }

  const icon = tone === 'error' ? 'error-outline' : tone === 'info' ? 'info-outline' : 'check-circle';
  const iconColor = tone === 'error' ? colors.error : colors.primary;

  return (
    <View style={[styles.toast, tone === 'error' && styles.toastError]} accessibilityLiveRegion="polite">
      <MaterialIcons name={icon} size={18} color={iconColor} />
      <Text style={styles.toastText}>{message}</Text>
    </View>
  );
}

export function ToggleSwitch({ value, onPress, disabled = false, label }) {
  return (
    <Pressable
      style={[styles.toggle, value && styles.toggleActive, disabled && styles.disabled]}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: Boolean(value), disabled: Boolean(disabled) }}
      hitSlop={8}
    >
      <View style={[styles.toggleKnob, value && styles.toggleKnobActive]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sectionHeader: {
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
  kicker: {
    ...typography.kicker,
    color: colors.onSurfaceVariant,
  },
  subtle: {
    ...typography.caption,
    color: colors.onSurfaceVariant,
  },
  stateCard: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: spacing.xl,
    borderRadius: radius.xl,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.border,
  },
  stateIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryTint,
  },
  stateIconError: {
    backgroundColor: colors.errorTint,
  },
  stateTitle: {
    ...typography.title,
    color: colors.onSurface,
    textAlign: 'center',
  },
  stateTitleError: {
    color: colors.error,
  },
  stateBody: {
    ...typography.caption,
    color: colors.onSurfaceVariant,
    textAlign: 'center',
  },
  searchBox: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceLow,
    borderWidth: 1,
    borderColor: colors.border,
  },
  searchInput: {
    ...typography.body,
    color: colors.onSurface,
    flex: 1,
    minHeight: 42,
    paddingVertical: 0,
  },
  searchClear: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceHigh,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  toastError: {
    borderColor: 'rgba(255, 180, 171, 0.28)',
  },
  toastText: {
    ...typography.bodyStrong,
    color: colors.onSurface,
    flex: 1,
  },
  toggle: {
    width: 48,
    height: 28,
    borderRadius: 999,
    padding: 3,
    backgroundColor: colors.surfaceVariant,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
  },
  toggleActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  toggleKnob: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.onSurfaceVariant,
  },
  toggleKnobActive: {
    backgroundColor: colors.onPrimary,
    transform: [{ translateX: 20 }],
  },
  disabled: {
    opacity: 0.48,
  },
});
