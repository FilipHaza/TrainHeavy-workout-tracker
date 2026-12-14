import { describe, expect, it } from 'vitest';
import { SEED_EXERCISES } from '../../data/seedExercises';
import {
  ALL_ANATOMICAL_MUSCLES,
  computeExerciseMuscles,
  computeWorkoutMuscles,
} from '../muscles';
import type { Workout } from '../types';

describe('muscle expansion & workout aggregation', () => {
  const exerciseMap = new Map(SEED_EXERCISES.map((e) => [e.id, e]));

  it('expands full_body into all anatomical muscles and deduplicates secondary against primary', () => {
    const res = computeExerciseMuscles({
      primaryMuscle: 'full_body',
      secondaryMuscles: ['glutes', 'core'],
    });
    expect(res.primary).toEqual(ALL_ANATOMICAL_MUSCLES);
    expect(res.secondary).toEqual([]);
  });

  it('returns distinct primary and secondary muscles for bench press', () => {
    const bench = exerciseMap.get('ex-bench-press-barbell')!;
    const res = computeExerciseMuscles(bench);
    expect(res.primary).toEqual(['chest']);
    expect(res.secondary).toEqual(['triceps', 'shoulders']);
  });

  it('aggregates muscles worked across a multi-exercise workout and prioritizes primary role', () => {
    const workout: Pick<Workout, 'exercises'> = {
      exercises: [
        {
          id: 'wex-1',
          exerciseId: 'ex-bench-press-barbell',
          exerciseNameSnapshot: 'Barbell Bench Press',
          trackingTypeSnapshot: 'weight_reps',
          supersetGroupId: null,
          restSecOverride: null,
          notes: '',
          sets: [
            {
              id: 's0',
              setType: 'warmup',
              weightKg: 40,
              reps: 10,
              durationSec: null,
              rpe: null,
              completed: true,
              completedAt: null,
              prFlags: [],
            },
            {
              id: 's1',
              setType: 'working',
              weightKg: 80,
              reps: 8,
              durationSec: null,
              rpe: 8,
              completed: true,
              completedAt: null,
              prFlags: [],
            },
            {
              id: 's2',
              setType: 'working',
              weightKg: 80,
              reps: 8,
              durationSec: null,
              rpe: 8.5,
              completed: true,
              completedAt: null,
              prFlags: [],
            },
          ],
        },
        {
          id: 'wex-2',
          exerciseId: 'ex-weighted-pull-up',
          exerciseNameSnapshot: 'Weighted Pull-Up',
          trackingTypeSnapshot: 'weighted_bodyweight',
          supersetGroupId: null,
          restSecOverride: null,
          notes: '',
          sets: [
            {
              id: 's3',
              setType: 'working',
              weightKg: 15,
              reps: 6,
              durationSec: null,
              rpe: 8,
              completed: true,
              completedAt: null,
              prFlags: [],
            },
          ],
        },
        {
          id: 'wex-3',
          exerciseId: 'ex-triceps-pushdown',
          exerciseNameSnapshot: 'Cable Triceps Pushdown',
          trackingTypeSnapshot: 'weight_reps',
          supersetGroupId: null,
          restSecOverride: null,
          notes: '',
          sets: [
            {
              id: 's4',
              setType: 'working',
              weightKg: 25,
              reps: 12,
              durationSec: null,
              rpe: 8,
              completed: true,
              completedAt: null,
              prFlags: [],
            },
          ],
        },
      ],
    };

    const breakdown = computeWorkoutMuscles(workout, exerciseMap);

    // Triceps is secondary for Bench Press AND primary for Pushdown -> must be primary!
    expect(breakdown.primary).toEqual(expect.arrayContaining(['chest', 'back', 'triceps']));
    expect(breakdown.secondary).not.toContain('triceps');
    expect(breakdown.secondary).toEqual(expect.arrayContaining(['shoulders', 'biceps', 'forearms']));

    const chestTag = breakdown.muscleTags.find((t) => t.muscle === 'chest');
    expect(chestTag).toEqual({ muscle: 'chest', role: 'primary', sets: 2 });
  });
});
