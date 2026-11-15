import { MaterialIcons } from '@expo/vector-icons';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../constants/theme';

const tabs = [
  { key: 'home', label: 'Home', icon: 'fitness-center' },
  { key: 'history', label: 'History', icon: 'history' },
  { key: 'progress', label: 'Progress', icon: 'show-chart' },
  { key: 'templates', label: 'Plans', icon: 'assignment' },
  { key: 'exercises', label: 'Exercises', icon: 'local-fire-department' },
];

const labels = {
  home: 'Home',
  workout: 'Workout',
  history: 'History',
  progress: 'Progress',
  templates: 'Templates',
  exercises: 'Exercises',
  settings: 'Settings',
};

export function AppShell({ activeTab, onChangeTab, onOpenSettings, children }) {
  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <View style={styles.brandDot} />
            <Text style={styles.brand}>REPLOG</Text>
            <Text style={styles.divider}>/</Text>
            <Text style={styles.section}>{labels[activeTab] || 'Home'}</Text>
          </View>
          <Pressable
            style={styles.iconButton}
            onPress={onOpenSettings}
            accessibilityRole="button"
            accessibilityLabel="Settings"
          >
            <MaterialIcons name="settings" size={20} color={colors.onSurfaceVariant} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>

        <View style={styles.tabBar}>
          {tabs.map((tab) => {
            const active = activeTab === tab.key;

            return (
              <Pressable
                key={tab.key}
                style={styles.tab}
                onPress={() => onChangeTab(tab.key)}
                accessibilityRole="button"
                accessibilityLabel={tab.label}
              >
                <MaterialIcons
                  name={tab.icon}
                  size={22}
                  color={active ? colors.primary : colors.onSurfaceVariant}
                />
                <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{tab.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  header: {
    height: 56,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  brandDot: {
    width: 10,
    height: 10,
    borderRadius: 10,
    backgroundColor: colors.primary,
  },
  brand: {
    ...typography.brand,
    color: colors.onSurface,
  },
  divider: {
    ...typography.label,
    color: colors.outlineVariant,
  },
  section: {
    ...typography.title,
    color: colors.onSurfaceVariant,
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceContainer,
  },
  content: {
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
    padding: spacing.lg,
    paddingBottom: 96,
    gap: spacing.lg,
  },
  tabBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    minHeight: 68,
    paddingHorizontal: spacing.sm,
    paddingBottom: spacing.sm,
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surfaceLowest,
  },
  tab: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  tabLabel: {
    ...typography.label,
    fontSize: 10,
    color: colors.onSurfaceVariant,
    textAlign: 'center',
  },
  tabLabelActive: {
    color: colors.primary,
  },
});
