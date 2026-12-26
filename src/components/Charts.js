import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../constants/theme';

const AREA_STRIPS = 32;

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function toNumber(value) {
  const number = Number(value || 0);
  return Number.isFinite(number) ? number : 0;
}

function withAlpha(colorValue, alpha) {
  if (typeof colorValue !== 'string') {
    return `rgba(181, 239, 104, ${alpha})`;
  }
  if (colorValue.startsWith('#') && colorValue.length === 7) {
    const red = Number.parseInt(colorValue.slice(1, 3), 16);
    const green = Number.parseInt(colorValue.slice(3, 5), 16);
    const blue = Number.parseInt(colorValue.slice(5, 7), 16);
    return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
  }
  return colorValue;
}

function formatCompact(value) {
  const number = toNumber(value);
  if (Math.abs(number) >= 1000000) {
    return `${(number / 1000000).toFixed(1)}M`;
  }
  if (Math.abs(number) >= 10000) {
    return `${Math.round(number / 1000)}k`;
  }
  if (Math.abs(number) >= 1000) {
    return `${(number / 1000).toFixed(1)}k`;
  }
  if (Number.isInteger(number)) {
    return String(number);
  }
  return String(Math.round(number * 10) / 10);
}

function defaultFormat(value) {
  const number = toNumber(value);
  if (Number.isInteger(number)) {
    return String(number);
  }
  return String(Math.round(number * 10) / 10);
}

function sampleLabelIndexes(count) {
  if (count <= 4) {
    return Array.from({ length: count }, (_, index) => index);
  }
  return Array.from(
    new Set([
      0,
      Math.round((count - 1) / 3),
      Math.round(((count - 1) * 2) / 3),
      count - 1,
    ]),
  );
}

function buildPlotPoints(values, width, height, padLeft, padRight, padTop, padBottom) {
  const plotWidth = Math.max(0, width - padLeft - padRight);
  const plotHeight = Math.max(0, height - padTop - padBottom);
  const maxValue = Math.max(...values, 0);
  const axisMax = maxValue > 0 ? maxValue * 1.08 : 1;
  const count = values.length;
  const points = values.map((value, index) => {
    const ratioX = count <= 1 ? 0.5 : index / (count - 1);
    const x = padLeft + ratioX * plotWidth;
    const y = padTop + plotHeight - clamp(value / axisMax, 0, 1) * plotHeight;
    return { x, y, value };
  });
  return { points, plotWidth, plotHeight, axisMax };
}

function buildReadoutPoint(data, activeIndex) {
  if (!data.length) {
    return null;
  }
  return data[clamp(activeIndex, 0, data.length - 1)] || null;
}

function Readout({ point, activeIndex, formatValue, color, showReadout }) {
  if (!showReadout || !point) {
    return null;
  }
  return (
    <View style={styles.readout}>
      <View style={styles.readoutLeft}>
        <Text style={styles.readoutTitle} numberOfLines={1}>
          {point.title || point.label || `Point ${activeIndex + 1}`}
        </Text>
        {point.subtitle ? (
          <Text style={styles.readoutSubtitle} numberOfLines={2}>
            {point.subtitle}
          </Text>
        ) : null}
      </View>
      <View style={styles.readoutRight}>
        <Text style={[styles.readoutValue, { color: point.isPr ? colors.secondary : color }]}>
          {formatValue(point.value)}
        </Text>
        {point.isPr ? <Text style={styles.prTag}>PR</Text> : null}
        {point.isCurrent && !point.isPr ? (
          <Text style={styles.currentTag}>{point.currentTag || 'NOW'}</Text>
        ) : null}
      </View>
    </View>
  );
}

