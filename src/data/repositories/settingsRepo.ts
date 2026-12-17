import { db, type TrainHeavyDB } from '../db';
import { createDefaultSettings } from '../seed';
import { toLocalDateKey } from '../../domain/calendar';
import { getActiveRoutine, materializeScheduledRestDays } from '../../domain/routine';
import type { Settings, WeeklyRoutine } from '../../domain/types';
import { generateId, nowIso } from '../../lib/id';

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
    const activeRoutine = getActiveRoutine(current);
    if (!activeRoutine) return current;

    const completed = await database.workouts.where('status').equals('completed').toArray();
    const completedDateKeys = new Set(
      completed.filter((w) => w.deletedAt === null).map((w) => toLocalDateKey(w.startedAt)),
    );

    const now = nowIso();
    const result = materializeScheduledRestDays({
      activeRoutine,
      lastEvaluatedDate: current.routineLastEvaluatedDate,
      restDayLog: current.restDayLog,
      completedDateKeys,
      todayKey,
      nowIso: now,
    });

    if (!result.changed) return current;

    const updated: Settings = {
      ...current,
      routineLastEvaluatedDate: result.nextLastEvaluatedDate,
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

  async upsertRoutine(
    input: {
      id?: string;
      name: string;
      days: WeeklyRoutine['days'];
      setActive?: boolean;
    },
    completedDateKeys: Set<string>,
    database: TrainHeavyDB = db,
    todayKey = toLocalDateKey(new Date()),
  ): Promise<Settings> {
    const current = await this.get(database);
    const now = nowIso();
    const prevActive = getActiveRoutine(current);

    // Lock in elapsed rest days under the previous active routine before modifying/switching
    const prevMat = materializeScheduledRestDays({
      activeRoutine: prevActive,
      lastEvaluatedDate: current.routineLastEvaluatedDate,
      restDayLog: current.restDayLog,
      completedDateKeys,
      todayKey,
      nowIso: now,
    });

    const cleanName = input.name.trim().slice(0, 80) || 'My Routine';
    const existingList = current.weeklyRoutines ?? [];
    const existing = input.id ? existingList.find((r) => r.id === input.id) : undefined;
    const savedId = existing ? existing.id : generateId();

    const savedRoutine: WeeklyRoutine = {
      id: savedId,
      name: cleanName,
      days: input.days,
      createdAt: existing ? existing.createdAt : now,
      updatedAt: now,
    };

    const nextRoutines = existing
      ? existingList.map((r) => (r.id === savedId ? savedRoutine : r))
      : [...existingList, savedRoutine];

    let nextActiveId = current.activeRoutineId ?? null;
    let nextEvalDate = prevMat.nextLastEvaluatedDate;

    if (input.setActive === true) {
      nextActiveId = savedId;
      nextEvalDate = todayKey;
    } else if (input.setActive === false && current.activeRoutineId === savedId) {
      nextActiveId = null;
      nextEvalDate = null;
    }

    return this.update(
      {
        weeklyRoutines: nextRoutines,
        activeRoutineId: nextActiveId,
        routineLastEvaluatedDate: nextEvalDate,
        restDayLog: prevMat.nextRestDayLog,
      },
      database,
    );
  },

  async setActiveRoutine(
    routineId: string | null,
    completedDateKeys: Set<string>,
    database: TrainHeavyDB = db,
    todayKey = toLocalDateKey(new Date()),
  ): Promise<Settings> {
    const current = await this.get(database);
    const now = nowIso();
    const prevActive = getActiveRoutine(current);

    const prevMat = materializeScheduledRestDays({
      activeRoutine: prevActive,
      lastEvaluatedDate: current.routineLastEvaluatedDate,
      restDayLog: current.restDayLog,
      completedDateKeys,
      todayKey,
      nowIso: now,
    });

    const list = current.weeklyRoutines ?? [];
    const validId = routineId && list.some((r) => r.id === routineId) ? routineId : null;

    return this.update(
      {
        activeRoutineId: validId,
        routineLastEvaluatedDate: validId ? todayKey : null,
        restDayLog: prevMat.nextRestDayLog,
      },
      database,
    );
  },

  async deleteRoutine(
    routineId: string,
    completedDateKeys: Set<string>,
    database: TrainHeavyDB = db,
    todayKey = toLocalDateKey(new Date()),
  ): Promise<Settings> {
    const current = await this.get(database);
    const now = nowIso();
    const isDeletingActive = current.activeRoutineId === routineId;
    const prevActive = getActiveRoutine(current);

    const prevMat = isDeletingActive
      ? materializeScheduledRestDays({
          activeRoutine: prevActive,
          lastEvaluatedDate: current.routineLastEvaluatedDate,
          restDayLog: current.restDayLog,
          completedDateKeys,
          todayKey,
          nowIso: now,
        })
      : {
          nextLastEvaluatedDate: current.routineLastEvaluatedDate ?? null,
          nextRestDayLog: current.restDayLog ?? {},
        };

    const nextRoutines = (current.weeklyRoutines ?? []).filter((r) => r.id !== routineId);

    return this.update(
      {
        weeklyRoutines: nextRoutines,
        activeRoutineId: isDeletingActive ? null : (current.activeRoutineId ?? null),
        routineLastEvaluatedDate: isDeletingActive ? null : prevMat.nextLastEvaluatedDate,
        restDayLog: prevMat.nextRestDayLog,
      },
      database,
    );
  },
};
