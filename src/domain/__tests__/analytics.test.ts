import { describe, expect, it } from 'vitest';
import { SEED_EXERCISES } from '../../data/seedExercises';
import {
  computeMuscleRegionDistribution,
  computeRelativeStrength,
  computeWeeklyTrends,
  findBodyweightForDate,
} from '../analytics';
import type { BodyWeightEntry, Workout } from '../types';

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

describe('Analytics & Relative Strength domain engine', () => {
  it('computes 12-week Mon-Sun trend buckets with volume, logical working sets, and sessions', () => {
    const now = new Date('2026-12-16T12:00:00');
    const w1 = makeCompletedWorkout({
      id: 'w1',
      dateKey: '2026-12-14', // current week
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

  it('distributes muscle volume across 6 macro groups without internal double counting', () => {
    const now = new Date('2026-12-16T12:00:00');
    // Barbell Bench Press has primary: lower_chest, secondary: [upper_chest, front_delts, triceps]
    // 4 working sets -> Chest gets 4.0 (not 6.0!), Shoulders gets 2.0, Arms gets 2.0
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

    // Unilateral R/L pair counts as 1 logical set
    const oldSplitSquatWorkout = makeCompletedWorkout({
      id: 'w-old',
      dateKey: '2026-09-01', // outside 30d & 90d from 2026-12-16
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
    expect(dist30.totalWeightedSets).toBe(8);
    expect(dist30.items.find((i) => i.region === 'chest')?.weightedSets).toBe(4);
    expect(dist30.items.find((i) => i.region === 'shoulders')?.weightedSets).toBe(2);
    expect(dist30.items.find((i) => i.region === 'arms')?.weightedSets).toBe(2);
    expect(dist30.items.find((i) => i.region === 'legs_glutes')).toBeUndefined();

    const distAll = computeMuscleRegionDistribution(
      [benchWorkout, oldSplitSquatWorkout],
      exerciseMap,
      'all',
      now,
    );
    expect(distAll.items.find((i) => i.region === 'legs_glutes')?.weightedSets).toBe(1);
  });

  it('pairs closest bodyweight on or before workout date and computes relative strength', () => {
    const weights: BodyWeightEntry[] = [
      {
        id: 'bw1',
        date: '2026-12-01',
        weightKg: 80,
        note: '',
        createdAt: '2026-12-01T08:00:00.000Z',
        updatedAt: '2026-12-01T08:00:00.000Z',
        deletedAt: null,
      },
      {
        id: 'bw2',
        date: '2026-12-15',
        weightKg: 82,
        note: '',
        createdAt: '2026-12-15T08:00:00.000Z',
        updatedAt: '2026-12-15T08:00:00.000Z',
        deletedAt: null,
      },
    ];

    expect(findBodyweightForDate(weights, '2026-12-10')?.weightKg).toBe(80);
    expect(findBodyweightForDate(weights, '2026-11-20')?.weightKg).toBe(80); // fallback to closest

    const workout = makeCompletedWorkout({
      id: 'w-rel',
      dateKey: '2026-12-10',
      exercises: [
        {
          id: 'we-pull',
          exerciseId: 'ex-weighted-pull-up',
          exerciseNameSnapshot: 'Weighted Pull-Up',
          trackingTypeSnapshot: 'weighted_bodyweight',
          supersetGroupId: null,
          restSecOverride: null,
          notes: '',
          sets: [
            {
              id: 's1',
              setType: 'working',
              weightKg: 40,
              reps: 1,
              durationSec: null,
              rpe: 9,
              completed: true,
              completedAt: null,
              prFlags: [],
            },
          ],
        },
        {
          id: 'we-bench',
          exerciseId: 'ex-bench-press-barbell',
          exerciseNameSnapshot: 'Barbell Bench Press',
          trackingTypeSnapshot: 'weight_reps',
          supersetGroupId: null,
          restSecOverride: null,
          notes: '',
          sets: [
            {
              id: 's2',
              setType: 'working',
              weightKg: 100,
              reps: 1,
              durationSec: null,
              rpe: 9.5,
              completed: true,
              completedAt: null,
              prFlags: [],
            },
          ],
        },
      ],
    });

    const rel = computeRelativeStrength([workout], weights, exerciseMap);
    expect(rel).toHaveLength(2);
    // Bench is pinned before Weighted Pull-Up in benchmark order
    expect(rel[0].exerciseId).toBe('ex-bench-press-barbell');
    expect(rel[0].ratio).toBe(1.25); // 100 / 80
    expect(rel[1].exerciseId).toBe('ex-weighted-pull-up');
    expect(rel[1].est1rmKg).toBe(120); // 80 + 40
    expect(rel[1].ratio).toBe(1.5); // 120 / 80
  });
});
