---
name: Obsidian Kinetic
colors:
  surface: '#101419'
  surface-dim: '#101419'
  surface-bright: '#36393f'
  surface-container-lowest: '#0a0f13'
  surface-container-low: '#181c21'
  surface-container: '#1c2025'
  surface-container-high: '#262a30'
  surface-container-highest: '#31353b'
  on-surface: '#e0e2ea'
  on-surface-variant: '#c1cab0'
  inverse-surface: '#e0e2ea'
  inverse-on-surface: '#2d3136'
  outline: '#8b947d'
  outline-variant: '#424936'
  surface-tint: '#91db2a'
  primary: '#9ee939'
  on-primary: '#1f3700'
  primary-container: '#84cc16'
  on-primary-container: '#315200'
  inverse-primary: '#416900'
  secondary: '#ffb95f'
  on-secondary: '#472a00'
  secondary-container: '#ee9800'
  on-secondary-container: '#5b3800'
  tertiary: '#a1dbff'
  on-tertiary: '#00354a'
  tertiary-container: '#45c4ff'
  on-tertiary-container: '#004f6c'
  error: '#ffb4ab'
  on-error: '#690005'
  error-container: '#93000a'
  on-error-container: '#ffdad6'
  primary-fixed: '#acf847'
  primary-fixed-dim: '#91db2a'
  on-primary-fixed: '#102000'
  on-primary-fixed-variant: '#304f00'
  secondary-fixed: '#ffddb8'
  secondary-fixed-dim: '#ffb95f'
  on-secondary-fixed: '#2a1700'
  on-secondary-fixed-variant: '#653e00'
  tertiary-fixed: '#c4e7ff'
  tertiary-fixed-dim: '#7bd0ff'
  on-tertiary-fixed: '#001e2c'
  on-tertiary-fixed-variant: '#004c69'
  background: '#101419'
  on-background: '#e0e2ea'
  surface-variant: '#31353b'
typography:
  display-lg:
    fontFamily: Space Grotesk
    fontSize: 48px
    fontWeight: '700'
    lineHeight: 52px
  display-lg-mobile:
    fontFamily: Space Grotesk
    fontSize: 36px
    fontWeight: '700'
    lineHeight: 40px
  headline-lg:
    fontFamily: Space Grotesk
    fontSize: 32px
    fontWeight: '700'
    lineHeight: 38px
  headline-lg-mobile:
    fontFamily: Space Grotesk
    fontSize: 26px
    fontWeight: '700'
    lineHeight: 32px
  headline-md:
    fontFamily: Space Grotesk
    fontSize: 22px
    fontWeight: '600'
    lineHeight: 28px
  headline-sm:
    fontFamily: Space Grotesk
    fontSize: 18px
    fontWeight: '600'
    lineHeight: 24px
  body-lg:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '500'
    lineHeight: 24px
  body-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  body-sm:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '400'
    lineHeight: 16px
  metric-num:
    fontFamily: JetBrains Mono
    fontSize: 24px
    fontWeight: '700'
    lineHeight: 28px
  metric-num-lg:
    fontFamily: JetBrains Mono
    fontSize: 32px
    fontWeight: '700'
    lineHeight: 36px
  label-md:
    fontFamily: JetBrains Mono
    fontSize: 13px
    fontWeight: '600'
    lineHeight: 16px
  label-sm:
    fontFamily: JetBrains Mono
    fontSize: 11px
    fontWeight: '500'
    lineHeight: 14px
rounded:
  sm: 0.125rem
  DEFAULT: 0.25rem
  md: 0.375rem
  lg: 0.5rem
  xl: 0.75rem
  full: 9999px
spacing:
  gutter: 0.75rem
  gutter-md: 1rem
  margin: 1rem
  margin-md: 1.5rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 0.75rem
  space-lg: 1rem
  space-xl: 1.5rem
  space-2xl: 2rem
---

## Brand & Style

This design system embodies a focused, utilitarian, distraction-free athletic tool. Engineered specifically for weightlifters and strength practitioners in active, high-stimulus gym environments, the interface strips away gamified social feeds in favor of raw instrument-grade utility.

The aesthetic fuses **Athletic Brutalism** with **Precision Minimalism**: deep obsidian surfaces, pure high-contrast typographical hierarchies, crisp geometric boundaries, and electric kinetic accents. The emotional tone is disciplined, competent, uncompromising, and immediate. Glanceable readouts allow athletes to register loads, intervals, and rep schemes from arm's length on a gym bench.

## Colors

The palette is anchored by deep obsidian values engineered for OLED battery conservation and high-contrast ambient legibility under harsh gym lighting.

- **Obsidian Canvas (`#0D0F12`)**: Baseline background foundation.
- **Surface Level 1 (`#15191E`)**: Elevated cards, exercise containers, and bottom navigation.
- **Surface Level 2 (`#1F242C`)**: Inputs, inactive toggles, and table header rows.
- **Surface Level 3 (`#28303B`)**: Interactive hovered/pressed states and nested chip backgrounds.
- **Primary Kinetic Accent (`#84CC16` - Electric Volt)**: Reserved exclusively for forward momentum—workout initiation, active checkmarks, personal record banners, and completion triggers. Never diluted across decorative backdrops.
- **Secondary Alert Accent (`#F59E0B` - Amber Flare)**: Real-time active rest timers, deload notices, and threshold warnings.
- **Tertiary Accent (`#38BDF8` - Cyan Velocity)**: Historical reference markers and previous-workout baseline data.
- **High-Contrast Neutrals**: Pure `#FFFFFF` and crisp off-white `#F3F4F6` for active values and exercise headers; muted cool slate `#9CA3AF` and `#6B7280` strictly for secondary metadata (units, dates, previous set ghosts).

