import { MaterialIcons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button } from '../components/Button';
import { MotivationSettingsSection } from '../components/MotivationSettingsSection';
import { colors, radius, spacing, typography } from '../constants/theme';
import { setDefaultRestSeconds, setWeightUnitPreference } from '../db/database';
import { exportBackupFile, importBackupPayload, selectBackupFile } from '../services/backupService';
import { syncMotivationNotifications } from '../services/notificationService';
import { getSettingsSummary } from '../services/workoutService';

export function SettingsScreen() {
  const [summary, setSummary] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [unit, setUnit] = useState('kg');
  const [restSeconds, setRestSeconds] = useState('90');
  const [status, setStatus] = useState('');
  const [statusIsError, setStatusIsError] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [motivationRefreshKey, setMotivationRefreshKey] = useState(0);

  useEffect(() => {
    let mounted = true;
    getSettingsSummary()
      .then((nextSummary) => {
        if (mounted) {
          setSummary(nextSummary);
          setUnit(nextSummary.unit);
          setRestSeconds(String(nextSummary.defaultRestSeconds || 90));
        }
      })
      .catch((error) => mounted && setLoadError(error));
    return () => {
      mounted = false;
    };
  }, []);

  async function handleSetUnit(nextUnit) {
    try {
      const saved = await setWeightUnitPreference(nextUnit);
      setUnit(saved);
      setStatus('');
      setStatusIsError(false);
    } catch (error) {
      setStatus(error.message);
    }
  }

  async function handleSaveRestSeconds() {
    try {
      const saved = await setDefaultRestSeconds(restSeconds);
      setRestSeconds(String(saved));
      setStatus('Default rest interval saved');
      setStatusIsError(false);
      setTimeout(() => setStatus(''), 2000);
    } catch (error) {
      setStatus(error.message);
    }
  }

  async function handleExportBackup() {
    setExporting(true);
    setStatus('');
    setStatusIsError(false);
    try {
      const result = await exportBackupFile();
      setStatus(`Backup exported: ${result.filename}`);
      if (Platform.OS !== 'web') {
        Alert.alert('Backup exported', `Choose a destination for ${result.filename} in the share sheet.`);
      }
    } catch (error) {
      setStatus(error?.message || 'Backup export failed.');
      setStatusIsError(true);
    } finally {
      setExporting(false);
    }
  }

  async function handleImportBackup() {
    setImporting(true);
    setStatus('');
    setStatusIsError(false);
    try {
      const selected = await selectBackupFile();
      if (!selected) {
        return;
      }
      const confirmed = Platform.OS === 'web'
        ? window.confirm(`Import ${selected.filename}? This will replace all RepLog data on this device.`)
        : await new Promise((resolve) => {
          Alert.alert(
            'Replace local data?',
            `Import ${selected.filename} and replace all RepLog data on this device?`,
            [
              { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
              { text: 'Import', style: 'destructive', onPress: () => resolve(true) },
            ],
            { cancelable: true, onDismiss: () => resolve(false) },
          );
        });
      if (!confirmed) {
        return;
      }

      const counts = await importBackupPayload(selected.payload);
      await syncMotivationNotifications().catch(() => {});
      setMotivationRefreshKey((value) => value + 1);
      setSummary(await getSettingsSummary());
      setStatus(`Backup imported: ${counts.workout_sessions} workouts restored`);
    } catch (error) {
      setStatus(error?.message || 'Backup import failed.');
      setStatusIsError(true);
    } finally {
      setImporting(false);
    }
  }

  if (!summary) {
    return (
      <View style={styles.stateCard}>
        {loadError ? null : <ActivityIndicator color={colors.primary} />}
        <Text style={loadError ? styles.errorText : styles.subtle}>
          {loadError ? `Settings unavailable: ${loadError.message}` : 'Loading settings'}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.stack}>
      <View style={styles.offlineBanner}>
        <View style={styles.iconTile}>
          <MaterialIcons name="wifi-off" size={20} color={colors.primary} />
        </View>
        <View style={styles.flex}>
          <View style={styles.inline}>
            <View style={styles.liveDot} />
            <Text style={styles.bannerTitle}>100% Offline Mode</Text>
          </View>
          <Text style={styles.subtle}>Zero network telemetry. Device-only SQLite store.</Text>
        </View>
        <Text style={styles.localOnly}>Local Only</Text>
      </View>

      <SectionTitle icon="fitness-center" title="Training Preferences" />
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={styles.flex}>
            <Text style={styles.cardTitle}>Default Weight Unit</Text>
            <Text style={styles.subtle}>Workout records stay stored in kilograms.</Text>
          </View>
          <MaterialIcons name="scale" size={22} color={colors.primary} />
        </View>
        <View style={styles.segment}>
          {['kg', 'lb'].map((option) => (
            <Pressable
              key={option}
              style={[styles.segmentButton, unit === option && styles.segmentButtonActive]}
              onPress={() => handleSetUnit(option)}
            >
              <Text style={[styles.segmentText, unit === option && styles.segmentTextActive]}>{option.toUpperCase()}</Text>
            </Pressable>
          ))}
        </View>
        <SettingRow label="Default Plate Bar Weight" value={unit === 'kg' ? '20 kg' : '45 lb'} />
        <View style={styles.settingRow}>
          <Text style={styles.subtle}>Default Rest Interval</Text>
          <View style={styles.restControl}>
            <TextInput
              style={styles.restInput}
              value={restSeconds}
              onChangeText={setRestSeconds}
              onEndEditing={handleSaveRestSeconds}
              keyboardType="number-pad"
              placeholderTextColor={colors.outline}
            />
            <Text style={styles.settingValue}>sec</Text>
          </View>
        </View>
        <SettingRow label="Smallest Increment Step" value={unit === 'kg' ? '1.25 kg' : '2.5 lb'} />
      </View>

      <MotivationSettingsSection refreshKey={motivationRefreshKey} />

      <SectionTitle icon="palette" title="Appearance & Display" />
      <View style={styles.card}>
        <View style={styles.segment}>
          <View style={[styles.segmentButton, styles.segmentButtonActive]}>
            <Text style={styles.segmentTextActive}>Dark</Text>
          </View>
          <View style={styles.segmentButton}>
            <Text style={styles.segmentText}>Light</Text>
          </View>
          <View style={styles.segmentButton}>
            <Text style={styles.segmentText}>System</Text>
          </View>
        </View>
        <ToggleRow label="High Contrast Mode" value="Off" />
        <ToggleRow label="Keep Screen Awake" value="On" active />
      </View>

      <SectionTitle icon="storage" title="Data & Local Storage" right="SQLITE" />
      <View style={styles.card}>
        <View style={styles.storageCard}>
          <View style={styles.iconTile}>
            <MaterialIcons name="storage" size={20} color={colors.primary} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.cardTitle}>Local SQLite Storage</Text>
            <Text style={styles.subtle}>{summary.counts.completed_sets || 0} completed sets cached</Text>
          </View>
          <Text style={styles.readyBadge}>Ready</Text>
        </View>
        <SettingRow label="Database" value={summary.database} />
        <SettingRow label="Exercises" value={String(summary.counts.exercise_count || 0)} />
        <SettingRow label="Finished Workouts" value={String(summary.counts.finished_workouts || 0)} />
        <SettingRow label="Active Workouts" value={String(summary.counts.active_workouts || 0)} />
        <SettingRow label="Completed Sets" value={String(summary.counts.completed_sets || 0)} />
        <Button
          title={exporting ? 'Preparing backup...' : 'Export JSON backup'}
          icon="ios-share"
          onPress={handleExportBackup}
          disabled={exporting || importing}
          style={styles.exportButton}
        />
        <Button
          title={importing ? 'Restoring backup...' : 'Import JSON backup'}
          icon="download"
          onPress={handleImportBackup}
          disabled={exporting || importing}
          style={styles.exportButton}
        />
        {status ? <Text style={statusIsError ? styles.errorText : styles.statusText}>{status}</Text> : null}
      </View>

      <SectionTitle icon="info" title="About RepLog" />
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={styles.inline}>
            <View style={styles.logoTile}>
              <Text style={styles.logoText}>R</Text>
            </View>
            <View>
              <Text style={styles.cardTitle}>RepLog Client</Text>
              <Text style={styles.subtle}>v1.0.0 MVP</Text>
            </View>
          </View>
          <Text style={styles.readyBadge}>Stable</Text>
        </View>
        <Text style={styles.subtle}>
          Built with React Native and Expo for offline personal strength tracking. No accounts, no remote analytics.
        </Text>
      </View>
    </View>
  );
}

