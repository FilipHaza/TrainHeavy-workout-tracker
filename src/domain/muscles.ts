import type { Exercise, MuscleGroup, Workout } from './types';

export type AnatomicalMuscle = Exclude<MuscleGroup, 'full_body'>;

export const ALL_ANATOMICAL_MUSCLES: AnatomicalMuscle[] = [
  'upper_chest',
  'lower_chest',
  'front_delts',
  'side_delts',
  'rear_delts',
  'lats',
  'upper_back',
  'biceps',
  'triceps',
  'forearms',
  'abs',
  'obliques',
  'quads',
  'hamstrings',
  'glutes',
  'adductors',
  'calves',
];

const VALID_ANATOMICAL_SET = new Set<string>(ALL_ANATOMICAL_MUSCLES);

export const BODY_MUSCLE_SVG_MAP: Record<AnatomicalMuscle, string[]> = {
  upper_chest: ['chest-upper-left', 'chest-upper-right'],
  lower_chest: ['chest-lower-left', 'chest-lower-right'],
  front_delts: ['shoulder-front-left', 'shoulder-front-right'],
  side_delts: ['shoulder-side-left', 'shoulder-side-right'],
  rear_delts: ['deltoid-rear-left', 'deltoid-rear-right'],
  lats: [
    'lats-upper-left',
    'lats-mid-left',
    'lats-lower-left',
    'lats-upper-right',
    'lats-mid-right',
    'lats-lower-right',
  ],
  upper_back: [
    'traps-upper-left',
    'traps-mid-left',
    'traps-lower-left',
    'traps-upper-right',
    'traps-mid-right',
    'traps-lower-right',
  ],
  biceps: ['biceps-left', 'biceps-right'],
  triceps: [
    'triceps-long-left',
    'triceps-lateral-left',
    'triceps-long-right',
    'triceps-lateral-right',
  ],
  forearms: [
    'forearm-left',
    'forearm-right',
    'forearm-flexors-left',
    'forearm-extensors-left',
    'forearm-flexors-right',
    'forearm-extensors-right',
  ],
  abs: ['abs-upper-left', 'abs-upper-right', 'abs-lower-left', 'abs-lower-right'],
  obliques: [
    'obliques-left',
    'obliques-right',
    'serratus-anterior-left',
    'serratus-anterior-right',
  ],
  quads: ['quads-left', 'quads-right'],
  hamstrings: [
    'hamstrings-medial-left',
    'hamstrings-lateral-left',
    'hamstrings-medial-right',
    'hamstrings-lateral-right',
  ],
  glutes: [
    'gluteus-medius-left',
    'gluteus-maximus-left',
    'gluteus-medius-right',
    'gluteus-maximus-right',
  ],
  adductors: [
    'adductors-left',
    'adductors-right',
    'hip-flexor-left',
    'hip-flexor-right',
  ],
  calves: [
    'calves-gastroc-medial-left',
    'calves-gastroc-lateral-left',
    'calves-soleus-left',
    'calves-gastroc-medial-right',
    'calves-gastroc-lateral-right',
    'calves-soleus-right',
    'tibialis-anterior-left',
    'tibialis-anterior-right',
  ],
};

export const SVG_PATH_TO_MUSCLE: Record<string, AnatomicalMuscle> = Object.entries(
  BODY_MUSCLE_SVG_MAP,
).reduce(
  (acc, [muscle, ids]) => {
    for (const id of ids) {
      acc[id] = muscle as AnatomicalMuscle;
    }
    return acc;
  },
  {} as Record<string, AnatomicalMuscle>,
);

export const COSMETIC_SVG_IDS = new Set<string>([
  'head',
  'face',
  'neck-left',
  'neck-right',
  'head-back',
  'nape',
  'elbow-left',
  'elbow-right',
  'hand-left',
  'hand-right',
  'hand-back-left',
  'hand-back-right',
  'knee-left',
  'knee-right',
  'knee-back-left',
  'knee-back-right',
  'foot-left',
  'foot-right',
  'foot-back-left',
  'foot-back-right',
  'spine',
]);

export function normalizeLegacyMuscle(raw: string): {
  primary: MuscleGroup;
  extras: MuscleGroup[];
} {
  if (raw === 'full_body' || VALID_ANATOMICAL_SET.has(raw)) {
    return { primary: raw as MuscleGroup, extras: [] };
  }
  switch (raw) {
    case 'chest':
      return { primary: 'lower_chest', extras: ['upper_chest'] };
    case 'shoulders':
      return { primary: 'front_delts', extras: ['side_delts'] };
    case 'core':
      return { primary: 'abs', extras: ['obliques'] };
    case 'back':
      return { primary: 'lats', extras: ['upper_back'] };
    default:
      return { primary: 'full_body', extras: [] };
  }
}

