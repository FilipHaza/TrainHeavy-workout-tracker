import { db, type TrainHeavyDB } from './db';
import { SEED_EXERCISES } from './seedExercises';
import { SEED_TEMPLATES } from './seedTemplates';
import { normalizeExerciseMuscles } from '../domain/muscles';
import { createDefaultWeeklyRoutine } from '../domain/routine';
import type { Settings } from '../domain/types';

export const CURRENT_MUSCLE_TAXONOMY_VERSION = 3;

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
    profileName: '',
    heightCm: null,
    targetWeightKg: null,
    muscleTaxonomyVersion: CURRENT_MUSCLE_TAXONOMY_VERSION,
    weeklyGoalWorkouts: 3,
    weeklyRoutine: createDefaultWeeklyRoutine(),
    restDayLog: {},
    updatedAt: new Date().toISOString(),
  };
}

let seedPromise: Promise<void> | null = null;

export function resetSeedCache(): void {
  seedPromise = null;
}

export async function ensureDatabaseSeeded(database: TrainHeavyDB = db): Promise<void> {
  if (database === db && seedPromise) {
    return seedPromise;
  }

  const runSeed = async () => {
    await database.transaction('rw', database.exercises, database.templates, database.settings, async () => {
      const existingSettings = await database.settings.get('app');
      const settings = existingSettings ?? createDefaultSettings();
      const now = new Date().toISOString();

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
          ...createDefaultSettings(),
          ...settings,
          hasSeededDefaults: true,
          muscleTaxonomyVersion: CURRENT_MUSCLE_TAXONOMY_VERSION,
          updatedAt: now,
        });
        return;
      }

      // Migrate existing v1/v2 devices cleanly to v3 muscle taxonomy + new default exercises
      if ((settings.muscleTaxonomyVersion ?? 1) < CURRENT_MUSCLE_TAXONOMY_VERSION) {
        const seedMap = new Map(SEED_EXERCISES.map((ex) => [ex.id, ex]));
        const existingExercises = await database.exercises.toArray();
        const existingIds = new Set(existingExercises.map((ex) => ex.id));

        const updatedExercises = existingExercises.map((ex) => {
          const seedMatch = seedMap.get(ex.id);
          if (!ex.isCustom && seedMatch) {
            return {
              ...ex,
              primaryMuscle: seedMatch.primaryMuscle,
              secondaryMuscles: seedMatch.secondaryMuscles,
              updatedAt: now,
            };
          }
          const normalized = normalizeExerciseMuscles(
            ex.primaryMuscle,
            ex.secondaryMuscles ?? [],
          );
          return {
            ...ex,
            primaryMuscle: normalized.primaryMuscle,
            secondaryMuscles: normalized.secondaryMuscles,
            updatedAt: now,
          };
        });

        const newSeeds = SEED_EXERCISES.filter((s) => !existingIds.has(s.id));
        await database.exercises.bulkPut([...updatedExercises, ...newSeeds]);

        await database.settings.put({
          ...createDefaultSettings(),
          ...settings,
          muscleTaxonomyVersion: CURRENT_MUSCLE_TAXONOMY_VERSION,
          updatedAt: now,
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
