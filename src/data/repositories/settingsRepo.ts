import { db, type TrainHeavyDB } from '../db';
import { createDefaultSettings } from '../seed';
import { toLocalDateKey } from '../../domain/calendar';
import { materializeScheduledRestDays } from '../../domain/routine';
import type { Settings, WeeklyRoutine } from '../../domain/types';
import { nowIso } from '../../lib/id';

export const settingsRepo = {
  async get(database: TrainHeavyDB = db): Promise<Settings> {
    const found = await database.settings.get('app');
    if (found) return found;
    const defaults = createDefaultSettings();
    await database.settings.put(defaults);
    return defaults;
  },

  async update(
    patch: Partial<Omit<Settings, 'id'>>,
    database: TrainHeavyDB = db,
  ): Promise<Settings> {
    const current = await this.get(database);
    const updated: Settings = {
      ...current,
      ...patch,
      updatedAt: nowIso(),
    };
    await database.settings.put(updated);
    return updated;
  },

  async markBackupCompleted(database: TrainHeavyDB = db): Promise<Settings> {
    return this.update(
      {
        lastBackupAt: nowIso(),
        workoutsSinceBackup: 0,
      },
      database,
    );
  },

  async incrementWorkoutsSinceBackup(database: TrainHeavyDB = db): Promise<Settings> {
    const current = await this.get(database);
    return this.update(
      {
        workoutsSinceBackup: (current.workoutsSinceBackup ?? 0) + 1,
      },
      database,
    );
  },

  async materializeRestDays(
    database: TrainHeavyDB = db,
    todayKey = toLocalDateKey(new Date()),
  ): Promise<Settings> {
    const current = await this.get(database);
    if (!current.weeklyRoutine?.enabled) return current;

    const completed = await database.workouts.where('status').equals('completed').toArray();
    const completedDateKeys = new Set(
      completed.filter((w) => w.deletedAt === null).map((w) => toLocalDateKey(w.startedAt)),
    );

    const now = nowIso();
    const result = materializeScheduledRestDays({
      routine: current.weeklyRoutine,
      restDayLog: current.restDayLog,
      completedDateKeys,
      todayKey,
      nowIso: now,
    });

    if (!result.changed) return current;

    const updated: Settings = {
      ...current,
      weeklyRoutine: result.nextRoutine,
      restDayLog: result.nextRestDayLog,
      updatedAt: now,
    };
    await database.settings.put(updated);
    return updated;
  },

  async setManualRestDay(
    dateKey: string,
    active: boolean,
    database: TrainHeavyDB = db,
  ): Promise<Settings> {
    const current = await this.get(database);
    const now = nowIso();
    return this.update(
      {
        restDayLog: {
          ...(current.restDayLog ?? {}),
          [dateKey]: {
            active,
            source: 'manual',
            updatedAt: now,
          },
        },
      },
      database,
    );
  },

  async saveWeeklyRoutine(
    nextRoutine: WeeklyRoutine,
    completedDateKeys: Set<string>,
    weeklyGoalWorkouts?: number,
    database: TrainHeavyDB = db,
    todayKey = toLocalDateKey(new Date()),
  ): Promise<Settings> {
    const current = await this.get(database);
    const now = nowIso();

    // Lock in any elapsed scheduled rest days under the previous routine before editing/disabling
    const prevMat = materializeScheduledRestDays({
      routine: current.weeklyRoutine,
      restDayLog: current.restDayLog,
      completedDateKeys,
      todayKey,
      nowIso: now,
    });

    const finalLastEvaluatedDate = nextRoutine.enabled ? todayKey : null;
    const clampedGoal =
      weeklyGoalWorkouts !== undefined
        ? Math.min(7, Math.max(1, Math.round(weeklyGoalWorkouts)))
        : current.weeklyGoalWorkouts;

    return this.update(
      {
        weeklyRoutine: {
          ...nextRoutine,
          lastEvaluatedDate: finalLastEvaluatedDate,
        },
        restDayLog: prevMat.nextRestDayLog,
        ...(clampedGoal !== undefined ? { weeklyGoalWorkouts: clampedGoal } : {}),
      },
      database,
    );
  },
};
