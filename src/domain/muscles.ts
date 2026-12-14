import type { Exercise, MuscleGroup, Workout } from './types';

export type AnatomicalMuscle = Exclude<MuscleGroup, 'full_body'>;

export const ALL_ANATOMICAL_MUSCLES: AnatomicalMuscle[] = [
  'chest',
  'back',
  'shoulders',
  'biceps',
  'triceps',
  'forearms',
  'core',
  'quads',
  'hamstrings',
  'glutes',
  'calves',
];

export function expandMuscleGroup(muscle: MuscleGroup): AnatomicalMuscle[] {
  if (muscle === 'full_body') {
    return ALL_ANATOMICAL_MUSCLES;
  }
  return [muscle];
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

export function computeWorkoutMuscles(
  workout: Pick<Workout, 'exercises'>,
  exerciseMap: Map<string, Exercise>,
): WorkoutMuscleBreakdown {
  const primarySetCount = new Map<AnatomicalMuscle, number>();
  const secondarySetCount = new Map<AnatomicalMuscle, number>();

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
