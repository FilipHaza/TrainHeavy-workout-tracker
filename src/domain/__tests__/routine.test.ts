import { describe, expect, it } from 'vitest';
import {
  addDaysToDateKey,
  computeStreakStats,
  createDefaultWeeklyRoutine,
  getDayPlan,
  getEffectiveWeeklyGoal,
  getWeekdayIndex,
  isEffectiveRestDay,
  materializeScheduledRestDays,
} from '../routine';
import type { RestDayRecord, Template, WeeklyRoutine, Workout } from '../types';

function makeWorkout(dateKey: string, id = `w-${dateKey}`): Workout {
  return {
    id,
    name: 'Session',
    templateId: null,
    status: 'completed',
    startedAt: `${dateKey}T10:00:00.000Z`,
    completedAt: `${dateKey}T11:00:00.000Z`,
    durationSec: 3600,
    notes: '',
    exercises: [],
    createdAt: `${dateKey}T10:00:00.000Z`,
    updatedAt: `${dateKey}T11:00:00.000Z`,
    deletedAt: null,
  };
}

function makeRoutine(enabled = true, lastEvaluatedDate: string | null = '2026-12-07'): WeeklyRoutine {
  const base = createDefaultWeeklyRoutine();
  return {
    ...base,
    enabled,
    lastEvaluatedDate,
  };
}

