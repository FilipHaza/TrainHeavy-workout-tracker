import { describe, expect, it } from 'vitest';
import { buildExerciseChartSeries, estimate1RM, formatSetSummary, getAvailableChartMetrics } from '../metrics';
import { evaluateWorkoutPRs, extractExercisePRSummary, recomputeAllWorkoutPRs } from '../prEngine';
import type { TrackingType, Workout, WorkoutSet } from '../types';

function makeWorkout(params: {
  id: string;
  startedAt: string;
  exerciseId: string;
  trackingType: TrackingType;
  sets: Partial<WorkoutSet>[];
}): Workout {
  return {
    id: params.id,
    name: 'Session',
    templateId: null,
    status: 'completed',
    startedAt: params.startedAt,
    completedAt: params.startedAt,
    durationSec: 3600,
    notes: '',
    createdAt: params.startedAt,
    updatedAt: params.startedAt,
    deletedAt: null,
    exercises: [
      {
        id: `${params.id}-ex`,
        exerciseId: params.exerciseId,
        exerciseNameSnapshot: 'Exercise',
        trackingTypeSnapshot: params.trackingType,
        supersetGroupId: null,
        restSecOverride: null,
        notes: '',
        sets: params.sets.map((s, idx) => ({
          id: `${params.id}-s-${idx}`,
          setType: 'working',
          weightKg: null,
          reps: null,
          durationSec: null,
          rpe: null,
          completed: true,
          completedAt: params.startedAt,
          prFlags: [],
          ...s,
        })),
      },
    ],
  };
}

describe('metrics & no-1RM rule for bodyweight exercises', () => {
  it('computes Epley 1RM only for weight_reps', () => {
    expect(estimate1RM(100, 1, 'weight_reps')).toBe(100);
    expect(estimate1RM(100, 6, 'weight_reps')).toBe(120);
    expect(estimate1RM(20, 8, 'weighted_bodyweight')).toBeNull();
    expect(estimate1RM(20, 8, 'assisted_bodyweight')).toBeNull();
    expect(estimate1RM(null, 15, 'bodyweight_reps')).toBeNull();
    expect(estimate1RM(10, 45, 'weighted_duration')).toBeNull();
  });

  it('exposes correct chart metrics without 1RM for weighted/assisted BW', () => {
    const weightedMetrics = getAvailableChartMetrics('weighted_bodyweight').map((m) => m.key);
    expect(weightedMetrics).toEqual(['maxAddedWeight', 'maxReps']);

    const assistedMetrics = getAvailableChartMetrics('assisted_bodyweight').map((m) => m.key);
    expect(assistedMetrics).toEqual(['minAssistance', 'maxReps']);

    const weightRepsMetrics = getAvailableChartMetrics('weight_reps').map((m) => m.key);
    expect(weightRepsMetrics).toContain('est1rm');
  });

  it('builds chart series correctly for minAssistance and maxAddedWeight', () => {
    const w1 = makeWorkout({
      id: 'w1',
      startedAt: '2026-01-10T10:00:00Z',
      exerciseId: 'ex-assisted-pull-up',
      trackingType: 'assisted_bodyweight',
      sets: [{ weightKg: 25, reps: 8 }, { weightKg: 20, reps: 6 }],
    });
    const w2 = makeWorkout({
      id: 'w2',
      startedAt: '2026-01-17T10:00:00Z',
      exerciseId: 'ex-assisted-pull-up',
      trackingType: 'assisted_bodyweight',
      sets: [{ weightKg: 15, reps: 8 }],
    });

    const series = buildExerciseChartSeries(
      [
        { workoutId: w1.id, workoutName: w1.name, startedAt: w1.startedAt, exercise: w1.exercises[0] },
        { workoutId: w2.id, workoutName: w2.name, startedAt: w2.startedAt, exercise: w2.exercises[0] },
      ],
      'minAssistance',
      'assisted_bodyweight',
    );

    expect(series.map((p) => p.value)).toEqual([20, 15]);
  });
});

