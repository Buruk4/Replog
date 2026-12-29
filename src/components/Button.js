import { MaterialIcons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text } from 'react-native';
import { colors, radius, spacing, typography } from '../constants/theme';

export function Button({
  variant = 'primary',
  title,
  icon,
  iconColor: iconColorOverride,
  iconPosition = 'start',
  iconSize = 18,
  accessibilityLabel,
  disabled = false,
  style,
  textStyle,
  onPress,
}) {
  const defaultIconColor = variant === 'primary'
    ? colors.onPrimary
    : variant === 'danger'
      ? colors.error
      : variant === 'icon'
        ? colors.onSurfaceVariant
        : colors.primary;
  const iconColor = iconColorOverride || defaultIconColor;
  const isDisabled = Boolean(disabled);
  const rippleColor = variant === 'primary'
    ? 'rgba(22, 37, 11, 0.16)'
    : 'rgba(232, 237, 243, 0.10)';

  return (
    <Pressable
      style={({ pressed }) => [
        styles.button,
        styles[variant],
        pressed && !isDisabled && styles.pressed,
        isDisabled && styles.disabled,
        style,
      ]}
      android_ripple={isDisabled ? undefined : { color: rippleColor, borderless: variant === 'icon' }}
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      accessibilityState={{ disabled: isDisabled }}
    >
      {icon && iconPosition === 'start' ? (
        <MaterialIcons name={icon} size={iconSize} color={iconColor} />
      ) : null}
      {title ? <Text style={[styles.label, styles[`${variant}Label`], textStyle]}>{title}</Text> : null}
      {icon && iconPosition === 'end' ? (
        <MaterialIcons name={icon} size={iconSize} color={iconColor} />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    overflow: 'hidden',
  },
  primary: {
    backgroundColor: colors.primary,
  },
  secondary: {
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    backgroundColor: colors.surfaceContainer,
  },
  tonal: {
    backgroundColor: colors.surfaceHigh,
    borderWidth: 1,
    borderColor: colors.border,
  },
  ghost: {
    backgroundColor: 'transparent',
  },
  danger: {
    backgroundColor: colors.errorTint,
    borderWidth: 1,
    borderColor: 'rgba(255, 180, 171, 0.24)',
  },
  icon: {
    width: 44,
    height: 44,
    minHeight: 44,
    paddingHorizontal: 0,
    backgroundColor: colors.surfaceHigh,
  },
  label: {
    ...typography.bodyStrong,
  },
  primaryLabel: {
    color: colors.onPrimary,
  },
  secondaryLabel: {
    color: colors.onSurface,
  },
  tonalLabel: {
    color: colors.onSurface,
  },
  ghostLabel: {
    color: colors.primary,
  },
  dangerLabel: {
    color: colors.error,
  },
  pressed: {
    opacity: 0.84,
    transform: [{ scale: 0.985 }],
  },
  disabled: {
    opacity: 0.48,
  },
});