function SectionTitle({ icon, title, right }) {
  return (
    <View style={styles.sectionTitle}>
      <View style={styles.inline}>
        <MaterialIcons name={icon} size={18} color={colors.primary} />
        <Text style={styles.kicker}>{title}</Text>
      </View>
      {right ? <Text style={styles.subtle}>{right}</Text> : null}
    </View>
  );
}

function SettingRow({ label, value }) {
  return (
    <View style={styles.settingRow}>
      <Text style={styles.subtle}>{label}</Text>
      <Text style={styles.settingValue}>{value}</Text>
    </View>
  );
}

function ToggleRow({ label, value, active }) {
  return (
    <View style={styles.settingRow}>
      <Text style={styles.subtle}>{label}</Text>
      <View style={[styles.toggle, active && styles.toggleActive]}>
        <View style={[styles.toggleKnob, active && styles.toggleKnobActive]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.lg },
  kicker: { ...typography.label, color: colors.onSurfaceVariant, textTransform: 'uppercase' },
  inline: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.xl,
    backgroundColor: colors.surfaceContainer,
  },
  iconTile: {
    width: 40,
    height: 40,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceHigh,
  },
  liveDot: { width: 8, height: 8, borderRadius: 8, backgroundColor: colors.primary },
  bannerTitle: { ...typography.label, color: colors.onSurface, textTransform: 'uppercase' },
  localOnly: { ...typography.label, color: colors.primary, paddingHorizontal: spacing.sm, paddingVertical: 5, borderRadius: radius.sm, backgroundColor: colors.surfaceHigh, textTransform: 'uppercase' },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  card: {
    padding: spacing.md,
    borderRadius: radius.xl,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.md,
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  flex: { flex: 1 },
  cardTitle: { ...typography.title, color: colors.onSurface },
  subtle: { ...typography.caption, color: colors.onSurfaceVariant },
  segment: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceLow,
  },
  segmentButton: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentButtonActive: { backgroundColor: colors.primary },
  segmentText: { ...typography.label, color: colors.onSurfaceVariant },
  segmentTextActive: { color: colors.onPrimary },
  storageCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceLow,
  },
  readyBadge: { ...typography.label, color: colors.primary, paddingHorizontal: spacing.sm, paddingVertical: 5, borderRadius: radius.sm, backgroundColor: colors.surfaceHigh, textTransform: 'uppercase' },
  settingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  settingValue: { ...typography.label, color: colors.onSurface },
  restControl: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  restInput: { width: 72, minHeight: 36, borderRadius: radius.md, paddingHorizontal: spacing.sm, backgroundColor: colors.surfaceLow, color: colors.onSurface, textAlign: 'center', ...typography.label },
  exportButton: { width: '100%' },
  statusText: { ...typography.caption, color: colors.primary },
  errorText: { ...typography.caption, color: colors.error, textAlign: 'center' },
  toggle: {
    width: 44,
    height: 24,
    borderRadius: 999,
    padding: 2,
    backgroundColor: colors.surfaceVariant,
  },
  toggleActive: { backgroundColor: colors.primary },
  toggleKnob: {
    width: 20,
    height: 20,
    borderRadius: 20,
    backgroundColor: colors.onSurfaceVariant,
  },
  toggleKnobActive: {
    marginLeft: 20,
    backgroundColor: colors.onPrimary,
  },
  logoTile: {
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  logoText: { ...typography.title, color: colors.onPrimary },
  stateCard: {
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.xl,
    borderRadius: radius.xl,
    backgroundColor: colors.surfaceContainer,
  },
});