## Typography

The typographic strategy pairs mechanical precision with immediate legibility.

- **Headline Font (`Space Grotesk`)**: Provides an athletic, technical demeanor for major exercise titles, modal sheets, and training overview headers.
- **Body Font (`Inter`)**: Delivers clean, unhindered readability for training notes, muscle tags, and functional descriptors.
- **Data & Metric Font (`JetBrains Mono`)**: Applied to all weights, rep targets, interval timers, and numerical set counters. Monospaced tabular alignment guarantees numbers do not jitter or displace adjacent cells during live tallying or timer countdowns.

## Layout & Spacing

The layout is built mobile-first around rapid thumb-driven data entry while gripping gym equipment.

- **Canvas Architecture**: Single-column vertical stack constrained to max 540px width on tablets/desktops to prevent horizontal eye scan latency.
- **Touch Ergonomics**: All interactive tap areas (set completion checks, weight bump buttons, tab switches) maintain a strict minimum hit box of 48×48px.
- **Set Grid Alignment**: Set rows adhere to a compact 5-column subgrid: Set Index (32px fixed), Previous Target (fluid), Weight (72px fixed), Reps (64px fixed), Completion Status (48px fixed touch zone).
- **Sticky Active Dock**: The active workout monitor locks to the bottom safe area with an 80px fixed clearance, keeping rest timers and workout progress persistently reachable above the navigation bar.

## Elevation & Depth

This system avoids blurred drop shadows and skeuomorphic gradients, maintaining a high-performance, non-glare UI. Depth is established through **Tonal Layering** and **Architectural Outlines**:

- **Layer 0 (Base Canvas)**: `#0D0F12` background.
- **Layer 1 (Module Canvas)**: `#15191E` with a 1px border of `rgba(255, 255, 255, 0.08)` to frame exercise groups against pure darkness.
- **Layer 2 (Interactive Cells)**: `#1F242C` for inputs and secondary triggers.
- **Active State Illumination**: Completed sets or focused input rows drop the passive border in favor of a 1px solid stroke of `#84CC16` (Primary Volt) or a subtle 15% opacity perimeter glow (`0 0 12px rgba(132, 204, 22, 0.2)`), signaling immediate confirmation.

## Shapes

The design uses soft, structural corner radiuses (`roundedness: 1`) to project technical durability rather than playful softness.

- Standard elements (inputs, set rows, badges): `4px` (`0.25rem`).
- Cards and bottom action sheets: `8px` (`0.5rem`).
- Filter pills and completion checkboxes: `4px` subtle corners or full mechanical pill tokens where explicit grouping is required.

## Components

### Buttons & Primary Triggers
- **Primary Action ("Start Workout", "Finish")**: Solid `#84CC16` fill, `#0D0F12` ultra-bold label (`Space Grotesk`), 48px height, 4px corner radius. Tap state contracts scale to 98% with haptic pulse.
- **Secondary Action ("Add Exercise", "Rest Timer")**: `#1F242C` background, 1px border of `rgba(255, 255, 255, 0.12)`, `#F3F4F6` text.

### Set Entry Rows
- Horizontal sequence containing Set # (muted `JetBrains Mono`), Previous Performance Ghost (`#6B7280`), numerical Weight Input, numerical Rep Input, and Completion Checkbox.
- Focused inputs illuminate with a 1.5px `#84CC16` border; the previous value appears as a light watermark within the field until overwritten.
- Once checked, the entire row transitions to a subtle muted background tint (`rgba(132, 204, 22, 0.08)`), locking the fields against accidental taps until uncompleted.

### Completion Checkbox
- 44×44px interactive container with an inner 24×24px mechanical square.
- Inactive: `#1F242C` fill with a `rgba(255, 255, 255, 0.2)` stroke.
- Completed: Crisp `#84CC16` fill with an obsidian `#0D0F12` checkmark icon.

### Exercise Cards
- Elevated `#15191E` surfaces wrapped in a 1px `rgba(255, 255, 255, 0.08)` hairline border.
- Header contains exercise title (`headline-sm`), muscle badge, and an overflow menu trigger.
- Body contains column headers (`SET`, `PREVIOUS`, `KG/LBS`, `REPS`, `CHECK`) followed by stacked Set Entry Rows.
- Footer features quick actions: "+ Add Set" button (ghost style) and target RPE / warm-up toggle tags.

### Rest Timer Floating Banner
- Docked directly above the bottom tab navigation during active sessions.
- Background: `#1F242C` with a bottom-to-top accent line in `#F59E0B` (Amber) indicating remaining duration.
- Displays current exercise, dynamic countdown (`metric-num` in `#F59E0B`), and instant `+30s` bump triggers.

### Badges & Filter Pills
- **Personal Record (PR) Badge**: High-saturation `#84CC16` background with dark `#0D0F12` monospaced label. Compact, angular, positioned alongside breakthrough sets.
- **Muscle Group Pills**: Inactive state uses `#15191E` surface with `#9CA3AF` text; active selection flips to solid `#F3F4F6` text with a 1px `#84CC16` border.