export function LineChart({
  data = [],
  height = 172,
  color = colors.primary,
  area = true,
  showLabels = true,
  showReadout = true,
  emptyText = 'No data in this range yet.',
  formatValue = defaultFormat,
  formatAxis = formatCompact,
  initialIndex = null,
  onSelect,
}) {
  const [width, setWidth] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState(initialIndex);

  const values = useMemo(() => data.map((point) => toNumber(point.value)), [data]);
  const activeIndex = clamp(
    selectedIndex === null ? data.length - 1 : selectedIndex,
    0,
    Math.max(0, data.length - 1),
  );
  const activePoint = buildReadoutPoint(data, activeIndex);

  const geometry = useMemo(() => {
    if (!width || width <= 0) {
      return null;
    }
    const padLeft = showLabels ? 42 : 8;
    const padRight = 10;
    const padTop = 14;
    const padBottom = showLabels ? 24 : 8;
    const plot = buildPlotPoints(values, width, height, padLeft, padRight, padTop, padBottom);
    const { points, plotWidth, plotHeight, axisMax } = plot;
    const baselineY = padTop + plotHeight;
    const lineSegments = [];
    for (let index = 0; index < points.length - 1; index += 1) {
      const start = points[index];
      const end = points[index + 1];
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const length = Math.sqrt(dx * dx + dy * dy);
      lineSegments.push({
        key: `segment-${index}`,
        left: (start.x + end.x) / 2 - length / 2,
        top: (start.y + end.y) / 2 - 1,
        width: Math.max(length, 0.5),
        angle: (Math.atan2(dy, dx) * 180) / Math.PI,
      });
    }

    const strips = [];
    if (area && points.length > 1) {
      const yAtX = (targetX) => {
        if (targetX <= points[0].x) {
          return points[0].y;
        }
        const lastPoint = points[points.length - 1];
        if (targetX >= lastPoint.x) {
          return lastPoint.y;
        }
        for (let index = 0; index < points.length - 1; index += 1) {
          const start = points[index];
          const end = points[index + 1];
          if (targetX >= start.x && targetX <= end.x) {
            const span = Math.max(end.x - start.x, 1);
            const ratio = (targetX - start.x) / span;
            return start.y + (end.y - start.y) * ratio;
          }
        }
        return lastPoint.y;
      };

      const stripWidth = plotWidth / AREA_STRIPS;
      for (let index = 0; index < AREA_STRIPS; index += 1) {
        const left = padLeft + index * stripWidth;
        const centerX = left + stripWidth / 2;
        const top = yAtX(centerX);
        strips.push({
          key: `strip-${index}`,
          left,
          width: stripWidth + 0.6,
          top,
          height: Math.max(0, baselineY - top),
        });
      }
    }

    return {
      points,
      lineSegments,
      strips,
      padLeft,
      padRight,
      padTop,
      padBottom,
      plotWidth,
      plotHeight,
      baselineY,
      axisMax,
    };
  }, [area, height, showLabels, values, width]);

  if (!data.length) {
    return (
      <View style={[styles.emptyBox, { height: Math.min(height, 96) }]}>
        <Text style={styles.emptyText}>{emptyText}</Text>
      </View>
    );
  }

  const labelIndexes = sampleLabelIndexes(data.length);
  const selectPoint = (index) => {
    setSelectedIndex(index);
    if (onSelect) {
      onSelect(index, data[index]);
    }
  };

  return (
    <View style={styles.chartBlock}>
      <Readout
        point={activePoint}
        activeIndex={activeIndex}
        formatValue={formatValue}
        color={color}
        showReadout={showReadout}
      />
      <View
        style={[styles.plotShell, { height }]}
        onLayout={(event) => {
          const nextWidth = Math.round(event.nativeEvent.layout.width);
          if (nextWidth > 0 && nextWidth !== width) {
            setWidth(nextWidth);
          }
        }}
      >
        {geometry ? (
          <>
            {showLabels ? (
              <>
                <Text style={[styles.axisLabel, { top: geometry.padTop - 7 }]}>
                  {formatAxis(geometry.axisMax)}
                </Text>
                <Text
                  style={[
                    styles.axisLabel,
                    { top: geometry.padTop + geometry.plotHeight / 2 - 7 },
                  ]}
                >
                  {formatAxis(geometry.axisMax / 2)}
                </Text>
                <Text style={[styles.axisLabel, { top: geometry.baselineY - 7 }]}>
                  0
                </Text>
                <View
                  pointerEvents="none"
                  style={[
                    styles.gridLine,
                    {
                      left: geometry.padLeft,
                      right: geometry.padRight,
                      top: geometry.padTop,
                    },
                  ]}
                />
                <View
                  pointerEvents="none"
                  style={[
                    styles.gridLine,
                    {
                      left: geometry.padLeft,
                      right: geometry.padRight,
                      top: geometry.padTop + geometry.plotHeight / 2,
                    },
                  ]}
                />
                <View
                  pointerEvents="none"
                  style={[
                    styles.gridLineStrong,
                    {
                      left: geometry.padLeft,
                      right: geometry.padRight,
                      top: geometry.baselineY,
                    },
                  ]}
                />
              </>
            ) : null}

            {geometry.strips.map((strip) => (
              <View
                key={strip.key}
                pointerEvents="none"
                style={[
                  styles.areaStrip,
                  {
                    left: strip.left,
                    width: strip.width,
                    top: strip.top,
                    height: strip.height,
                    backgroundColor: withAlpha(color, 0.13),
                  },
                ]}
              />
            ))}

            {geometry.lineSegments.map((segment) => (
              <View
                key={segment.key}
                pointerEvents="none"
                style={[
                  styles.lineSegment,
                  {
                    left: segment.left,
                    top: segment.top,
                    width: segment.width,
                    backgroundColor: color,
                    transform: [{ rotate: `${segment.angle}deg` }],
                  },
                ]}
              />
            ))}

            {geometry.points.map((point, index) => {
              const datum = data[index] || {};
              const active = index === activeIndex;
              const radius = active ? 5.5 : datum.isPr ? 4.5 : 3.2;
              const dotColor = datum.isPr ? colors.secondary : color;
              return (
                <View
                  key={`dot-${index}`}
                  pointerEvents="none"
                  style={[
                    styles.dot,
                    {
                      left: point.x - radius,
                      top: point.y - radius,
                      width: radius * 2,
                      height: radius * 2,
                      borderRadius: radius,
                      backgroundColor: dotColor,
                      opacity: active ? 1 : 0.9,
                    },
                    active && styles.dotActive,
                  ]}
                />
              );
            })}

            {geometry.points.map((point, index) => (
              <Pressable
                key={`hit-${index}`}
                style={[
                  styles.hitColumn,
                  {
                    left:
                      geometry.padLeft +
                      (data.length <= 1
                        ? 0
                        : (index / data.length) * geometry.plotWidth),
                    width: geometry.plotWidth / Math.max(data.length, 1),
                    height,
                  },
                ]}
                onPress={() => selectPoint(index)}
                accessibilityRole="button"
                accessibilityLabel={`${data[index].title || data[index].label || `Point ${index + 1}`}: ${formatValue(data[index].value)}`}
                accessibilityState={{ selected: index === activeIndex }}
              />
            ))}

            {showLabels
              ? labelIndexes.map((index) => {
                  const point = geometry.points[index];
                  if (!point) {
                    return null;
                  }
                  const labelWidth = 54;
                  return (
                    <Text
                      key={`label-${index}`}
                      pointerEvents="none"
                      numberOfLines={1}
                      style={[
                        styles.xLabel,
                        {
                          left: clamp(
                            point.x - labelWidth / 2,
                            geometry.padLeft - 8,
                            width - geometry.padRight - labelWidth + 8,
                          ),
                          width: labelWidth,
                          top: geometry.baselineY + 7,
                        },
                      ]}
                    >
                      {data[index].label || `#${index + 1}`}
                    </Text>
                  );
                })
              : null}
          </>
        ) : null}
      </View>
    </View>
  );
}

