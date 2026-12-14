import { db, type TrainHeavyDB } from '../db';
import { createDefaultSettings } from '../seed';
import type { Settings } from '../../domain/types';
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
};
