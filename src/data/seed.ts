import { db, type TrainHeavyDB } from './db';
import { SEED_EXERCISES } from './seedExercises';
import { SEED_TEMPLATES } from './seedTemplates';
import type { Settings } from '../domain/types';

export function createDefaultSettings(): Settings {
  return {
    id: 'app',
    effortScale: 'rpe',
    defaultRestSec: 90,
    autoStartRestTimer: false,
    wakeLockDuringRest: true,
    timerSoundEnabled: true,
    lastBackupAt: null,
    workoutsSinceBackup: 0,
    unit: 'kg',
    hasSeededDefaults: false,
    updatedAt: new Date().toISOString(),
  };
}

let seedPromise: Promise<void> | null = null;

export async function ensureDatabaseSeeded(database: TrainHeavyDB = db): Promise<void> {
  if (database === db && seedPromise) {
    return seedPromise;
  }

  const runSeed = async () => {
    await database.transaction('rw', database.exercises, database.templates, database.settings, async () => {
      const existingSettings = await database.settings.get('app');
      const settings = existingSettings ?? createDefaultSettings();

      if (!settings.hasSeededDefaults) {
        // Seed exercises without overwriting user customizations if any already exist
        const existingExCount = await database.exercises.count();
        if (existingExCount === 0) {
          await database.exercises.bulkPut(SEED_EXERCISES);
        }

        // Seed starter templates once; never resurrect if user later deletes them
        const existingTplCount = await database.templates.count();
        if (existingTplCount === 0) {
          await database.templates.bulkPut(SEED_TEMPLATES);
        }

        await database.settings.put({
          ...settings,
          hasSeededDefaults: true,
          updatedAt: new Date().toISOString(),
        });
      } else if (!existingSettings) {
        await database.settings.put(settings);
      }
    });
  };

  if (database === db) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
    return seedPromise;
  }

  return runSeed();
}