describe('PR engine', () => {
  it('ignores warmups and first session baseline, awards PR when strictly beaten', () => {
    const w1 = makeWorkout({
      id: 'w1',
      startedAt: '2026-02-01T10:00:00Z',
      exerciseId: 'ex-bench-press-barbell',
      trackingType: 'weight_reps',
      sets: [
        { setType: 'warmup', weightKg: 120, reps: 1 }, // warmup should NEVER count!
        { setType: 'working', weightKg: 80, reps: 8 },
      ],
    });

    const w2 = makeWorkout({
      id: 'w2',
      startedAt: '2026-02-08T10:00:00Z',
      exerciseId: 'ex-bench-press-barbell',
      trackingType: 'weight_reps',
      sets: [
        { setType: 'working', weightKg: 80, reps: 8 }, // tie -> not PR
        { setType: 'working', weightKg: 85, reps: 8 }, // beats weight, 1rm, volume!
      ],
    });

    const evaluatedW1 = evaluateWorkoutPRs(w1, []);
    expect(evaluatedW1.exercises[0].sets[0].prFlags).toEqual([]);
    expect(evaluatedW1.exercises[0].sets[1].prFlags).toEqual([]);

    const evaluatedW2 = evaluateWorkoutPRs(w2, [evaluatedW1]);
    expect(evaluatedW2.exercises[0].sets[0].prFlags).toEqual([]);
    expect(evaluatedW2.exercises[0].sets[1].prFlags).toEqual(
      expect.arrayContaining(['weight', '1rm', 'volume']),
    );
  });

  it('treats lower assistance magnitude as a weight PR for assisted_bodyweight', () => {
    const w1 = makeWorkout({
      id: 'w1',
      startedAt: '2026-02-01T10:00:00Z',
      exerciseId: 'ex-assisted-pull-up',
      trackingType: 'assisted_bodyweight',
      sets: [{ weightKg: 20, reps: 8 }],
    });
    const w2 = makeWorkout({
      id: 'w2',
      startedAt: '2026-02-08T10:00:00Z',
      exerciseId: 'ex-assisted-pull-up',
      trackingType: 'assisted_bodyweight',
      sets: [{ weightKg: 15, reps: 8 }],
    });

    const [r1, r2] = recomputeAllWorkoutPRs([w1, w2]);
    expect(r1.exercises[0].sets[0].prFlags).toEqual([]);
    expect(r2.exercises[0].sets[0].prFlags).toContain('weight');

    const summary = extractExercisePRSummary([r1, r2], 'ex-assisted-pull-up', 'assisted_bodyweight');
    expect(summary.minAssistance?.value).toBe(15);
    expect(summary.best1RM).toBeNull();
  });

  it('formats set summaries consistently across all 6 tracking types and RPE/RIR scales', () => {
    expect(
      formatSetSummary({ weightKg: 82.5, reps: 6, durationSec: null, rpe: 8.5 }, 'weight_reps', 'rpe'),
    ).toBe('82.5 kg × 6 · @8.5');
    expect(
      formatSetSummary({ weightKg: 15, reps: 8, durationSec: null, rpe: 8 }, 'weighted_bodyweight', 'rir'),
    ).toBe('+15 kg × 8 · 2 RIR');
    expect(
      formatSetSummary({ weightKg: 20, reps: 10, durationSec: null, rpe: null }, 'assisted_bodyweight', 'rpe'),
    ).toBe('-20 kg × 10');
    expect(
      formatSetSummary({ weightKg: null, reps: 12, durationSec: null, rpe: null }, 'bodyweight_reps', 'rpe'),
    ).toBe('BW × 12');
    expect(
      formatSetSummary({ weightKg: null, reps: null, durationSec: 75, rpe: null }, 'duration', 'rpe'),
    ).toBe('1:15');
    expect(
      formatSetSummary({ weightKg: 10, reps: null, durationSec: 45, rpe: 9 }, 'weighted_duration', 'rpe'),
    ).toBe('+10 kg · 45s · @9');
  });
});