export function normalizeExerciseMuscles(
  primaryRaw: string,
  secondaryRaw: string[],
): { primaryMuscle: MuscleGroup; secondaryMuscles: MuscleGroup[] } {
  const { primary: primaryMuscle, extras } = normalizeLegacyMuscle(primaryRaw);
  const secSet = new Set<MuscleGroup>();

  for (const extra of extras) {
    if (extra !== primaryMuscle) secSet.add(extra);
  }
  for (const s of secondaryRaw) {
    const norm = normalizeLegacyMuscle(s);
    if (norm.primary !== primaryMuscle && norm.primary !== 'full_body') {
      secSet.add(norm.primary);
    }
    for (const ex of norm.extras) {
      if (ex !== primaryMuscle && ex !== 'full_body') {
        secSet.add(ex);
      }
    }
  }

  return {
    primaryMuscle,
    secondaryMuscles: Array.from(secSet),
  };
}

export function expandMuscleGroup(muscle: MuscleGroup | string): AnatomicalMuscle[] {
  if (muscle === 'full_body') {
    return ALL_ANATOMICAL_MUSCLES;
  }
  const normalized = normalizeLegacyMuscle(muscle);
  const result = new Set<AnatomicalMuscle>();
  if (normalized.primary !== 'full_body') {
    result.add(normalized.primary as AnatomicalMuscle);
  }
  for (const ex of normalized.extras) {
    if (ex !== 'full_body') {
      result.add(ex as AnatomicalMuscle);
    }
  }
  return Array.from(result);
}

export interface ExerciseMusclesResult {
  primary: AnatomicalMuscle[];
  secondary: AnatomicalMuscle[];
}

export function computeExerciseMuscles(
  exercise: Pick<Exercise, 'primaryMuscle' | 'secondaryMuscles'>,
): ExerciseMusclesResult {
  const primarySet = new Set<AnatomicalMuscle>(expandMuscleGroup(exercise.primaryMuscle));
  const secondarySet = new Set<AnatomicalMuscle>();

  for (const m of exercise.secondaryMuscles ?? []) {
    for (const expanded of expandMuscleGroup(m)) {
      if (!primarySet.has(expanded)) {
        secondarySet.add(expanded);
      }
    }
  }

  return {
    primary: Array.from(primarySet),
    secondary: Array.from(secondarySet),
  };
}

export interface MuscleTag {
  muscle: AnatomicalMuscle;
  role: 'primary' | 'secondary';
  sets: number;
}

export interface WorkoutMuscleBreakdown {
  primary: AnatomicalMuscle[];
  secondary: AnatomicalMuscle[];
  intensityByMuscle: Partial<Record<AnatomicalMuscle, number>>;
  muscleTags: MuscleTag[];
}

export function computeWorkoutsMuscles(
  workouts: Array<Pick<Workout, 'exercises'>>,
  exerciseMap: Map<string, Exercise>,
): WorkoutMuscleBreakdown {
  const primarySetCount = new Map<AnatomicalMuscle, number>();
  const secondarySetCount = new Map<AnatomicalMuscle, number>();

  for (const workout of workouts) {
    for (const wEx of workout.exercises) {
      const meta = exerciseMap.get(wEx.exerciseId);
      if (!meta) continue;

      const workingCompleted = wEx.sets.filter((s) => s.completed && s.setType !== 'warmup').length;
      const anyCompleted = wEx.sets.filter((s) => s.completed).length;
      const effectiveSets =
        workingCompleted > 0 ? workingCompleted : anyCompleted > 0 ? anyCompleted : 0;

      if (effectiveSets === 0) continue;

      const { primary, secondary } = computeExerciseMuscles(meta);
      for (const m of primary) {
        primarySetCount.set(m, (primarySetCount.get(m) ?? 0) + effectiveSets);
      }
      for (const m of secondary) {
        secondarySetCount.set(m, (secondarySetCount.get(m) ?? 0) + effectiveSets);
      }
    }
  }

  const primary: AnatomicalMuscle[] = Array.from(primarySetCount.keys());
  const secondary: AnatomicalMuscle[] = Array.from(secondarySetCount.keys()).filter(
    (m) => !primarySetCount.has(m),
  );

  const maxPrimarySets = Math.max(1, ...Array.from(primarySetCount.values()));
  const intensityByMuscle: Partial<Record<AnatomicalMuscle, number>> = {};

  for (const [m, count] of primarySetCount.entries()) {
    const ratio = count / maxPrimarySets;
    intensityByMuscle[m] = Math.round((0.76 + ratio * 0.24) * 100) / 100;
  }
  for (const m of secondary) {
    intensityByMuscle[m] = 0.45;
  }

  const muscleTags: MuscleTag[] = [
    ...primary.map((m) => ({
      muscle: m,
      role: 'primary' as const,
      sets: primarySetCount.get(m) ?? 0,
    })),
    ...secondary.map((m) => ({
      muscle: m,
      role: 'secondary' as const,
      sets: secondarySetCount.get(m) ?? 0,
    })),
  ].sort((a, b) => {
    if (a.role !== b.role) return a.role === 'primary' ? -1 : 1;
    return b.sets - a.sets;
  });

  return {
    primary,
    secondary,
    intensityByMuscle,
    muscleTags,
  };
}

export function computeWorkoutMuscles(
  workout: Pick<Workout, 'exercises'>,
  exerciseMap: Map<string, Exercise>,
): WorkoutMuscleBreakdown {
  return computeWorkoutsMuscles([workout], exerciseMap);
}
