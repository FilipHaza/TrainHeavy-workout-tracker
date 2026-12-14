import { BACK_MUSCLES, FRONT_MUSCLES } from 'body-muscles';
import { describe, expect, it } from 'vitest';
import { SEED_EXERCISES } from '../../data/seedExercises';
import {
  ALL_ANATOMICAL_MUSCLES,
  BODY_MUSCLE_SVG_MAP,
  computeExerciseMuscles,
  computeWorkoutMuscles,
  computeWorkoutsMuscles,
  normalizeExerciseMuscles,
} from '../muscles';
import type { Workout } from '../types';

describe('granular 17-muscle taxonomy & body-muscles SVG mapping', () => {
  const exerciseMap = new Map(SEED_EXERCISES.map((e) => [e.id, e]));

  it('maps every one of the 17 anatomical muscles to valid body-muscles SVG path IDs', () => {
    const validSvgIds = new Set([...FRONT_MUSCLES, ...BACK_MUSCLES].map((m) => m.id));
    expect(ALL_ANATOMICAL_MUSCLES).toHaveLength(17);

    for (const muscle of ALL_ANATOMICAL_MUSCLES) {
      const ids = BODY_MUSCLE_SVG_MAP[muscle];
      expect(ids.length).toBeGreaterThan(0);
      for (const id of ids) {
        expect(validSvgIds.has(id)).toBe(true);
      }
    }
  });

  it('expands full_body into all 17 anatomical muscles and deduplicates secondary', () => {
    const res = computeExerciseMuscles({
      primaryMuscle: 'full_body',
      secondaryMuscles: ['glutes', 'abs'],
    });
    expect(res.primary).toEqual(ALL_ANATOMICAL_MUSCLES);
    expect(res.secondary).toEqual([]);
  });

  it('normalizes legacy v1 muscle groups (chest, shoulders, core, back) cleanly', () => {
    expect(normalizeExerciseMuscles('chest', ['shoulders', 'triceps'])).toEqual({
      primaryMuscle: 'lower_chest',
      secondaryMuscles: ['upper_chest', 'front_delts', 'side_delts', 'triceps'],
    });
    expect(normalizeExerciseMuscles('back', ['core'])).toEqual({
      primaryMuscle: 'lats',
      secondaryMuscles: ['upper_back', 'abs', 'obliques'],
    });
  });

  it('splits back into lats/upper_back, chest into upper/lower, shoulders into 3 heads, core into abs/obliques, and supports adductors', () => {
    expect(exerciseMap.get('ex-incline-bench-barbell')?.primaryMuscle).toBe('upper_chest');
    expect(exerciseMap.get('ex-bench-press-barbell')?.primaryMuscle).toBe('lower_chest');
    expect(exerciseMap.get('ex-ohp-barbell')?.primaryMuscle).toBe('front_delts');
    expect(exerciseMap.get('ex-lateral-raise-db')?.primaryMuscle).toBe('side_delts');
    expect(exerciseMap.get('ex-rear-delt-fly')?.primaryMuscle).toBe('rear_delts');
    expect(exerciseMap.get('ex-pull-up')?.primaryMuscle).toBe('lats');
    expect(exerciseMap.get('ex-barbell-row')?.primaryMuscle).toBe('upper_back');
    expect(exerciseMap.get('ex-plank')?.primaryMuscle).toBe('abs');
    expect(exerciseMap.get('ex-side-plank')?.primaryMuscle).toBe('obliques');
    expect(exerciseMap.get('ex-hip-adduction-machine')?.primaryMuscle).toBe('adductors');
  });

  it('aggregates muscles across single and multi-workout weekly ranges', () => {
    const w1: Pick<Workout, 'exercises'> = {
      exercises: [
        {
          id: 'wex-1',
          exerciseId: 'ex-incline-bench-barbell',
          exerciseNameSnapshot: 'Incline Barbell Bench Press',
          trackingTypeSnapshot: 'weight_reps',
          supersetGroupId: null,
          restSecOverride: null,
          notes: '',
          sets: [
            {
              id: 's1',
              setType: 'working',
              weightKg: 70,
              reps: 8,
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

    const w2: Pick<Workout, 'exercises'> = {
      exercises: [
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
              id: 's2',
              setType: 'working',
              weightKg: 15,
              reps: 6,
              durationSec: null,
              rpe: 8,
              completed: true,
              completedAt: null,
              prFlags: [],
            },
            {
              id: 's3',
              setType: 'working',
              weightKg: 15,
              reps: 6,
              durationSec: null,
              rpe: 8.5,
              completed: true,
              completedAt: null,
              prFlags: [],
            },
          ],
        },
      ],
    };

    const single = computeWorkoutMuscles(w1, exerciseMap);
    expect(single.primary).toEqual(['upper_chest']);
    expect(single.secondary).toEqual(expect.arrayContaining(['lower_chest', 'front_delts', 'triceps']));

    const weekly = computeWorkoutsMuscles([w1, w2], exerciseMap);
    expect(weekly.primary).toEqual(expect.arrayContaining(['upper_chest', 'lats']));
    expect(weekly.secondary).toEqual(expect.arrayContaining(['upper_back', 'biceps', 'forearms']));
    expect(weekly.muscleTags.find((t) => t.muscle === 'lats')?.sets).toBe(2);
  });
});
