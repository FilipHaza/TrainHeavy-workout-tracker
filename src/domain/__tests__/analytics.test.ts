import { describe, expect, it } from 'vitest';
import { SEED_EXERCISES } from '../../data/seedExercises';
import {
  computeMuscleRegionDistribution,
  computeWeeklyTrends,
  MACRO_MUSCLE_ORDER,
} from '../analytics';
import type { Workout } from '../types';

const exerciseMap = new Map(SEED_EXERCISES.map((e) => [e.id, e]));

function makeCompletedWorkout(params: {
  id: string;
  dateKey: string;
  exercises: Workout['exercises'];
}): Workout {
  return {
    id: params.id,
    name: 'Workout',
    templateId: null,
    status: 'completed',
    startedAt: `${params.dateKey}T10:00:00.000Z`,
    completedAt: `${params.dateKey}T11:00:00.000Z`,
    durationSec: 3600,
    notes: '',
    createdAt: `${params.dateKey}T10:00:00.000Z`,
    updatedAt: `${params.dateKey}T11:00:00.000Z`,
    deletedAt: null,
    exercises: params.exercises,
  };
}

describe('Analytics & Work Distribution domain engine', () => {
  it('computes 12-week Mon-Sun trend buckets with volume, logical working sets, and sessions', () => {
    const now = new Date('2026-12-16T12:00:00');
    const w1 = makeCompletedWorkout({
      id: 'w1',
      dateKey: '2026-12-14',
      exercises: [
        {
          id: 'we1',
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
              reps: 8,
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
              reps: 5,
              durationSec: null,
              rpe: 8,
              completed: true,
              completedAt: null,
              prFlags: [],
            },
          ],
        },
      ],
    });

    const trends = computeWeeklyTrends([w1], 12, now);
    expect(trends).toHaveLength(12);
    const currentWeek = trends[trends.length - 1];
    expect(currentWeek.weekStartKey).toBe('2026-12-14');
    expect(currentWeek.sessions).toBe(1);
    expect(currentWeek.workingSets).toBe(1);
    expect(currentWeek.volumeKg).toBe(400);
  });

  it('always returns all 6 macro muscle groups (including 0 sets) without internal double counting', () => {
    const now = new Date('2026-12-16T12:00:00');
    const benchWorkout = makeCompletedWorkout({
      id: 'w-bench',
      dateKey: '2026-12-15',
      exercises: [
        {
          id: 'we1',
          exerciseId: 'ex-bench-press-barbell',
          exerciseNameSnapshot: 'Barbell Bench Press',
          trackingTypeSnapshot: 'weight_reps',
          supersetGroupId: null,
          restSecOverride: null,
          notes: '',
          sets: [1, 2, 3, 4].map((n) => ({
            id: `s${n}`,
            setType: 'working',
            weightKg: 80,
            reps: 8,
            durationSec: null,
            rpe: 8,
            completed: true,
            completedAt: null,
            prFlags: [],
          })),
        },
      ],
    });

    const oldSplitSquatWorkout = makeCompletedWorkout({
      id: 'w-old',
      dateKey: '2026-09-01',
      exercises: [
        {
          id: 'we2',
          exerciseId: 'ex-bulgarian-split-squat',
          exerciseNameSnapshot: 'Bulgarian Split Squat',
          trackingTypeSnapshot: 'weight_reps',
          supersetGroupId: null,
          restSecOverride: null,
          notes: '',
          isUnilateral: true,
          sets: [
            {
              id: 'sr',
              setType: 'working',
              side: 'R',
              pairId: 'p1',
              weightKg: 20,
              reps: 10,
              durationSec: null,
              rpe: null,
              completed: true,
              completedAt: null,
              prFlags: [],
            },
            {
              id: 'sl',
              setType: 'working',
              side: 'L',
              pairId: 'p1',
              weightKg: 20,
              reps: 10,
              durationSec: null,
              rpe: null,
              completed: true,
              completedAt: null,
              prFlags: [],
            },
          ],
        },
      ],
    });

    const dist30 = computeMuscleRegionDistribution(
      [benchWorkout, oldSplitSquatWorkout],
      exerciseMap,
      '30d',
      now,
    );
    expect(dist30.items).toHaveLength(MACRO_MUSCLE_ORDER.length);
    expect(dist30.totalWeightedSets).toBe(8);
    expect(dist30.items.find((i) => i.region === 'chest')?.weightedSets).toBe(4);
    expect(dist30.items.find((i) => i.region === 'shoulders')?.weightedSets).toBe(2);
    expect(dist30.items.find((i) => i.region === 'arms')?.weightedSets).toBe(2);
    expect(dist30.items.find((i) => i.region === 'legs_glutes')?.weightedSets).toBe(0);
    expect(dist30.items.find((i) => i.region === 'back')?.weightedSets).toBe(0);
    expect(dist30.items.find((i) => i.region === 'core')?.weightedSets).toBe(0);

    const distAll = computeMuscleRegionDistribution(
      [benchWorkout, oldSplitSquatWorkout],
      exerciseMap,
      'all',
      now,
    );
    expect(distAll.items).toHaveLength(MACRO_MUSCLE_ORDER.length);
    expect(distAll.items.find((i) => i.region === 'legs_glutes')?.weightedSets).toBe(1);

    const distEmpty = computeMuscleRegionDistribution([], exerciseMap, '30d', now);
    expect(distEmpty.items).toHaveLength(MACRO_MUSCLE_ORDER.length);
    expect(distEmpty.totalWeightedSets).toBe(0);
    expect(distEmpty.items.every((i) => i.weightedSets === 0 && i.percentage === 0)).toBe(true);
  });
});
