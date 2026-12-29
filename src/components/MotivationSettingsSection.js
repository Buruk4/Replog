import { MaterialIcons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../constants/theme';
import {
  getMotivationPreferences,
  updateMotivationPreferences,
} from '../services/motivationService';
import {
  getMotivationNotificationStatus,
  requestMotivationNotificationPermission,
  syncMotivationNotifications,
} from '../services/notificationService';
import { Button } from './Button';
import { SectionHeader, ToggleSwitch } from './ScreenPrimitives';

export function MotivationSettingsSection({ refreshKey = 0 } = {}) {
  const [prefs, setPrefs] = useState(null);
  const [permission, setPermission] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('');

  useEffect(() => {
    let mounted = true;
    Promise.all([getMotivationPreferences(), getMotivationNotificationStatus()])
      .then(([nextPrefs, nextStatus]) => {
        if (!mounted) {
          return;
        }
        setPrefs(nextPrefs);
        setPermission(nextStatus.permission);
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) {
          setLoading(false);
        }
      });
    return () => {
      mounted = false;
    };
  }, [refreshKey]);

  async function handleToggleReminders() {
    if (!prefs || saving) {
      return;
    }
    setSaving(true);
    setStatus('');
    try {
      const nextEnabled = !prefs.enabled;
      const saved = await updateMotivationPreferences({ enabled: nextEnabled });
      setPrefs(saved);
      const syncStatus = await syncMotivationNotifications({
        requestPermission: nextEnabled,
      });
      if (syncStatus.permission) {
        setPermission(syncStatus.permission);
      }
      if (!nextEnabled) {
        setStatus('Workout reminders turned off.');
      } else if (!syncStatus.permission?.granted && syncStatus.status !== 'unsupported') {
        setStatus('Allow notifications in system settings to receive reminders.');
      } else {
        setStatus('Workout reminders enabled.');
      }
    } catch (error) {
      setStatus(error?.message || 'Could not update reminders.');
    } finally {
      setSaving(false);
    }
  }

  async function handlePermissionAction() {
    if (!permission?.supported || saving) {
      return;
    }
    if (permission.canAskAgain || permission.status === 'undetermined') {
      setSaving(true);
      try {
        const nextPermission = await requestMotivationNotificationPermission();
        setPermission(nextPermission);
        if (prefs?.enabled && nextPermission.granted) {
          await syncMotivationNotifications();
          setStatus('Notifications enabled.');
        }
      } finally {
        setSaving(false);
      }
      return;
    }
    Linking.openSettings().catch(() => {});
  }

  if (loading || !prefs) {
    return (
      <View style={styles.loadingCard}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  const permissionSupported = permission?.supported !== false;
  const permissionGranted = Boolean(permission?.granted);

  return (
    <View style={styles.wrap}>
      <SectionHeader icon="notifications-none" title="Reminders" />
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={styles.flex}>
            <Text style={styles.cardTitle}>Workout Reminders</Text>
            <Text style={styles.subtle}>
              Local reminders on days you haven't logged a session yet.
            </Text>
          </View>
          <ToggleSwitch
            value={prefs.enabled}
            onPress={handleToggleReminders}
            disabled={saving}
            label="Workout reminders"
          />
        </View>

        {permissionSupported && !permissionGranted && prefs.enabled ? (
          <Button
            variant="secondary"
            title={
              permission?.canAskAgain || permission?.status === 'undetermined'
                ? 'Allow notifications'
                : Platform.OS === 'web'
                  ? 'Unavailable'
                  : 'Open system settings'
            }
            icon="notifications"
            onPress={handlePermissionAction}
            disabled={saving}
          />
        ) : null}

        {status ? (
          <View style={styles.statusRow}>
            <MaterialIcons name="info-outline" size={14} color={colors.primary} />
            <Text style={styles.statusText}>{status}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  loadingCard: {
    alignItems: 'center',
    padding: spacing.lg,
    borderRadius: radius.xl,
    backgroundColor: colors.surfaceContainer,
  },
  card: {
    padding: spacing.md,
    borderRadius: radius.xl,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.md,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  flex: { flex: 1 },
  cardTitle: { ...typography.title, color: colors.onSurface },
  subtle: { ...typography.caption, color: colors.onSurfaceVariant, marginTop: 2 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  statusText: { ...typography.caption, color: colors.primary, flex: 1 },
});
