export const EXERCISE_FILTERS = ['All', 'Chest', 'Back', 'Shoulders', 'Legs', 'Arms', 'Core'];

export const TRACKING_MODE_FILTERS = ['All', 'Weighted', 'Reps', 'Timed'];

export const TRACKING_MODE_LABELS = {
  weighted: 'Weighted',
  reps: 'Reps',
  timed: 'Timed',
};

export function matchesExerciseTrackingFilter(trackingMode, filter) {
  if (filter === 'All') {
    return true;
  }
  return trackingMode === filter.toLowerCase();
}

const muscleGroupAliases = {
  Chest: ['chest', 'pectoral', 'pectorals', 'pec', 'pecs'],
  Back: ['back', 'lat', 'lats', 'trapezius', 'traps', 'rhomboid', 'rhomboids'],
  Shoulders: ['shoulder', 'shoulders', 'deltoid', 'deltoids', 'delt', 'delts'],
  Legs: ['leg', 'legs', 'quad', 'quads', 'quadricep', 'quadriceps', 'hamstring', 'hamstrings', 'glute', 'glutes', 'calf', 'calves', 'thigh', 'thighs'],
  Arms: ['arm', 'arms', 'bicep', 'biceps', 'tricep', 'triceps', 'forearm', 'forearms'],
  Core: ['core', 'ab', 'abs', 'abdominal', 'abdominals', 'oblique', 'obliques'],
};

export function matchesExerciseMuscleFilter(muscleGroup, filter) {
  if (filter === 'All') {
    return true;
  }

  const aliases = muscleGroupAliases[filter];
  if (!aliases) {
    return false;
  }

  const words = String(muscleGroup || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

  return aliases.some((alias) => words.includes(alias));
}
