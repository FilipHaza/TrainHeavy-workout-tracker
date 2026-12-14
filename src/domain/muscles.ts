import type { Exercise, MuscleGroup, Template, Workout } from './types';
import { countLogicalSets } from './unilateral';

export type AnatomicalMuscle = Exclude<MuscleGroup, 'full_body'>;

export const ALL_ANATOMICAL_MUSCLES: AnatomicalMuscle[] = [
  'upper_chest',
  'lower_chest',
  'front_delts',
  'side_delts',
  'rear_delts',
  'lats',
  'upper_back',
  'lower_back',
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
  front_delts: ['shoulder-side-left#1', 'shoulder-side-right#1'],
  side_delts: ['shoulder-side-left#0', 'shoulder-side-right#0'],
  rear_delts: ['deltoid-rear-left', 'deltoid-rear-right'],
  lats: [
    'lats-lower-left',
    'lats-lower-right',
    'lats-mid-left',
    'lats-mid-right',
    'lats-upper-left',
    'lats-upper-right',
  ],
  upper_back: [
    'shoulder-front-left#0',
    'shoulder-front-left#1',
    'shoulder-front-right#0',
    'shoulder-front-right#1',
    'traps-lower-left',
    'traps-lower-right',
    'traps-mid-left',
    'traps-mid-right',
    'traps-upper-left',
    'traps-upper-right',
  ],
  lower_back: [
    'lower-back-erectors-left',
    'lower-back-erectors-right',
    'lower-back-ql-left',
    'lower-back-ql-right',
  ],
  biceps: [
    'biceps-left#0',
    'biceps-left#1',
    'biceps-left#2',
    'biceps-right#0',
    'biceps-right#1',
    'biceps-right#2',
  ],
  triceps: [
    'triceps-lateral-left',
    'triceps-lateral-right',
    'triceps-long-left',
    'triceps-long-right',
  ],
  forearms: [
    'forearm-extensors-left',
    'forearm-extensors-right',
    'forearm-flexors-left',
    'forearm-flexors-right',
    'forearm-left#0',
    'forearm-left#1',
    'forearm-right#0',
    'forearm-right#1',
  ],
  abs: [
    'abs-lower-left',
    'abs-lower-right',
    'obliques-left#0',
    'obliques-left#1',
    'obliques-right#0',
    'obliques-right#1',
    'serratus-anterior-left#0',
    'serratus-anterior-right#0',
  ],
  obliques: [
    'abs-upper-left',
    'abs-upper-right',
    'obliques-left#2',
    'obliques-right#2',
    'serratus-anterior-left#1',
    'serratus-anterior-left#2',
    'serratus-anterior-left#3',
    'serratus-anterior-right#1',
    'serratus-anterior-right#2',
    'serratus-anterior-right#3',
  ],
  quads: [
    'adductors-left#0',
    'adductors-left#1',
    'adductors-right#0',
    'adductors-right#1',
    'quads-left#0',
    'quads-left#1',
    'quads-left#2',
    'quads-right#0',
    'quads-right#1',
    'quads-right#2',
  ],
  hamstrings: [
    'hamstrings-lateral-left',
    'hamstrings-lateral-right',
    'hamstrings-medial-left',
    'hamstrings-medial-right',
  ],
  glutes: [
    'gluteus-maximus-left',
    'gluteus-maximus-right',
    'gluteus-medius-left',
    'gluteus-medius-right',
  ],
  adductors: [
    'hip-flexor-left#0',
    'hip-flexor-left#1',
    'hip-flexor-right#0',
    'hip-flexor-right#1',
  ],
  calves: [
    'calves-gastroc-lateral-left',
    'calves-gastroc-lateral-right',
    'calves-gastroc-medial-left',
    'calves-gastroc-medial-right',
    'calves-soleus-left',
    'calves-soleus-right',
    'tibialis-anterior-left#0',
    'tibialis-anterior-left#1',
    'tibialis-anterior-right#0',
    'tibialis-anterior-right#1',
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
  'elbow-left',
  'elbow-right',
  'face',
  'foot-back-left#0',
  'foot-back-left#1',
  'foot-back-left#2',
  'foot-back-right#0',
  'foot-back-right#1',
  'foot-back-right#2',
  'foot-left',
  'foot-right',
  'hand-back-left',
  'hand-back-right',
  'hand-left',
  'hand-right',
  'head',
  'head-back',
  'knee-back-left#0',
  'knee-back-left#1',
  'knee-back-right#0',
  'knee-back-right#1',
  'knee-left#0',
  'knee-left#1',
  'knee-left#2',
  'knee-right#0',
  'knee-right#1',
  'knee-right#2',
  'nape#0',
  'nape#1',
  'neck-left',
  'neck-right',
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

      const workingCompleted = countLogicalSets(
        wEx.sets.filter((s) => s.completed && s.setType !== 'warmup'),
      );
      const anyCompleted = countLogicalSets(wEx.sets.filter((s) => s.completed));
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

export function computeTemplateMuscles(
  template: Pick<Template, 'exercises'>,
  exerciseMap: Map<string, Exercise>,
): WorkoutMuscleBreakdown {
  const primarySetCount = new Map<AnatomicalMuscle, number>();
  const secondarySetCount = new Map<AnatomicalMuscle, number>();

  for (const tEx of template.exercises) {
    const meta = exerciseMap.get(tEx.exerciseId);
    if (!meta) continue;

    const working = tEx.sets.filter((s) => s.setType !== 'warmup').length;
    const effectiveSets = working > 0 ? working : tEx.sets.length > 0 ? tEx.sets.length : 1;

    const { primary, secondary } = computeExerciseMuscles(meta);
    for (const m of primary) {
      primarySetCount.set(m, (primarySetCount.get(m) ?? 0) + effectiveSets);
    }
    for (const m of secondary) {
      secondarySetCount.set(m, (secondarySetCount.get(m) ?? 0) + effectiveSets);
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
