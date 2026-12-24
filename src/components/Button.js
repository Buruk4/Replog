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
    : variant === 'icon'
      ? colors.onSurfaceVariant
      : colors.primary;
  const iconColor = iconColorOverride || defaultIconColor;
  const isDisabled = Boolean(disabled);

  return (
    <Pressable
      style={[styles.button, styles[variant], isDisabled && styles.disabled, style]}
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
  },
  primary: {
    backgroundColor: colors.primary,
  },
  secondary: {
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    backgroundColor: colors.surfaceContainer,
  },
  ghost: {
    backgroundColor: 'transparent',
  },
  icon: {
    width: 48,
    height: 48,
    minHeight: 48,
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
  ghostLabel: {
    color: colors.primary,
  },
  disabled: {
    opacity: 0.5,
  },
});