export function AreaChart(props) {
  return <LineChart {...props} area />;
}

export function Sparkline({
  data = [],
  height = 40,
  color = colors.primary,
  area = true,
  emptyText = '—',
}) {
  const [width, setWidth] = useState(0);
  const values = useMemo(
    () =>
      data.map((point) =>
        toNumber(typeof point === 'object' && point !== null ? point.value : point),
      ),
    [data],
  );

  const geometry = useMemo(() => {
    if (!width || !values.length) {
      return null;
    }
    const padX = 5;
    const padTop = 5;
    const padBottom = 5;
    const plot = buildPlotPoints(
      values,
      width,
      height,
      padX,
      padX,
      padTop,
      padBottom,
    );
    const { points, plotWidth, plotHeight, axisMax, padLeft } = {
      ...plot,
      padLeft: padX,
      padRight: padX,
      padTop,
      padBottom,
    };
    const baselineY = padTop + plotHeight;
    const segments = [];
    for (let index = 0; index < points.length - 1; index += 1) {
      const start = points[index];
      const end = points[index + 1];
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const length = Math.sqrt(dx * dx + dy * dy);
      segments.push({
        key: `spark-segment-${index}`,
        left: (start.x + end.x) / 2 - length / 2,
        top: (start.y + end.y) / 2 - 0.75,
        width: Math.max(length, 0.5),
        angle: (Math.atan2(dy, dx) * 180) / Math.PI,
      });
    }
    let fillWidth = plotWidth;
    let fillLeft = padLeft;
    if (points.length === 1) {
      fillWidth = 8;
      fillLeft = points[0].x - 4;
    }
    const strips = [];
    if (points.length > 1) {
      const stripCount = 18;
      const stripWidth = plotWidth / stripCount;
      const yAtX = (targetX) => {
        if (targetX <= points[0].x) {
          return points[0].y;
        }
        const lastPoint = points[points.length - 1];
        if (targetX >= lastPoint.x) {
          return lastPoint.y;
        }
        for (let index = 0; index < points.length - 1; index += 1) {
          const start = points[index];
          const end = points[index + 1];
          if (targetX >= start.x && targetX <= end.x) {
            const span = Math.max(end.x - start.x, 1);
            return start.y + ((end.y - start.y) * (targetX - start.x)) / span;
          }
        }
        return lastPoint.y;
      };
      for (let index = 0; index < stripCount; index += 1) {
        const left = padLeft + index * stripWidth;
        const top = yAtX(left + stripWidth / 2);
        strips.push({
          key: `spark-strip-${index}`,
          left,
          width: stripWidth + 0.5,
          top,
          height: Math.max(0, baselineY - top),
        });
      }
    }
    return {
      points,
      segments,
      strips,
      baselineY,
      axisMax,
      fillLeft,
      fillWidth,
    };
  }, [height, values, width]);

  if (!values.length) {
    return (
      <View style={[styles.sparkEmpty, { height }]}>
        <Text style={styles.emptyText}>{emptyText}</Text>
      </View>
    );
  }

  return (
    <View
      style={[styles.sparkShell, { height }]}
      onLayout={(event) => {
        const nextWidth = Math.round(event.nativeEvent.layout.width);
        if (nextWidth > 0 && nextWidth !== width) {
          setWidth(nextWidth);
        }
      }}
    >
      {geometry ? (
        <>
          {area ? (
            geometry.points.length > 1 ? (
              geometry.strips.map((strip) => (
                <View
                  key={strip.key}
                  pointerEvents="none"
                  style={[
                    styles.sparkArea,
                    {
                      left: strip.left,
                      width: strip.width,
                      top: strip.top,
                      height: strip.height,
                      backgroundColor: withAlpha(color, 0.1),
                    },
                  ]}
                />
              ))
            ) : (
              <View
                pointerEvents="none"
                style={[
                  styles.sparkArea,
                  {
                    left: geometry.fillLeft,
                    width: geometry.fillWidth,
                    top: geometry.points[0].y,
                    height: Math.max(0, geometry.baselineY - geometry.points[0].y),
                    backgroundColor: withAlpha(color, 0.1),
                  },
                ]}
              />
            )
          ) : null}
          {geometry.segments.map((segment) => (
            <View
              key={segment.key}
              pointerEvents="none"
              style={[
                styles.sparkSegment,
                {
                  left: segment.left,
                  top: segment.top,
                  width: segment.width,
                  backgroundColor: color,
                  transform: [{ rotate: `${segment.angle}deg` }],
                },
              ]}
            />
          ))}
          <View
            pointerEvents="none"
            style={[
              styles.sparkDot,
              {
                left: geometry.points[geometry.points.length - 1].x - 3,
                top: geometry.points[geometry.points.length - 1].y - 3,
                backgroundColor: color,
              },
            ]}
          />
        </>
      ) : null}
    </View>
  );
}

