export const colors = {
  surface: "#090c10",
  surfaceLowest: "#06080b",
  surfaceLow: "#0e1319",
  surfaceContainer: "#121920",
  surfaceHigh: "#18212a",
  surfaceHighest: "#202a35",
  surfaceBright: "#283543",
  surfaceVariant: "#1a232d",
  onSurface: "#e8edf3",
  onSurfaceStrong: "#f7f9fb",
  onSurfaceVariant: "#aebbc8",
  muted: "#8190a0",
  outline: "#7f8e9d",
  outlineVariant: "#394654",
  primary: "#b5ef68",
  primaryContainer: "#8fd044",
  onPrimary: "#16250b",
  secondary: "#ffb95f",
  secondaryContainer: "#ee9800",
  onSecondary: "#472a00",
  tertiary: "#a1dbff",
  error: "#ffb4ab",
  errorContainer: "#93000a",
  border: "rgba(203, 218, 231, 0.08)",
  borderStrong: "rgba(203, 218, 231, 0.16)",
  primaryTint: "rgba(181, 239, 104, 0.12)",
  primaryTintStrong: "rgba(181, 239, 104, 0.18)",
  secondaryTint: "rgba(255, 185, 95, 0.14)",
  tertiaryTint: "rgba(161, 219, 255, 0.12)",
  errorTint: "rgba(255, 180, 171, 0.10)",
  scrim: "rgba(0, 0, 0, 0.68)",
  scrimStrong: "rgba(0, 0, 0, 0.76)",
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export const radius = {
  sm: 4,
  md: 8,
  lg: 12,
  xl: 16,
};

export const trackingModeStyle = {
  weighted: {
    label: "Weighted",
    color: colors.primary,
    background: "rgba(181, 239, 104, 0.12)",
  },
  reps: {
    label: "Reps",
    color: colors.secondary,
    background: "rgba(255, 185, 95, 0.12)",
  },
  timed: {
    label: "Timed",
    color: colors.tertiary,
    background: "rgba(161, 219, 255, 0.12)",
  },
};

export const typography = {
  brand: {
    fontFamily: "Space Grotesk",
    fontSize: 18,
    lineHeight: 24,
    fontWeight: "700",
  },
  headlineLarge: {
    fontFamily: "Space Grotesk",
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "700",
  },
  headline: {
    fontFamily: "Space Grotesk",
    fontSize: 22,
    lineHeight: 28,
    fontWeight: "700",
  },
  title: {
    fontFamily: "Space Grotesk",
    fontSize: 18,
    lineHeight: 24,
    fontWeight: "700",
  },
  body: {
    fontFamily: "Inter",
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "400",
  },
  bodyStrong: {
    fontFamily: "Inter",
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "600",
  },
  metric: {
    fontFamily: "JetBrains Mono",
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "700",
  },
  metricSmall: {
    fontFamily: "JetBrains Mono",
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "700",
  },
  label: {
    fontFamily: "JetBrains Mono",
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "600",
    letterSpacing: 0,
  },
  labelSmall: {
    fontFamily: "JetBrains Mono",
    fontSize: 10,
    lineHeight: 14,
    fontWeight: "600",
    letterSpacing: 0.4,
  },
  kicker: {
    fontFamily: "JetBrains Mono",
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "600",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  caption: {
    fontFamily: "Inter",
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "400",
  },
};
