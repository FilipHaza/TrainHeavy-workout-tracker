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
  upper_chest: ['upper-chest-left', 'upper-chest-right'],
  lower_chest: ['lower-chest-left', 'lower-chest-right'],
  front_delts: ['front-delt-left', 'front-delt-right'],
  side_delts: ['side-delt-left', 'side-delt-right'],
  rear_delts: ['rear-delt-left', 'rear-delt-right'],
  lats: ['lats-front-left', 'lats-front-right', 'lats-back-left', 'lats-back-right'],
  upper_back: [
    'upper-trap-front-left',
    'upper-trap-front-right',
    'trap-back-left',
    'trap-back-right',
    'infraspinatus-left',
    'infraspinatus-right',
    'teres-upper-left',
    'teres-upper-right',
    'teres-lower-left',
    'teres-lower-right',
  ],
  lower_back: ['lower-back-erector-left', 'lower-back-erector-right'],
  biceps: [
    'biceps-outer-left',
    'biceps-outer-right',
    'biceps-inner-left',
    'biceps-inner-right',
    'brachialis-left',
    'brachialis-right',
  ],
  triceps: [
    'triceps-lateral-left',
    'triceps-lateral-right',
    'triceps-outer-left',
    'triceps-outer-right',
    'triceps-long-left',
    'triceps-long-right',
    'triceps-medial-left',
    'triceps-medial-right',
  ],
  forearms: [
    'forearm-front-outer-left',
    'forearm-front-outer-right',
    'forearm-front-inner-left',
    'forearm-front-inner-right',
    'forearm-front-mid-left',
    'forearm-front-mid-right',
    'forearm-front-lower-left',
    'forearm-front-lower-right',
    'forearm-back-outer-left',
    'forearm-back-outer-right',
    'forearm-back-mid-left',
    'forearm-back-mid-right',
    'forearm-back-lower-left',
    'forearm-back-lower-right',
    'forearm-back-extensor-left',
    'forearm-back-extensor-right',
  ],
  abs: [
    'abs-1-left',
    'abs-1-right',
    'abs-2-left',
    'abs-2-right',
    'abs-3-left',
    'abs-3-right',
    'abs-4-left',
    'abs-4-right',
  ],
  obliques: [
    'serratus-1-left',
    'serratus-1-right',
    'serratus-2-left',
    'serratus-2-right',
    'serratus-3-left',
    'serratus-3-right',
    'serratus-4-left',
    'serratus-4-right',
    'serratus-5-left',
    'serratus-5-right',
    'obliques-upper-left',
    'obliques-upper-right',
    'obliques-mid-left',
    'obliques-mid-right',
    'obliques-lower-left',
    'obliques-lower-right',
    'obliques-back-left',
    'obliques-back-right',
  ],
  quads: [
    'quads-tfl-left',
    'quads-tfl-right',
    'quads-sartorius-left',
    'quads-sartorius-right',
    'quads-rectus-left',
    'quads-rectus-right',
    'quads-vastus-lat-left',
    'quads-vastus-lat-right',
    'quads-vastus-med-left',
    'quads-vastus-med-right',
    'quads-back-lat-left',
    'quads-back-lat-right',
  ],
  hamstrings: [
    'hamstrings-medial-left',
    'hamstrings-medial-right',
    'hamstrings-lateral-left',
    'hamstrings-lateral-right',
    'hamstrings-lower-left',
    'hamstrings-lower-right',
  ],
  glutes: [
    'glutes-medius-left',
    'glutes-medius-right',
    'glutes-maximus-left',
    'glutes-maximus-right',
  ],
  adductors: [
    'adductors-1-left',
    'adductors-1-right',
    'adductors-2-left',
    'adductors-2-right',
    'adductors-3-left',
    'adductors-3-right',
    'adductors-4-left',
    'adductors-4-right',
    'adductors-back-left',
    'adductors-back-right',
  ],
  calves: [
    'calves-front-outer-left',
    'calves-front-outer-right',
    'calves-front-tibialis-left',
    'calves-front-tibialis-right',
    'calves-front-inner-left',
    'calves-front-inner-right',
    'calves-front-lower-left',
    'calves-front-lower-right',
    'calves-gastroc-lat-left',
    'calves-gastroc-lat-right',
    'calves-gastroc-med-left',
    'calves-gastroc-med-right',
    'calves-soleus-left',
    'calves-soleus-right',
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
  'head-front',
  'neck-center-front',
  'clavicle-left',
  'clavicle-right',
  'neck-left',
  'neck-right',
  'wrist-front-left',
  'wrist-front-right',
  'hand-front-left',
  'hand-front-right',
  'knee-front-left',
  'knee-front-right',
  'foot-front-left',
  'foot-front-right',
  'head-back',
  'nape-left',
  'nape-right',
  'elbow-left',
  'elbow-right',
  'hand-back-left',
  'hand-back-right',
  'glute-fold-left',
  'glute-fold-right',
  'knee-back-left',
  'knee-back-right',
  'foot-back-left',
  'foot-back-right',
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

function finalizeMuscleBreakdown(
  primarySetCount: Map<AnatomicalMuscle, number>,
  secondarySetCount: Map<AnatomicalMuscle, number>,
): WorkoutMuscleBreakdown {
  const primary: AnatomicalMuscle[] = Array.from(primarySetCount.keys());
  const secondary: AnatomicalMuscle[] = Array.from(secondarySetCount.keys()).filter(
    (m) => !primarySetCount.has(m),
  );

  let maxPrimarySets = 1;
  for (const count of primarySetCount.values()) {
    if (count > maxPrimarySets) maxPrimarySets = count;
  }
  const intensityByMuscle: Partial<Record<AnatomicalMuscle, number>> = {};

  for (const [m, count] of primarySetCount.entries()) {
    const ratio = count / maxPrimarySets;
    intensityByMuscle[m] = Math.round((0.76 + ratio * 0.24) * 100) / 100;
  }
  for (const m of secondary) {
    intensityByMuscle[m] = 0.65;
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
      const effectiveSets =
        workingCompleted > 0
          ? workingCompleted
          : countLogicalSets(wEx.sets.filter((s) => s.completed));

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

  return finalizeMuscleBreakdown(primarySetCount, secondarySetCount);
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

    let working = 0;
    for (const s of tEx.sets) {
      if (s.setType !== 'warmup') working += 1;
    }
    const effectiveSets = working > 0 ? working : tEx.sets.length > 0 ? tEx.sets.length : 1;

    const { primary, secondary } = computeExerciseMuscles(meta);
    for (const m of primary) {
      primarySetCount.set(m, (primarySetCount.get(m) ?? 0) + effectiveSets);
    }
    for (const m of secondary) {
      secondarySetCount.set(m, (secondarySetCount.get(m) ?? 0) + effectiveSets);
    }
  }

  return finalizeMuscleBreakdown(primarySetCount, secondarySetCount);
}