export function ScatterChart({
  points = [],
  height = 172,
  color = colors.primary,
  showLabels = true,
  showReadout = true,
  emptyText = 'No completed sets to plot yet.',
  formatValue = defaultFormat,
  formatAxis = formatCompact,
  formatX = (value) => String(value),
  onSelect,
}) {
  const [width, setWidth] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState(null);
  const safePoints = useMemo(
    () =>
      points.map((point, index) => ({
        ...point,
        x: toNumber(point.x),
        y: toNumber(point.y),
        value: point.value === undefined ? toNumber(point.y) : toNumber(point.value),
        index,
      })),
    [points],
  );

  const activeIndex = clamp(
    selectedIndex === null ? safePoints.length - 1 : selectedIndex,
    0,
    Math.max(0, safePoints.length - 1),
  );
  const activePoint = buildReadoutPoint(safePoints, activeIndex);
  const xTickIndexes = useMemo(
    () => sampleLabelIndexes(safePoints.length),
    [safePoints.length],
  );

  const geometry = useMemo(() => {
    if (!width || width <= 0 || !safePoints.length) {
      return null;
    }
    const padLeft = showLabels ? 42 : 8;
    const padRight = 12;
    const padTop = 14;
    const padBottom = showLabels ? 24 : 8;
    const plotWidth = Math.max(0, width - padLeft - padRight);
    const plotHeight = Math.max(0, height - padTop - padBottom);
    const xValues = safePoints.map((point) => point.x);
    const yValues = safePoints.map((point) => point.y);
    const minX = Math.min(...xValues);
    const maxX = Math.max(...xValues);
    const maxY = Math.max(...yValues, 0);
    const axisMax = maxY > 0 ? maxY * 1.08 : 1;
    const baselineY = padTop + plotHeight;

    const plotted = safePoints.map((point) => {
      const ratioX = maxX === minX ? 0.5 : (point.x - minX) / (maxX - minX);
      const x = padLeft + ratioX * plotWidth;
      const y = padTop + plotHeight - clamp(point.y / axisMax, 0, 1) * plotHeight;
      return { ...point, plotX: x, plotY: y };
    });

    return {
      plotted,
      padLeft,
      padRight,
      padTop,
      padBottom,
      plotWidth,
      plotHeight,
      baselineY,
      axisMax,
      minX,
      maxX,
    };
  }, [height, safePoints, showLabels, width]);

  if (!safePoints.length) {
    return (
      <View style={[styles.emptyBox, { height: Math.min(height, 96) }]}>
        <Text style={styles.emptyText}>{emptyText}</Text>
      </View>
    );
  }

  const selectPoint = (index) => {
    setSelectedIndex(index);
    if (onSelect) {
      onSelect(index, safePoints[index]);
    }
  };

  return (
    <View style={styles.chartBlock}>
      <Readout
        point={activePoint}
        activeIndex={activeIndex}
        formatValue={formatValue}
        color={color}
        showReadout={showReadout}
      />
      <View
        style={[styles.plotShell, { height }]}
        onLayout={(event) => {
          const nextWidth = Math.round(event.nativeEvent.layout.width);
          if (nextWidth > 0 && nextWidth !== width) {
            setWidth(nextWidth);
          }
        }}
      >
        {geometry ? (
          <>
            {showLabels ? (
              <>
                <Text style={[styles.axisLabel, { top: geometry.padTop - 7 }]}>
                  {formatAxis(geometry.axisMax)}
                </Text>
                <Text
                  style={[
                    styles.axisLabel,
                    { top: geometry.padTop + geometry.plotHeight / 2 - 7 },
                  ]}
                >
                  {formatAxis(geometry.axisMax / 2)}
                </Text>
                <Text style={[styles.axisLabel, { top: geometry.baselineY - 7 }]}>
                  0
                </Text>
                <View
                  pointerEvents="none"
                  style={[
                    styles.gridLine,
                    {
                      left: geometry.padLeft,
                      right: geometry.padRight,
                      top: geometry.padTop,
                    },
                  ]}
                />
                <View
                  pointerEvents="none"
                  style={[
                    styles.gridLine,
                    {
                      left: geometry.padLeft,
                      right: geometry.padRight,
                      top: geometry.padTop + geometry.plotHeight / 2,
                    },
                  ]}
                />
                <View
                  pointerEvents="none"
                  style={[
                    styles.gridLineStrong,
                    {
                      left: geometry.padLeft,
                      right: geometry.padRight,
                      top: geometry.baselineY,
                    },
                  ]}
                />
              </>
            ) : null}

            {geometry.plotted.map((point, index) => {
              const active = index === activeIndex;
              const radius = active ? 7 : 5;
              return (
                <Pressable
                  key={`scatter-${index}`}
                  style={[
                    styles.scatterHit,
                    {
                      left: point.plotX - 15,
                      top: point.plotY - 15,
                    },
                  ]}
                  onPress={() => selectPoint(index)}
                  accessibilityRole="button"
                  accessibilityLabel={`${point.title || point.label || `Point ${index + 1}`}: ${formatValue(point.y)}`}
                  accessibilityState={{ selected: active }}
                >
                  <View
                    pointerEvents="none"
                    style={[
                      styles.scatterDot,
                      {
                        width: radius * 2,
                        height: radius * 2,
                        borderRadius: radius,
                        backgroundColor: point.isPr ? colors.secondary : color,
                        opacity: active ? 1 : 0.8,
                      },
                      active && styles.dotActive,
                    ]}
                  />
                </Pressable>
              );
            })}

            {showLabels
              ? xTickIndexes.map((index) => {
                  const point = geometry.plotted[index];
                  if (!point) {
                    return null;
                  }
                  const labelWidth = 58;
                  return (
                    <Text
                      key={`scatter-label-${index}`}
                      pointerEvents="none"
                      numberOfLines={1}
                      style={[
                        styles.xLabel,
                        {
                          left: clamp(
                            point.plotX - labelWidth / 2,
                            geometry.padLeft - 8,
                            width - geometry.padRight - labelWidth + 8,
                          ),
                          width: labelWidth,
                          top: geometry.baselineY + 7,
                        },
                      ]}
                    >
                      {formatX(point.x, point)}
                    </Text>
                  );
                })
              : null}
          </>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chartBlock: { gap: spacing.sm },
  plotShell: {
    position: 'relative',
    width: '100%',
    overflow: 'hidden',
  },
  readout: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceLow,
    borderWidth: 1,
    borderColor: colors.border,
  },
  readoutLeft: { flex: 1, minWidth: 0, gap: 2 },
  readoutTitle: {
    ...typography.label,
    fontSize: 11,
    lineHeight: 15,
    color: colors.onSurface,
  },
  readoutSubtitle: {
    ...typography.caption,
    fontSize: 11,
    lineHeight: 15,
    color: colors.onSurfaceVariant,
  },
  readoutRight: { alignItems: 'flex-end', gap: 2 },
  readoutValue: {
    ...typography.metricSmall,
    fontSize: 15,
    lineHeight: 20,
  },
  prTag: {
    ...typography.label,
    fontSize: 9,
    lineHeight: 12,
    color: colors.secondary,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: radius.sm,
    backgroundColor: 'rgba(255, 185, 95, 0.14)',
    overflow: 'hidden',
  },
  currentTag: {
    ...typography.label,
    fontSize: 9,
    lineHeight: 12,
    color: colors.primary,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: radius.sm,
    backgroundColor: 'rgba(181, 239, 104, 0.12)',
    overflow: 'hidden',
  },
  axisLabel: {
    ...typography.label,
    position: 'absolute',
    left: 0,
    width: 36,
    fontSize: 9,
    lineHeight: 14,
    color: colors.muted,
    textAlign: 'right',
  },
  xLabel: {
    ...typography.label,
    position: 'absolute',
    fontSize: 9,
    lineHeight: 14,
    color: colors.muted,
    textAlign: 'center',
  },
  gridLine: {
    position: 'absolute',
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(203, 218, 231, 0.08)',
  },
  gridLineStrong: {
    position: 'absolute',
    height: 1,
    backgroundColor: 'rgba(203, 218, 231, 0.14)',
  },
  areaStrip: {
    position: 'absolute',
  },
  lineSegment: {
    position: 'absolute',
    height: 2,
    borderRadius: 1,
  },
  dot: {
    position: 'absolute',
  },
  dotActive: {
    borderWidth: 2,
    borderColor: colors.surfaceContainer,
  },
  hitColumn: {
    position: 'absolute',
    top: 0,
    zIndex: 4,
  },
  scatterHit: {
    position: 'absolute',
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 5,
  },
  scatterDot: {
    position: 'absolute',
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceLow,
    borderWidth: 1,
    borderColor: colors.border,
  },
  emptyText: {
    ...typography.caption,
    color: colors.muted,
    textAlign: 'center',
  },
  sparkShell: {
    position: 'relative',
    width: '100%',
    overflow: 'hidden',
  },
  sparkEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  sparkArea: {
    position: 'absolute',
    borderRadius: 4,
  },
  sparkSegment: {
    position: 'absolute',
    height: 1.5,
    borderRadius: 1,
  },
  sparkDot: {
    position: 'absolute',
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});
