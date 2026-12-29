export const KG_TO_LB = 2.20462262185;

export function toDisplayWeight(weightKg, unit = 'kg') {
  const numeric = Number(weightKg || 0);
  if (!Number.isFinite(numeric)) {
    return 0;
  }
  if (unit === 'lb') {
    return Math.round(numeric * KG_TO_LB * 10) / 10;
  }
  return Math.round(numeric * 10) / 10;
}

export function toStorageKg(displayWeight, unit = 'kg') {
  const numeric = Number(displayWeight || 0);
  if (!Number.isFinite(numeric) || numeric < 0) {
    return 0;
  }
  if (unit === 'lb') {
    return Math.round((numeric / KG_TO_LB) * 1000) / 1000;
  }
  return numeric;
}

export function formatNumber(value) {
  const rounded = Math.round(Number(value || 0) * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function formatWeightValue(weightKg, unit = 'kg') {
  return formatNumber(toDisplayWeight(weightKg, unit));
}

export function formatWeightWithUnit(weightKg, unit = 'kg') {
  return `${formatWeightValue(weightKg, unit)} ${unit}`;
}

export function getWeightStep(unit = 'kg') {
  return unit === 'lb' ? 5 : 2.5;
}

export function getBarWeight(unit = 'kg') {
  return unit === 'lb' ? 45 : 20;
}

export function getAvailablePlates(unit = 'kg') {
  return unit === 'lb' ? [45, 35, 25, 10, 5, 2.5] : [25, 20, 15, 10, 5, 2.5, 1.25];
}
