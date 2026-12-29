import { MaterialIcons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { Button } from "./Button";
import { colors, radius, spacing, typography } from "../constants/theme";
import { getActiveWorkoutBanner } from "../services/workoutService";

const tabs = [
  { key: "home", label: "Home", icon: "fitness-center" },
  { key: "history", label: "History", icon: "history" },
  { key: "progress", label: "Progress", icon: "show-chart" },
  { key: "templates", label: "Plans", icon: "assignment" },
  { key: "exercises", label: "Exercises", icon: "local-fire-department" },
];

const labels = {
  home: "Home",
  workout: "Workout",
  history: "History",
  progress: "Progress",
  templates: "Templates",
  exercises: "Exercises",
  settings: "Settings",
};

export function AppShell({
  activeTab,
  onChangeTab,
  onOpenSettings,
  onBack,
  children,
}) {
  const scrollRef = useRef(null);
  const scrollOffsetRef = useRef(0);
  const scrollTimerRef = useRef(null);
  const focusedInputRef = useRef(null);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [activeWorkout, setActiveWorkout] = useState(null);
  const [tick, setTick] = useState(0);

  const showBack = activeTab === "settings" || activeTab === "workout";
  const showSettingsButton = activeTab !== "settings";

  useEffect(() => {
    scrollRef.current?.scrollTo?.({ y: 0, animated: false });
    scrollOffsetRef.current = 0;
    if (activeTab !== "workout") {
      getActiveWorkoutBanner()
        .then((banner) => setActiveWorkout(banner))
        .catch(() => setActiveWorkout(null));
    } else {
      setActiveWorkout(null);
    }
  }, [activeTab]);

  useEffect(() => {
    if (!activeWorkout || activeTab === "workout") {
      return undefined;
    }
    const id = setInterval(() => setTick((v) => v + 1), 1000);
    return () => clearInterval(id);
  }, [activeTab, activeWorkout]);

  useEffect(() => {
    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    let focusPoll = null;

    const scrollToFocusedInput = () => {
      const focusedInput = TextInput.State?.currentlyFocusedInput?.();
      const scrollView = scrollRef.current;
      if (!focusedInput || !scrollView) {
        return;
      }
      if (
        typeof scrollView.measureInWindow !== "function" ||
        typeof focusedInput.measureInWindow !== "function"
      ) {
        return;
      }
      scrollView.measureInWindow((sx, sy, sw, sh) => {
        if (!sh) {
          return;
        }
        focusedInput.measureInWindow((ix, iy, iw, ih) => {
          if (!ih) {
            return;
          }
          const topLimit = sy + 16;
          const bottomLimit = sy + sh - 24;
          let delta = 0;
          if (iy + ih > bottomLimit) {
            delta = iy + ih - bottomLimit;
          } else if (iy < topLimit) {
            delta = iy - topLimit;
          }
          if (delta !== 0) {
            scrollView.scrollTo({
              y: Math.max(0, scrollOffsetRef.current + delta),
              animated: true,
            });
          }
        });
      });
    };

    const clearTimers = () => {
      if (scrollTimerRef.current) {
        clearTimeout(scrollTimerRef.current);
        scrollTimerRef.current = null;
      }
      if (focusPoll) {
        clearInterval(focusPoll);
        focusPoll = null;
      }
    };

    const showSubscription = Keyboard.addListener(showEvent, () => {
      setKeyboardVisible(true);
      focusedInputRef.current =
        TextInput.State?.currentlyFocusedInput?.() || null;
      clearTimers();
      scrollTimerRef.current = setTimeout(scrollToFocusedInput, 320);
      focusPoll = setInterval(() => {
        const focusedInput = TextInput.State?.currentlyFocusedInput?.() || null;
        if (focusedInput && focusedInput !== focusedInputRef.current) {
          focusedInputRef.current = focusedInput;
          scrollToFocusedInput();
        }
      }, 300);
    });

    const hideSubscription = Keyboard.addListener(hideEvent, () => {
      setKeyboardVisible(false);
      focusedInputRef.current = null;
      clearTimers();
    });

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
      clearTimers();
    };
  }, []);

  return (
    <SafeAreaProvider>
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <SafeAreaView style={styles.safeArea}>
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              {showBack ? (
                <Button
                  variant="icon"
                  icon="arrow-back"
                  iconSize={20}
                  onPress={onBack || (() => onChangeTab("home"))}
                  accessibilityLabel="Back to home"
                  style={styles.iconButton}
                />
              ) : null}
              <Text style={styles.title}>{labels[activeTab] || "Home"}</Text>
            </View>
            {showSettingsButton ? (
              <Button
                variant="icon"
                icon="settings"
                iconSize={20}
                onPress={onOpenSettings}
                accessibilityLabel="Settings"
                style={styles.iconButton}
              />
            ) : (
              <View style={styles.headerSpacer} />
            )}
          </View>

          <ScrollView
            ref={scrollRef}
            style={styles.scroll}
            contentContainerStyle={[
              styles.content,
              activeWorkout &&
                activeTab !== "workout" &&
                styles.contentWithMiniBar,
            ]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="always"
            keyboardDismissMode="none"
            scrollEventThrottle={32}
            onScroll={(event) => {
              scrollOffsetRef.current = event.nativeEvent.contentOffset.y;
            }}
          >
            {children}
          </ScrollView>

          {!keyboardVisible && activeWorkout && activeTab !== "workout" ? (
            <Pressable
              style={({ pressed }) => [
                styles.miniBar,
                pressed && styles.tabPressed,
              ]}
              onPress={() => onChangeTab("workout")}
              accessibilityRole="button"
              accessibilityLabel="Resume active workout"
            >
              <View style={styles.miniBarLeft}>
                <View style={styles.miniBarDot} />
                <Text style={styles.miniBarTitle}>Workout in progress</Text>
                <Text style={styles.miniBarTime}>
                  {formatBannerElapsed(activeWorkout.started_at, tick)}
                </Text>
              </View>
              <View style={styles.miniBarAction}>
                <Text style={styles.miniBarResume}>Resume</Text>
                <MaterialIcons
                  name="chevron-right"
                  size={18}
                  color={colors.primary}
                />
              </View>
            </Pressable>
          ) : null}

          {!keyboardVisible ? (
            <View style={styles.tabBar}>
              {tabs.map((tab) => {
                const active = activeTab === tab.key;

                return (
                  <Pressable
                    key={tab.key}
                    style={({ pressed }) => [
                      styles.tab,
                      pressed && styles.tabPressed,
                    ]}
                    android_ripple={{
                      color: "rgba(181, 239, 104, 0.14)",
                      borderless: true,
                    }}
                    onPress={() => onChangeTab(tab.key)}
                    accessibilityRole="tab"
                    accessibilityLabel={tab.label}
                    accessibilityState={{ selected: active }}
                  >
                    <View
                      style={[
                        styles.tabIndicator,
                        active && styles.tabIndicatorActive,
                      ]}
                    >
                      <MaterialIcons
                        name={tab.icon}
                        size={21}
                        color={
                          active ? colors.primary : colors.onSurfaceVariant
                        }
                      />
                    </View>
                    <Text
                      style={[styles.tabLabel, active && styles.tabLabelActive]}
                    >
                      {tab.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </SafeAreaView>
      </KeyboardAvoidingView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  header: {
    height: 54,
    paddingHorizontal: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  headerSpacer: {
    width: 40,
    height: 40,
  },
  title: {
    ...typography.headline,
    color: colors.onSurface,
    letterSpacing: -0.2,
    paddingLeft: spacing.xs,
  },
  iconButton: {
    width: 40,
    height: 40,
    minHeight: 40,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
  },
  root: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  scroll: { flex: 1 },
  content: {
    width: "100%",
    maxWidth: 540,
    alignSelf: "center",
    padding: spacing.md,
    paddingBottom: 96,
    gap: spacing.md,
  },
  contentWithMiniBar: {
    paddingBottom: 152,
  },
  miniBar: {
    position: "absolute",
    left: spacing.md,
    right: spacing.md,
    bottom: 68,
    minHeight: 48,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceHigh,
    borderWidth: 1,
    borderColor: "rgba(181, 239, 104, 0.35)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  miniBarLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    flex: 1,
  },
  miniBarDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  miniBarTitle: {
    ...typography.bodyStrong,
    color: colors.onSurface,
  },
  miniBarTime: {
    ...typography.label,
    color: colors.primary,
  },
  miniBarAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  miniBarResume: {
    ...typography.label,
    color: colors.primary,
  },
  tabBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    minHeight: 62,
    paddingHorizontal: spacing.sm,
    paddingBottom: spacing.xs,
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surfaceLowest,
  },
  tab: {
    flex: 1,
    minWidth: 0,
    minHeight: 52,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  tabPressed: {
    opacity: 0.78,
  },
  tabIndicator: {
    paddingHorizontal: 14,
    paddingVertical: 3,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  tabIndicatorActive: {
    backgroundColor: colors.primaryTint,
  },
  tabLabel: {
    ...typography.labelSmall,
    color: colors.onSurfaceVariant,
    textAlign: "center",
  },
  tabLabelActive: {
    color: colors.primary,
  },
});

function formatBannerElapsed(startedAt, _tick) {
  const totalSeconds = Math.max(
    0,
    Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000),
  );
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}
