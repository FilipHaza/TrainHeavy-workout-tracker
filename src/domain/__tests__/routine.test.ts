import { describe, expect, it } from 'vitest';
import {
  addDaysToDateKey,
  computeStreakStats,
  createEmptyRoutineDays,
  getActiveRoutine,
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

function makeRoutine(id = 'r1', name = 'Upper / Lower'): WeeklyRoutine {
  // Mon, Tue, Thu = workout; Wed, Fri, Sat, Sun = rest
  return {
    id,
    name,
    days: [
      { kind: 'workout', templateId: 'tpl-upper-a' },
      { kind: 'workout', templateId: 'tpl-lower-a' },
      { kind: 'rest' },
      { kind: 'workout', templateId: 'tpl-calisthenics-core' },
      { kind: 'rest' },
      { kind: 'rest' },
      { kind: 'rest' },
    ],
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };
}

describe('Multi-Routine Weekly Schedules, Rest Days & Streak', () => {
  it('maps weekday indices Monday=0 through Sunday=6 and creates empty routine days', () => {
    // 2026-12-14 is Monday
    expect(getWeekdayIndex('2026-12-14')).toBe(0);
    expect(getWeekdayIndex('2026-12-15')).toBe(1);
    expect(getWeekdayIndex('2026-12-16')).toBe(2);
    expect(getWeekdayIndex('2026-12-20')).toBe(6);
    expect(addDaysToDateKey('2026-12-14', 6)).toBe('2026-12-20');
    expect(createEmptyRoutineDays()).toHaveLength(7);
    expect(createEmptyRoutineDays().every((d) => d.kind === 'rest')).toBe(true);
  });

  it('resolves active routine and returns null weekly goal when no routine is active', () => {
    const r1 = makeRoutine('r1', 'Routine 1');
    const r2 = makeRoutine('r2', 'Routine 2');

    expect(getActiveRoutine({ weeklyRoutines: [], activeRoutineId: null })).toBeNull();
    expect(getEffectiveWeeklyGoal({ weeklyRoutines: [r1, r2], activeRoutineId: null })).toBeNull();
    expect(getEffectiveWeeklyGoal({ weeklyRoutines: [r1, r2], activeRoutineId: 'missing' })).toBeNull();

    const active = getActiveRoutine({ weeklyRoutines: [r1, r2], activeRoutineId: 'r2' });
    expect(active?.id).toBe('r2');
    expect(getEffectiveWeeklyGoal({ weeklyRoutines: [r1, r2], activeRoutineId: 'r2' })).toBe(3);
  });

  it('starts fresh on initial activation without backfilling past days', () => {
    const routine = makeRoutine();
    const res = materializeScheduledRestDays({
      activeRoutine: routine,
      lastEvaluatedDate: null,
      restDayLog: {},
      completedDateKeys: new Set(),
      todayKey: '2026-12-16',
      nowIso: '2026-12-16T08:00:00.000Z',
    });

    expect(res.changed).toBe(true);
    expect(res.nextLastEvaluatedDate).toBe('2026-12-16');
    expect(Object.keys(res.nextRestDayLog)).toHaveLength(0);
  });

  it('materializes elapsed scheduled rest days idempotently, respecting tombstones and workouts', () => {
    const routine = makeRoutine();
    const existingLog: Record<string, RestDayRecord> = {
      // User explicitly removed rest day on Fri 2026-12-11
      '2026-12-11': { active: false, source: 'manual', updatedAt: '2026-12-11T12:00:00.000Z' },
    };
    const completedDateKeys = new Set(['2026-12-12']);

    const first = materializeScheduledRestDays({
      activeRoutine: routine,
      lastEvaluatedDate: '2026-12-07',
      restDayLog: existingLog,
      completedDateKeys,
      todayKey: '2026-12-14',
      nowIso: '2026-12-14T08:00:00.000Z',
    });

    expect(first.changed).toBe(true);
    expect(first.nextLastEvaluatedDate).toBe('2026-12-14');
    expect(first.nextRestDayLog['2026-12-09']?.active).toBe(true);
    expect(first.nextRestDayLog['2026-12-09']?.source).toBe('routine');
    expect(first.nextRestDayLog['2026-12-13']?.active).toBe(true);
    expect(first.nextRestDayLog['2026-12-11']?.active).toBe(false);
    expect(first.nextRestDayLog['2026-12-12']).toBeUndefined();

    const second = materializeScheduledRestDays({
      activeRoutine: routine,
      lastEvaluatedDate: first.nextLastEvaluatedDate,
      restDayLog: first.nextRestDayLog,
      completedDateKeys,
      todayKey: '2026-12-14',
      nowIso: '2026-12-14T09:00:00.000Z',
    });
    expect(second.changed).toBe(false);
  });

  it('keeps past materialized rest days immutable when active routine is switched or deactivated', () => {
    const restDayLog: Record<string, RestDayRecord> = {
      '2026-12-09': { active: true, source: 'routine', updatedAt: '2026-12-10T00:00:00.000Z' },
    };

    expect(
      isEffectiveRestDay('2026-12-09', {
        restDayLog,
        activeRoutine: null,
        todayKey: '2026-12-16',
      }),
    ).toBe(true);

    expect(
      isEffectiveRestDay('2026-12-18', {
        restDayLog,
        activeRoutine: null,
        todayKey: '2026-12-16',
      }),
    ).toBe(false);
  });

  it('computes pause-model streak with rest bridging, today grace period, and 7-day safeguard', () => {
    const restDayLog: Record<string, RestDayRecord> = {
      '2026-12-12': { active: true, source: 'manual', updatedAt: '2026-12-12T10:00:00.000Z' },
    };
    const workouts = [makeWorkout('2026-12-11'), makeWorkout('2026-12-13')];

    const graceStats = computeStreakStats({
      completedWorkouts: workouts,
      settings: { weeklyRoutines: [], activeRoutineId: null, restDayLog },
      todayKey: '2026-12-14',
    });
    expect(graceStats.currentStreak).toBe(2);
    expect(graceStats.longestStreak).toBe(2);
    expect(graceStats.isRestBridgedToday).toBe(false);
    expect(graceStats.weeklyGoal).toBeNull();
    expect(graceStats.weeklyStreak).toBe(0);

    const restTodayStats = computeStreakStats({
      completedWorkouts: workouts,
      settings: {
        weeklyRoutines: [],
        activeRoutineId: null,
        restDayLog: {
          ...restDayLog,
          '2026-12-14': { active: true, source: 'manual', updatedAt: '2026-12-14T08:00:00.000Z' },
        },
      },
      todayKey: '2026-12-14',
    });
    expect(restTodayStats.currentStreak).toBe(2);
    expect(restTodayStats.isRestBridgedToday).toBe(true);

    const sevenRestLog: Record<string, RestDayRecord> = {};
    for (let i = 1; i <= 7; i += 1) {
      const k = addDaysToDateKey('2026-12-10', i);
      sevenRestLog[k] = { active: true, source: 'manual', updatedAt: `${k}T08:00:00.000Z` };
    }
    const resetStats = computeStreakStats({
      completedWorkouts: [makeWorkout('2026-12-10')],
      settings: { weeklyRoutines: [], activeRoutineId: null, restDayLog: sevenRestLog },
      todayKey: '2026-12-17',
    });
    expect(resetStats.currentStreak).toBe(0);
    expect(resetStats.longestStreak).toBe(1);

    const zeroStats = computeStreakStats({
      completedWorkouts: [],
      settings: { weeklyRoutines: [], activeRoutineId: null, restDayLog: sevenRestLog },
      todayKey: '2026-12-17',
    });
    expect(zeroStats.currentStreak).toBe(0);
    expect(zeroStats.longestStreak).toBe(0);
  });

  it('derives weekly streak and 8-week average from active routine', () => {
    const routine = makeRoutine('r1', 'Upper / Lower'); // 3 workout days
    const workouts = [
      makeWorkout('2026-12-07'),
      makeWorkout('2026-12-08'),
      makeWorkout('2026-12-10'),
      makeWorkout('2026-12-14'),
      makeWorkout('2026-12-15'),
    ];
    const stats = computeStreakStats({
      completedWorkouts: workouts,
      settings: { weeklyRoutines: [routine], activeRoutineId: 'r1', restDayLog: {} },
      todayKey: '2026-12-16',
    });
    expect(stats.weeklyCompleted).toBe(2);
    expect(stats.weeklyGoal).toBe(3);
    expect(stats.weeklyStreak).toBe(1);
    expect(stats.avgWorkoutsPerWeek).toBe(2.5);
  });

  it('resolves getDayPlan gracefully when scheduled template is missing', () => {
    const routine = makeRoutine();
    const plan = getDayPlan('2026-12-14', {
      completedDateKeys: new Set(),
      restDayLog: {},
      activeRoutine: routine,
      templatesById: new Map<string, Template>(),
      todayKey: '2026-12-14',
    });
    expect(plan.status).toBe('workout_scheduled');
    expect(plan.template).toBeNull();
    expect(plan.templateId).toBeNull();
  });
});