describe('Weekly Routine, Rest Days & Streak', () => {
  it('maps weekday indices Monday=0 through Sunday=6', () => {
    // 2026-12-14 is Monday
    expect(getWeekdayIndex('2026-12-14')).toBe(0);
    expect(getWeekdayIndex('2026-12-15')).toBe(1);
    expect(getWeekdayIndex('2026-12-16')).toBe(2);
    expect(getWeekdayIndex('2026-12-20')).toBe(6);
    expect(addDaysToDateKey('2026-12-14', 6)).toBe('2026-12-20');
  });

  it('starts fresh on initial enable without backfilling past days', () => {
    const routine = makeRoutine(true, null);
    const res = materializeScheduledRestDays({
      routine,
      restDayLog: {},
      completedDateKeys: new Set(),
      todayKey: '2026-12-16',
      nowIso: '2026-12-16T08:00:00.000Z',
    });

    expect(res.changed).toBe(true);
    expect(res.nextRoutine?.lastEvaluatedDate).toBe('2026-12-16');
    expect(Object.keys(res.nextRestDayLog)).toHaveLength(0);
  });

  it('materializes elapsed scheduled rest days idempotently, respecting tombstones and workouts', () => {
    // Default routine has Wed(2), Fri(4), Sat(5), Sun(6) as rest
    // Range: 2026-12-07 (Mon) .. 2026-12-13 (Sun), todayKey = 2026-12-14 (Mon)
    const routine = makeRoutine(true, '2026-12-07');
    const existingLog: Record<string, RestDayRecord> = {
      // User explicitly removed rest day on Fri 2026-12-11
      '2026-12-11': { active: false, source: 'manual', updatedAt: '2026-12-11T12:00:00.000Z' },
    };
    // User worked out on Sat 2026-12-12 even though it was scheduled rest
    const completedDateKeys = new Set(['2026-12-12']);

    const first = materializeScheduledRestDays({
      routine,
      restDayLog: existingLog,
      completedDateKeys,
      todayKey: '2026-12-14',
      nowIso: '2026-12-14T08:00:00.000Z',
    });

    expect(first.changed).toBe(true);
    expect(first.nextRoutine?.lastEvaluatedDate).toBe('2026-12-14');
    // Wed 12-09 and Sun 12-13 materialized
    expect(first.nextRestDayLog['2026-12-09']?.active).toBe(true);
    expect(first.nextRestDayLog['2026-12-09']?.source).toBe('routine');
    expect(first.nextRestDayLog['2026-12-13']?.active).toBe(true);
    // Tombstone preserved, workout day not overwritten
    expect(first.nextRestDayLog['2026-12-11']?.active).toBe(false);
    expect(first.nextRestDayLog['2026-12-12']).toBeUndefined();

    // Second run on same day is a no-op
    const second = materializeScheduledRestDays({
      routine: first.nextRoutine,
      restDayLog: first.nextRestDayLog,
      completedDateKeys,
      todayKey: '2026-12-14',
      nowIso: '2026-12-14T09:00:00.000Z',
    });
    expect(second.changed).toBe(false);
  });

  it('keeps past materialized rest days immutable when routine is edited or disabled', () => {
    const restDayLog: Record<string, RestDayRecord> = {
      '2026-12-09': { active: true, source: 'routine', updatedAt: '2026-12-10T00:00:00.000Z' },
    };
    const disabledRoutine = makeRoutine(false, null);

    // Past logged rest day stays true even with routine disabled
    expect(
      isEffectiveRestDay('2026-12-09', {
        restDayLog,
        routine: disabledRoutine,
        todayKey: '2026-12-16',
      }),
    ).toBe(true);

    // Future day does not use disabled routine
    expect(
      isEffectiveRestDay('2026-12-18', {
        restDayLog,
        routine: disabledRoutine,
        todayKey: '2026-12-16',
      }),
    ).toBe(false);
  });

  it('computes pause-model streak with rest bridging, today grace period, and 7-day safeguard', () => {
    const restDayLog: Record<string, RestDayRecord> = {
      '2026-12-12': { active: true, source: 'manual', updatedAt: '2026-12-12T10:00:00.000Z' },
    };
    const workouts = [makeWorkout('2026-12-11'), makeWorkout('2026-12-13')];

    // Today is 2026-12-14 (no workout yet -> grace period checks yesterday 12-13 -> bridges 12-12 -> 12-11)
    const graceStats = computeStreakStats({
      completedWorkouts: workouts,
      settings: { weeklyRoutine: makeRoutine(false, null), weeklyGoalWorkouts: 3, restDayLog },
      todayKey: '2026-12-14',
    });
    expect(graceStats.currentStreak).toBe(2);
    expect(graceStats.longestStreak).toBe(2);
    expect(graceStats.isRestBridgedToday).toBe(false);

    // If today is a scheduled/manual rest day, isRestBridgedToday is true
    const restTodayStats = computeStreakStats({
      completedWorkouts: workouts,
      settings: {
        weeklyRoutine: makeRoutine(false, null),
        weeklyGoalWorkouts: 3,
        restDayLog: {
          ...restDayLog,
          '2026-12-14': { active: true, source: 'manual', updatedAt: '2026-12-14T08:00:00.000Z' },
        },
      },
      todayKey: '2026-12-14',
    });
    expect(restTodayStats.currentStreak).toBe(2);
    expect(restTodayStats.isRestBridgedToday).toBe(true);

    // 7 consecutive rest days reset the streak
    const sevenRestLog: Record<string, RestDayRecord> = {};
    for (let i = 1; i <= 7; i += 1) {
      const k = addDaysToDateKey('2026-12-10', i);
      sevenRestLog[k] = { active: true, source: 'manual', updatedAt: `${k}T08:00:00.000Z` };
    }
    const resetStats = computeStreakStats({
      completedWorkouts: [makeWorkout('2026-12-10')],
      settings: { weeklyRoutine: makeRoutine(false, null), weeklyGoalWorkouts: 3, restDayLog: sevenRestLog },
      todayKey: '2026-12-17',
    });
    expect(resetStats.currentStreak).toBe(0);
    expect(resetStats.longestStreak).toBe(1);

    // Rest-only history with 0 workouts returns 0
    const zeroStats = computeStreakStats({
      completedWorkouts: [],
      settings: { weeklyRoutine: makeRoutine(false, null), weeklyGoalWorkouts: 3, restDayLog: sevenRestLog },
      todayKey: '2026-12-17',
    });
    expect(zeroStats.currentStreak).toBe(0);
    expect(zeroStats.longestStreak).toBe(0);
  });

  it('derives effective weekly goal, weekly streak, and 8-week average', () => {
    const routineOn = makeRoutine(true, '2026-12-14'); // 3 workout days in default
    expect(getEffectiveWeeklyGoal({ weeklyRoutine: routineOn, weeklyGoalWorkouts: 5 })).toBe(3);
    expect(getEffectiveWeeklyGoal({ weeklyRoutine: { ...routineOn, enabled: false }, weeklyGoalWorkouts: 5 })).toBe(5);

    const workouts = [
      // Week of 2026-12-07 (3 sessions -> meets goal 3)
      makeWorkout('2026-12-07'),
      makeWorkout('2026-12-08'),
      makeWorkout('2026-12-10'),
      // Week of 2026-12-14 (2 sessions so far, today is Wed 2026-12-16)
      makeWorkout('2026-12-14'),
      makeWorkout('2026-12-15'),
    ];
    const stats = computeStreakStats({
      completedWorkouts: workouts,
      settings: { weeklyRoutine: routineOn, weeklyGoalWorkouts: 4, restDayLog: {} },
      todayKey: '2026-12-16',
    });
    expect(stats.weeklyCompleted).toBe(2);
    expect(stats.weeklyGoal).toBe(3);
    expect(stats.weeklyStreak).toBe(1); // Previous full week met goal
    expect(stats.avgWorkoutsPerWeek).toBe(2.5); // 5 workouts across 2 active weeks
  });

  it('resolves getDayPlan gracefully when scheduled template is missing', () => {
    const routine = makeRoutine(true, '2026-12-14');
    const plan = getDayPlan('2026-12-14', {
      completedDateKeys: new Set(),
      restDayLog: {},
      routine,
      templatesById: new Map<string, Template>(),
      todayKey: '2026-12-14',
    });
    expect(plan.status).toBe('workout_scheduled');
    expect(plan.template).toBeNull();
    expect(plan.templateId).toBeNull();
  });
});
