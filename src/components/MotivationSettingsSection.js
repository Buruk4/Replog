import { MaterialIcons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Button } from './Button';
import { colors, radius, spacing, typography } from '../constants/theme';
import {
  MOTIVATION_TRIGGER_TYPES,
  getMotivationHistory,
  getMotivationHistoryCount,
  getMotivationPreferences,
  updateMotivationPreferences,
} from '../services/motivationService';
import {
  MOTIVATION_TIME_SLOTS,
  formatTimeLabel,
  getCategoryLabel,
  getMotivationScheduleInfo,
  normalizeTimeString,
} from '../services/motivationPlanner';
import {
  MOTIVATION_SCHEDULE_HORIZON_DAYS,
  getMotivationNotificationStatus,
  requestMotivationNotificationPermission,
  syncMotivationNotifications,
  waitForMotivationNotificationSync,
} from '../services/notificationService';

const FREQUENCY_OPTIONS = [1, 2, 3];

export function MotivationSettingsSection({ refreshKey = 0 } = {}) {
  const [prefs, setPrefs] = useState(null);
  const [permission, setPermission] = useState(null);
  const [scheduledCount, setScheduledCount] = useState(0);
  const [history, setHistory] = useState([]);
  const [historyCount, setHistoryCount] = useState(0);
  const [timeDrafts, setTimeDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('');
  const [statusTone, setStatusTone] = useState('success');

  async function refreshNotificationDetails() {
    const [nextStatus, nextHistory, nextCount] = await Promise.all([
      getMotivationNotificationStatus(),
      getMotivationHistory({ limit: 3, pastOnly: true }),
      getMotivationHistoryCount({ pastOnly: true }),
    ]);
    setPermission(nextStatus.permission);
    setScheduledCount(nextStatus.scheduledCount);
    setHistory(nextHistory);
    setHistoryCount(nextCount);
    return nextStatus;
  }

  useEffect(() => {
    let mounted = true;

    async function load() {
      try {
        const [nextPrefs, nextStatus, nextHistory, nextCount] = await Promise.all([
          getMotivationPreferences(),
          getMotivationNotificationStatus(),
          getMotivationHistory({ limit: 3, pastOnly: true }),
          getMotivationHistoryCount({ pastOnly: true }),
        ]);
        if (!mounted) {
          return;
        }
        setPrefs(nextPrefs);
        setTimeDrafts(createTimeDrafts(nextPrefs));
        setPermission(nextStatus.permission);
        setScheduledCount(nextStatus.scheduledCount);
        setHistory(nextHistory);
        setHistoryCount(nextCount);
      } catch (error) {
        if (mounted) {
          setLoadError(error);
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    load();
    return () => {
      mounted = false;
    };
  }, [refreshKey]);

  useEffect(() => {
    let timer = null;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        return;
      }
      if (timer) {
        clearTimeout(timer);
      }
      timer = setTimeout(() => {
        waitForMotivationNotificationSync()
          .catch(() => {})
          .then(() => refreshNotificationDetails())
          .catch(() => {});
      }, 0);
    });
    return () => {
      if (timer) {
        clearTimeout(timer);
      }
      subscription.remove();
    };
  }, []);

  async function persistChanges(changes, options = {}) {
    if (saving) {
      return null;
    }

    setSaving(true);
    setStatus('');
    try {
      const saved = await updateMotivationPreferences(changes);

      if (options.reschedule === false) {
        setPrefs(saved);
        setStatus(options.successText || 'Motivation preference saved.');
        setStatusTone('success');
        return saved;
      }

      setPrefs(saved);
      const syncStatus = await syncMotivationNotifications({
        requestPermission: Boolean(options.requestPermission),
      });
      const details = await refreshNotificationDetails();
      const effectiveStatus = {
        ...syncStatus,
        permission: syncStatus.permission || details.permission,
        scheduledCount:
          typeof syncStatus.scheduledCount === 'number'
            ? syncStatus.scheduledCount
            : details.scheduledCount,
      };
      const { message, tone } = describeSyncStatus(saved, effectiveStatus);
      setStatus(message);
      setStatusTone(tone);
      return saved;
    } catch (error) {
      setStatus(error?.message || 'Could not save motivation settings.');
      setStatusTone('error');
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(field, value, options = {}) {
    await persistChanges({ [field]: value }, options);
  }

  async function handleFrequencyChange(value) {
    await persistChanges({ dailyFrequency: value });
  }

  function handleTimeDraftChange(field, value) {
    setTimeDrafts((current) => ({ ...current, [field]: value }));
  }

  async function handleTimeCommit(field) {
    if (!prefs || saving) {
      return;
    }

    const raw = timeDrafts[field] ?? prefs[field];
    const normalized = normalizeTimeString(raw);
    if (!normalized) {
      setTimeDrafts((current) => ({ ...current, [field]: prefs[field] }));
      setStatus('Use 24-hour time in HH:MM format, for example 07:00.');
      setStatusTone('error');
      return;
    }

    if (normalized === prefs[field]) {
      setTimeDrafts((current) => ({ ...current, [field]: normalized }));
      return;
    }

    const saved = await persistChanges({ [field]: normalized });
    setTimeDrafts((current) => ({
      ...current,
      [field]: saved ? saved[field] : prefs[field],
    }));
  }

  async function handlePermissionAction() {
    if (!permission?.supported || saving) {
      return;
    }

    if (permission.canAskAgain || permission.status === 'undetermined') {
      setSaving(true);
      setStatus('');
      try {
        const nextPermission = await requestMotivationNotificationPermission();
        setPermission(nextPermission);
        let syncStatus = null;
        if (prefs?.enabled) {
          syncStatus = await syncMotivationNotifications();
        }
        await refreshNotificationDetails();
        if (syncStatus) {
          const { message, tone } = describeSyncStatus(prefs, syncStatus);
          setStatus(message);
          setStatusTone(tone);
        } else {
          setStatus(
            nextPermission.granted
              ? 'Notifications are allowed. Turn on daily motivation to schedule reminders.'
              : 'Notification permission was not granted. RepLog still works normally.',
          );
          setStatusTone(nextPermission.granted ? 'success' : 'warning');
        }
      } catch (error) {
        setStatus(error?.message || 'Could not update notification permission.');
        setStatusTone('error');
      } finally {
        setSaving(false);
      }
      return;
    }

    try {
      await Linking.openSettings();
    } catch {
      setStatus('Open your device settings and allow notifications for RepLog.');
      setStatusTone('warning');
    }
  }

  async function handleRefreshSchedule() {
    if (!prefs || saving) {
      return;
    }

    setSaving(true);
    setStatus('');
    try {
      const syncStatus = await syncMotivationNotifications({
        requestPermission:
          prefs.enabled && !permission?.granted && Boolean(permission?.canAskAgain),
      });
      await refreshNotificationDetails();
      const { message, tone } = describeSyncStatus(prefs, syncStatus);
      setStatus(message);
      setStatusTone(tone);
    } catch (error) {
      setStatus(error?.message || 'Could not refresh the reminder schedule.');
      setStatusTone('error');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.loadingCard}>
        <ActivityIndicator color={colors.primary} />
        <Text style={styles.subtle}>Loading motivation settings</Text>
      </View>
    );
  }

  if (loadError || !prefs) {
    return (
      <View style={styles.loadingCard}>
        <Text style={styles.errorText}>
          Motivation settings unavailable: {loadError?.message || 'Unknown error'}
        </Text>
      </View>
    );
  }

  const scheduleInfo = getMotivationScheduleInfo(prefs);
  const permissionGranted = Boolean(permission?.granted);
  const permissionSupported = permission?.supported !== false;
  const canPromptPermission = Boolean(
    permission?.canAskAgain || permission?.status === 'undetermined',
  );
  const permissionTitle = !permissionSupported
    ? 'Local notifications are not available on web'
    : permissionGranted
      ? 'Notifications allowed on this device'
      : permission?.status === 'denied'
        ? 'Notifications blocked in system settings'
        : 'Notification permission needed';

  return (
    <View style={styles.wrap}>
      <SectionTitle icon="favorite-border" title="Motivation & Notifications" right="LOCAL" />

      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={styles.inlineStart}>
            <View style={styles.iconTile}>
              <MaterialIcons name="notifications-active" size={20} color={colors.primary} />
            </View>
            <View style={styles.flex}>
              <Text style={styles.cardTitle}>Daily Motivation</Text>
              <Text style={styles.subtle}>
                Gentle local reminders to make time for yourself. No account or internet needed.
              </Text>
            </View>
          </View>
          <ToggleSwitch
            value={prefs.enabled}
            onPress={() => handleToggle('enabled', !prefs.enabled, { requestPermission: !prefs.enabled })}
            disabled={saving}
            label="Daily motivational notifications"
          />
        </View>

        <View style={styles.divider} />

        <View style={styles.block}>
          <Text style={styles.blockLabel}>Daily frequency</Text>
          <View style={styles.segment}>
            {FREQUENCY_OPTIONS.map((option) => {
              const active = prefs.dailyFrequency === option;
              return (
                <Pressable
                  key={option}
                  style={[
                    styles.segmentButton,
                    active && styles.segmentButtonActive,
                    saving && styles.disabled,
                  ]}
                  onPress={() => handleFrequencyChange(option)}
                  disabled={saving}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active, disabled: saving }}
                  accessibilityLabel={`${option} ${option === 1 ? 'notification' : 'notifications'} per day`}
                >
                  <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                    {option} / day
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.subtle}>
            RepLog schedules up to {prefs.dailyFrequency} reminder
            {prefs.dailyFrequency === 1 ? '' : 's'} per day from your enabled time slots.
          </Text>
        </View>

        <View style={styles.divider} />

        <View style={styles.block}>
          <Text style={styles.blockLabel}>Notification times</Text>
          <Text style={styles.subtle}>
            Use 24-hour time (HH:MM). Turn a slot off or edit any time.
          </Text>
          <View style={styles.slotList}>
            {MOTIVATION_TIME_SLOTS.map((slot) => {
              const enabled = prefs[slot.enabledField];
              return (
                <View key={slot.key} style={styles.slotRow}>
                  <Pressable
                    style={styles.slotToggleArea}
                    onPress={() => handleToggle(slot.enabledField, !enabled)}
                    disabled={saving}
                    accessibilityRole="switch"
                    accessibilityState={{ checked: enabled, disabled: saving }}
                    accessibilityLabel={`${slot.label} notification`}
                  >
                    <View style={[styles.checkBox, enabled && styles.checkBoxActive]}>
                      {enabled ? (
                        <MaterialIcons name="check" size={14} color={colors.onPrimary} />
                      ) : null}
                    </View>
                    <View style={styles.flex}>
                      <Text style={styles.slotLabel}>{slot.label}</Text>
                      <Text style={styles.subtle}>
                        {enabled ? formatTimeLabel(prefs[slot.timeField]) : 'Off'}
                      </Text>
                    </View>
                  </Pressable>
                  <TextInput
                    style={styles.timeInput}
                    value={timeDrafts[slot.timeField] ?? prefs[slot.timeField]}
                    onChangeText={(value) => handleTimeDraftChange(slot.timeField, value)}
                    onEndEditing={() => handleTimeCommit(slot.timeField)}
                    editable={!saving}
                    maxLength={5}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="default"
                    placeholder="07:00"
                    placeholderTextColor={colors.outline}
                    accessibilityLabel={`${slot.label} reminder time in 24-hour HH:MM`}
                  />
                </View>
              );
            })}
          </View>
        </View>

        <View style={styles.divider} />

        <View style={styles.block}>
          <View style={styles.rowBetween}>
            <View style={styles.inlineStart}>
              <View style={styles.smallIcon}>
                <MaterialIcons name="bedtime" size={17} color={colors.secondary} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.rowTitle}>Quiet hours</Text>
                <Text style={styles.subtle}>
                  Skip reminders during this window. Overnight ranges are supported.
                </Text>
              </View>
            </View>
            <ToggleSwitch
              value={prefs.quietHoursEnabled}
              onPress={() =>
                handleToggle('quietHoursEnabled', !prefs.quietHoursEnabled)
              }
              disabled={saving}
              label="Quiet hours"
            />
          </View>
          {prefs.quietHoursEnabled ? (
            <View style={styles.quietRow}>
              <View style={styles.quietField}>
                <Text style={styles.subtle}>Start</Text>
                <TextInput
                  style={styles.timeInputWide}
                  value={timeDrafts.quietHoursStart ?? prefs.quietHoursStart}
                  onChangeText={(value) => handleTimeDraftChange('quietHoursStart', value)}
                  onEndEditing={() => handleTimeCommit('quietHoursStart')}
                  editable={!saving}
                  maxLength={5}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="22:00"
                  placeholderTextColor={colors.outline}
                  accessibilityLabel="Quiet hours start time in 24-hour HH:MM"
                />
              </View>
              <MaterialIcons name="arrow-forward" size={18} color={colors.outline} />
              <View style={styles.quietField}>
                <Text style={styles.subtle}>End</Text>
                <TextInput
                  style={styles.timeInputWide}
                  value={timeDrafts.quietHoursEnd ?? prefs.quietHoursEnd}
                  onChangeText={(value) => handleTimeDraftChange('quietHoursEnd', value)}
                  onEndEditing={() => handleTimeCommit('quietHoursEnd')}
                  editable={!saving}
                  maxLength={5}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="07:00"
                  placeholderTextColor={colors.outline}
                  accessibilityLabel="Quiet hours end time in 24-hour HH:MM"
                />
              </View>
            </View>
          ) : null}
        </View>

        <View style={styles.previewBox}>
          <View style={styles.inline}>
            <MaterialIcons name="schedule" size={16} color={colors.primary} />
            <Text style={styles.blockLabel}>Schedule preview</Text>
          </View>
          {!prefs.enabled ? (
            <Text style={styles.subtle}>Daily motivation is off. No reminders are scheduled.</Text>
          ) : scheduleInfo.scheduledSlots.length ? (
            <>
              <View style={styles.chipRow}>
                {scheduleInfo.scheduledSlots.map((slot) => (
                  <View key={slot.key} style={styles.slotChip}>
                    <Text style={styles.slotChipText}>
                      {slot.label} · {formatTimeLabel(slot.time)}
                    </Text>
                  </View>
                ))}
              </View>
              <Text style={styles.subtle}>
                {scheduledCount} reminder{scheduledCount === 1 ? '' : 's'} currently scheduled for
                the next {MOTIVATION_SCHEDULE_HORIZON_DAYS} days. Days with a saved workout are
                skipped automatically.
              </Text>
            </>
          ) : (
            <Text style={styles.subtle}>
              No reminder times are active. Enable a time outside quiet hours.
            </Text>
          )}
          {scheduleInfo.quietSkippedSlots.length ? (
            <Text style={styles.warningText}>
              Skipped by quiet hours ({scheduleInfo.quietWindowLabel}):{' '}
              {scheduleInfo.quietSkippedSlots
                .map((slot) => `${slot.label} ${formatTimeLabel(slot.time)}`)
                .join(', ')}
            </Text>
          ) : null}
          {scheduleInfo.frequencySkippedSlots.length ? (
            <Text style={styles.subtle}>
              Not scheduled at {prefs.dailyFrequency} per day:{' '}
              {scheduleInfo.frequencySkippedSlots
                .map((slot) => `${slot.label} ${formatTimeLabel(slot.time)}`)
                .join(', ')}
              .
            </Text>
          ) : null}
        </View>

        <View style={styles.permissionBox}>
          <View style={styles.rowBetween}>
            <View style={styles.inlineStart}>
              <MaterialIcons
                name={permissionGranted ? 'notifications-active' : 'notifications-off'}
                size={18}
                color={permissionGranted ? colors.primary : colors.onSurfaceVariant}
              />
              <View style={styles.flex}>
                <Text style={styles.rowTitle}>{permissionTitle}</Text>
                <Text style={styles.subtle}>
                  {permissionGranted
                    ? 'Delivery timing is managed by your device and may vary slightly.'
                    : 'RepLog keeps working normally if notifications are not allowed.'}
                </Text>
              </View>
            </View>
          </View>
          {permissionSupported && !permissionGranted ? (
            <Button
              variant="secondary"
              title={
                canPromptPermission
                  ? 'Allow notifications'
                  : Platform.OS === 'web'
                    ? 'Unavailable'
                    : 'Open system settings'
              }
              icon={canPromptPermission ? 'notifications' : 'settings'}
              onPress={handlePermissionAction}
              disabled={saving || !permissionSupported}
            />
          ) : null}
          <Button
            variant="ghost"
            title={saving ? 'Updating...' : 'Refresh schedule'}
            icon="refresh"
            onPress={handleRefreshSchedule}
            disabled={saving}
            textStyle={styles.refreshLabel}
          />
          {status ? (
            <Text
              style={[
                styles.statusText,
                statusTone === 'error'
                  ? styles.statusError
                  : statusTone === 'warning'
                    ? styles.statusWarning
                    : styles.statusSuccess,
              ]}
            >
              {status}
            </Text>
          ) : null}
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={styles.inlineStart}>
            <View style={styles.iconTileWarm}>
              <MaterialIcons name="celebration" size={20} color={colors.secondary} />
            </View>
            <View style={styles.flex}>
              <Text style={styles.cardTitle}>Workout Appreciation</Text>
              <Text style={styles.subtle}>
                Show a short appreciation message once after a workout is saved successfully.
              </Text>
            </View>
          </View>
          <ToggleSwitch
            value={prefs.appreciationEnabled}
            onPress={() =>
              handleToggle('appreciationEnabled', !prefs.appreciationEnabled, {
                reschedule: false,
                successText: prefs.appreciationEnabled
                  ? 'Workout appreciation turned off.'
                  : 'Workout appreciation turned on.',
              })
            }
            disabled={saving}
            label="Workout completion appreciation"
          />
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={styles.inlineStart}>
            <View style={styles.smallIcon}>
              <MaterialIcons name="history" size={17} color={colors.tertiary} />
            </View>
            <View style={styles.flex}>
              <Text style={styles.rowTitle}>Recent Encouragement</Text>
              <Text style={styles.subtle}>
                {historyCount
                  ? `${historyCount} message${historyCount === 1 ? '' : 's'} shared in local history.`
                  : 'Message history is stored only on this device.'}
              </Text>
            </View>
          </View>
        </View>
        {history.length ? (
          <View style={styles.historyList}>
            {history.map((entry, index) => (
              <View
                key={entry.id}
                style={[styles.historyRow, index === 0 && styles.historyRowFirst]}
              >
                <Text style={styles.historyText}>{entry.messageText}</Text>
                <Text style={styles.historyMeta}>
                  {getCategoryLabel(entry.category)} ·{' '}
                  {entry.triggerType === MOTIVATION_TRIGGER_TYPES.workoutCompletion
                    ? 'Workout saved'
                    : 'Reminder'}{' '}
                  · {formatHistoryDate(entry.shownAt)}
                </Text>
              </View>
            ))}
          </View>
        ) : (
          <Text style={styles.subtle}>
            Messages will appear here after a reminder is delivered or a workout is saved.
          </Text>
        )}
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

function ToggleSwitch({ value, onPress, disabled, label }) {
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

function createTimeDrafts(preferences) {
  return {
    morningTime: preferences.morningTime,
    afternoonTime: preferences.afternoonTime,
    eveningTime: preferences.eveningTime,
    quietHoursStart: preferences.quietHoursStart,
    quietHoursEnd: preferences.quietHoursEnd,
  };
}

function describeSyncStatus(preferences, syncStatus) {
  if (!preferences.enabled || syncStatus.status === 'disabled') {
    return {
      message: 'Daily motivation is off. No reminders are scheduled.',
      tone: 'success',
    };
  }

  if (syncStatus.status === 'unsupported') {
    return {
      message: 'Saved. Local notifications are not available on web.',
      tone: 'warning',
    };
  }

  if (syncStatus.status === 'permission_denied' || !syncStatus.permission?.granted) {
    return {
      message:
        'Saved. Notification permission is off, so no reminders are scheduled. RepLog still works normally.',
      tone: 'warning',
    };
  }

  if (syncStatus.status === 'no_slots') {
    return {
      message: 'Saved. Enable at least one time outside quiet hours to schedule reminders.',
      tone: 'warning',
    };
  }

  if (syncStatus.status === 'error' && !syncStatus.scheduledCount) {
    return {
      message: `Saved, but reminders could not be scheduled: ${syncStatus.error || 'unknown error'}`,
      tone: 'error',
    };
  }

  if (syncStatus.status === 'partial') {
    return {
      message: `Saved. ${syncStatus.scheduledCount} reminders scheduled; some reminders could not be scheduled.`,
      tone: 'warning',
    };
  }

  if (syncStatus.status === 'no_upcoming') {
    return {
      message: 'Saved. No upcoming reminder times remain today; reminders will start tomorrow.',
      tone: 'success',
    };
  }

  if (syncStatus.scheduledCount > 0) {
    const skippedNote = syncStatus.skippedQuietSlots?.length
      ? ' Times inside quiet hours are skipped.'
      : '';
    return {
      message: `Saved. ${syncStatus.scheduledCount} reminders scheduled over the next ${MOTIVATION_SCHEDULE_HORIZON_DAYS} days.${skippedNote}`,
      tone: 'success',
    };
  }

  return { message: 'Motivation settings saved.', tone: 'success' };
}

function formatHistoryDate(iso) {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) {
    return '';
  }
  const now = new Date();
  const time = date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  if (date.toDateString() === now.toDateString()) {
    return `Today, ${time}`;
  }
  return `${date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}, ${time}`;
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.lg },
  sectionTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  kicker: { ...typography.label, color: colors.onSurfaceVariant, textTransform: 'uppercase' },
  inline: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  inlineStart: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, flex: 1 },
  flex: { flex: 1 },
  card: {
    padding: spacing.md,
    borderRadius: radius.xl,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.md,
  },
  loadingCard: {
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.xl,
    borderRadius: radius.xl,
    backgroundColor: colors.surfaceContainer,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  cardTitle: { ...typography.title, color: colors.onSurface },
  rowTitle: { ...typography.label, color: colors.onSurface, fontSize: 13, lineHeight: 18 },
  subtle: { ...typography.caption, color: colors.onSurfaceVariant },
  errorText: { ...typography.caption, color: colors.error, textAlign: 'center' },
  warningText: { ...typography.caption, color: colors.secondary },
  iconTile: {
    width: 40,
    height: 40,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(181, 239, 104, 0.12)',
  },
  iconTileWarm: {
    width: 40,
    height: 40,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 185, 95, 0.12)',
  },
  smallIcon: {
    width: 32,
    height: 32,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceLow,
  },
  divider: { height: 1, backgroundColor: colors.border },
  block: { gap: spacing.sm },
  blockLabel: { ...typography.label, color: colors.onSurface, textTransform: 'uppercase' },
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
  slotList: { gap: spacing.sm },
  slotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    padding: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceLow,
  },
  slotToggleArea: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 44,
  },
  checkBox: {
    width: 24,
    height: 24,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceHigh,
  },
  checkBoxActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  slotLabel: { ...typography.label, color: colors.onSurface },
  timeInput: {
    width: 74,
    minHeight: 42,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.surfaceHigh,
    color: colors.onSurface,
    textAlign: 'center',
    ...typography.label,
  },
  timeInputWide: {
    width: 92,
    minHeight: 42,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.surfaceHigh,
    color: colors.onSurface,
    textAlign: 'center',
    ...typography.label,
  },
  quietRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceLow,
  },
  quietField: { flex: 1, gap: 4 },
  previewBox: {
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceLow,
    gap: spacing.sm,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  slotChip: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radius.md,
    backgroundColor: 'rgba(181, 239, 104, 0.12)',
  },
  slotChipText: { ...typography.label, color: colors.primary, fontSize: 11, lineHeight: 15 },
  permissionBox: {
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceHigh,
    gap: spacing.sm,
  },
  refreshLabel: { ...typography.label, fontSize: 11, lineHeight: 15 },
  statusText: { ...typography.caption },
  statusSuccess: { color: colors.primary },
  statusWarning: { color: colors.secondary },
  statusError: { color: colors.error },
  historyList: { gap: 0 },
  historyRow: {
    gap: 4,
    paddingTop: spacing.sm,
    marginTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  historyRowFirst: { borderTopWidth: 0, marginTop: 0, paddingTop: 0 },
  historyText: { ...typography.body, color: colors.onSurface },
  historyMeta: { ...typography.caption, color: colors.onSurfaceVariant },
  toggle: {
    width: 46,
    height: 26,
    borderRadius: 999,
    padding: 3,
    backgroundColor: colors.surfaceVariant,
    borderWidth: 1,
    borderColor: colors.border,
  },
  toggleActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  toggleKnob: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.onSurfaceVariant,
  },
  toggleKnobActive: {
    backgroundColor: colors.onPrimary,
    transform: [{ translateX: 20 }],
  },
  disabled: { opacity: 0.5 },
});
