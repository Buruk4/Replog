import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, AppState, StyleSheet, Text, View } from 'react-native';
import { AppShell } from './src/components/AppShell';
import { UnitProvider } from './src/context/UnitContext';
import { colors, typography } from './src/constants/theme';
import { initializeDatabase } from './src/db/database';
import { ActiveWorkoutScreen } from './src/screens/ActiveWorkoutScreen';
import { ExerciseLibraryScreen } from './src/screens/ExerciseLibraryScreen';
import { HistoryScreen } from './src/screens/HistoryScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { ProgressScreen } from './src/screens/ProgressScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { TemplatesScreen } from './src/screens/TemplatesScreen';
import { syncMotivationNotifications } from './src/services/notificationService';

export default function App() {
  const [activeTab, setActiveTab] = useState('home');
  const [dbState, setDbState] = useState({ status: 'loading', error: null });

  useEffect(() => {
    let mounted = true;

    initializeDatabase()
      .then(() => {
        if (mounted) {
          setDbState({ status: 'ready', error: null });
        }
      })
      .catch((error) => {
        if (mounted) {
          setDbState({ status: 'error', error });
        }
      });

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (dbState.status !== 'ready') {
      return undefined;
    }

    let previousState = AppState.currentState;
    syncMotivationNotifications().catch(() => {});
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && previousState !== 'active') {
        syncMotivationNotifications().catch(() => {});
      }
      previousState = nextState;
    });

    return () => {
      subscription.remove();
    };
  }, [dbState.status]);

  const screen = useMemo(() => {
    if (activeTab === 'workout') {
      return <ActiveWorkoutScreen onBack={() => setActiveTab('home')} />;
    }

    if (activeTab === 'history') {
      return <HistoryScreen />;
    }

    if (activeTab === 'progress') {
      return <ProgressScreen onStartWorkout={() => setActiveTab('workout')} />;
    }

    if (activeTab === 'templates') {
      return <TemplatesScreen onStartWorkout={() => setActiveTab('workout')} />;
    }

    if (activeTab === 'exercises') {
      return <ExerciseLibraryScreen />;
    }

    if (activeTab === 'settings') {
      return <SettingsScreen />;
    }

    return (
      <HomeScreen
        onStartWorkout={() => setActiveTab('workout')}
        onOpenHistory={() => setActiveTab('history')}
      />
    );
  }, [activeTab]);

  if (dbState.status === 'loading') {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.primary} />
        <Text style={styles.loadingText}>Preparing local workout store</Text>
        <StatusBar style="light" />
      </View>
    );
  }

  if (dbState.status === 'error') {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorTitle}>Local storage unavailable</Text>
        <Text style={styles.errorBody}>
          RepLog could not initialize its SQLite database. Restart Expo and try again.
        </Text>
        <Text style={styles.errorDetail}>{dbState.error?.message}</Text>
        <StatusBar style="light" />
      </View>
    );
  }

  return (
    <UnitProvider>
      <AppShell
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        onOpenSettings={() => setActiveTab('settings')}
        onBack={() => setActiveTab('home')}
      >
        {screen}
      </AppShell>
      <StatusBar style="light" />
    </UnitProvider>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  loadingText: {
    ...typography.body,
    color: colors.onSurfaceVariant,
    marginTop: 12,
  },
  errorTitle: {
    ...typography.headline,
    color: colors.error,
    marginBottom: 8,
    textAlign: 'center',
  },
  errorBody: {
    ...typography.body,
    color: colors.onSurface,
    textAlign: 'center',
    marginBottom: 12,
  },
  errorDetail: {
    ...typography.caption,
    color: colors.outline,
    textAlign: 'center',
  },
});
