import { MaterialIcons } from '@expo/vector-icons';
import { useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { colors, radius, spacing, typography } from '../constants/theme';

const MENU_WIDTH = 220;
const ITEM_HEIGHT = 48;

export function OverflowMenu({ options, accessibilityLabel = 'More options', style, disabled = false }) {
  const triggerRef = useRef(null);
  const [position, setPosition] = useState({ left: 8, top: 64 });
  const [visible, setVisible] = useState(false);
  const { width, height } = useWindowDimensions();
  const menuWidth = Math.min(MENU_WIDTH, width - spacing.lg);
  const menuHeight = options.length * ITEM_HEIGHT + spacing.sm;
  const isDisabled = Boolean(disabled);

  function openMenu() {
    const anchor = triggerRef.current;
    if (!anchor?.measureInWindow) {
      setPosition({ left: width - menuWidth - spacing.sm, top: spacing.xxl });
      setVisible(true);
      return;
    }

    anchor.measureInWindow((x, y, anchorWidth, anchorHeight) => {
      const left = Math.max(spacing.sm, Math.min(x + anchorWidth - menuWidth, width - menuWidth - spacing.sm));
      const below = y + anchorHeight + spacing.xs;
      const top = below + menuHeight <= height - spacing.sm
        ? below
        : Math.max(spacing.sm, y - menuHeight - spacing.xs);
      setPosition({ left, top });
      setVisible(true);
    });
  }

  return (
    <>
      <Pressable
        ref={triggerRef}
        style={({ pressed }) => [styles.trigger, pressed && !isDisabled && styles.triggerPressed, style]}
        android_ripple={isDisabled ? undefined : { color: 'rgba(232, 237, 243, 0.12)', borderless: true }}
        onPress={openMenu}
        disabled={isDisabled}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ expanded: visible }}
      >
        <MaterialIcons name="more-vert" size={20} color={colors.onSurfaceVariant} />
      </Pressable>
      <Modal transparent visible={visible} animationType="fade" onRequestClose={() => setVisible(false)}>
        <View style={styles.overlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setVisible(false)}
            accessibilityRole="button"
            accessibilityLabel="Close options"
          />
          <View style={[styles.menu, { left: position.left, top: position.top, width: menuWidth }]}>
            {options.map((option) => {
              const optionDisabled = Boolean(option.disabled);
              return (
                <Pressable
                  key={option.label}
                  style={[styles.menuItem, optionDisabled && styles.disabledItem]}
                  disabled={optionDisabled}
                  onPress={() => {
                    setVisible(false);
                    option.onPress();
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: optionDisabled }}
                >
                {option.icon ? (
                  <MaterialIcons
                    name={option.icon}
                    size={18}
                    color={option.destructive ? colors.error : colors.onSurfaceVariant}
                  />
                ) : null}
                <Text style={[styles.menuText, option.destructive && styles.destructiveText]}>
                  {option.label}
                </Text>
              </Pressable>
              );
            })}
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: {
    width: 44,
    height: 44,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceHigh,
  },
  triggerPressed: {
    opacity: 0.78,
  },
  overlay: { flex: 1 },
  menu: {
    position: 'absolute',
    paddingVertical: spacing.xs,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 12,
    elevation: 8,
  },
  menuItem: {
    minHeight: ITEM_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
  },
  menuText: { ...typography.bodyStrong, color: colors.onSurface, flex: 1 },
  destructiveText: { color: colors.error },
  disabledItem: { opacity: 0.5 },
});
