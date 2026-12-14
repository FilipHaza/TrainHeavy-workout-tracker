import { describe, expect, it } from 'vitest';
import { SEED_EXERCISES } from '../../data/seedExercises';
import { ALL_SPLIT_BODY_PATHS, SPLIT_BACK_PATHS, SPLIT_FRONT_PATHS } from '../bodyPaths';
import {
  ALL_ANATOMICAL_MUSCLES,
  BODY_MUSCLE_SVG_MAP,
  COSMETIC_SVG_IDS,
  computeExerciseMuscles,
  computeWorkoutMuscles,
  computeWorkoutsMuscles,
  normalizeExerciseMuscles,
} from '../muscles';
import type { Workout } from '../types';

describe('granular 18-muscle taxonomy & custom split body-muscles SVG mapping', () => {
  const exerciseMap = new Map(SEED_EXERCISES.map((e) => [e.id, e]));

  it('maps every one of the 18 anatomical muscles and 32 cosmetic parts across all 130 split SVG subpaths with no gaps or duplicates', () => {
    expect(SPLIT_FRONT_PATHS).toHaveLength(74);
    expect(SPLIT_BACK_PATHS).toHaveLength(56);
    expect(ALL_SPLIT_BODY_PATHS).toHaveLength(130);
    expect(ALL_ANATOMICAL_MUSCLES).toHaveLength(18);
    expect(ALL_ANATOMICAL_MUSCLES).toContain('lower_back');

    const validSvgIds = new Set(ALL_SPLIT_BODY_PATHS.map((m) => m.id));
    const assigned = new Map<string, string>();

    for (const muscle of ALL_ANATOMICAL_MUSCLES) {
      const ids = BODY_MUSCLE_SVG_MAP[muscle];
      expect(ids.length).toBeGreaterThan(0);
      for (const id of ids) {
        expect(validSvgIds.has(id)).toBe(true);
        expect(assigned.has(id)).toBe(false);
        assigned.set(id, muscle);
      }
    }

    for (const id of COSMETIC_SVG_IDS) {
      expect(validSvgIds.has(id)).toBe(true);
      expect(assigned.has(id)).toBe(false);
      assigned.set(id, 'cosmetic');
    }

    expect(assigned.size).toBe(130);
  });

  it('expands full_body into all 18 anatomical muscles and deduplicates secondary', () => {
    const res = computeExerciseMuscles({
      primaryMuscle: 'full_body',
      secondaryMuscles: ['glutes', 'abs', 'lower_back'],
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

  it('splits chest, shoulders, back (lats/upper_back/lower_back), core, and supports adductors', () => {
    expect(exerciseMap.get('ex-incline-bench-barbell')?.primaryMuscle).toBe('upper_chest');
    expect(exerciseMap.get('ex-bench-press-barbell')?.primaryMuscle).toBe('lower_chest');
    expect(exerciseMap.get('ex-ohp-barbell')?.primaryMuscle).toBe('front_delts');
    expect(exerciseMap.get('ex-lateral-raise-db')?.primaryMuscle).toBe('side_delts');
    expect(exerciseMap.get('ex-rear-delt-fly')?.primaryMuscle).toBe('rear_delts');
    expect(exerciseMap.get('ex-pull-up')?.primaryMuscle).toBe('lats');
    expect(exerciseMap.get('ex-barbell-row')?.primaryMuscle).toBe('upper_back');
    expect(exerciseMap.get('ex-back-extension')?.primaryMuscle).toBe('lower_back');
    expect(exerciseMap.get('ex-good-morning')?.primaryMuscle).toBe('lower_back');
    expect(exerciseMap.get('ex-deadlift-barbell')?.secondaryMuscles).toContain('lower_back');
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
