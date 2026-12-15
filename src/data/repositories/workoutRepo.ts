import { db, type TrainHeavyDB } from '../db';
import { CURRENT_MUSCLE_TAXONOMY_VERSION } from '../seed';
import { countWorkoutsSinceBackup, sanitizeBackupSettings } from '../../domain/backup';
import { WARMUP_DEFAULT_RPE } from '../../domain/effort';
import { evaluateWorkoutPRs, recomputeAllWorkoutPRs } from '../../domain/prEngine';
import type { ExerciseHistorySession } from '../../domain/metrics';
import type {
  BackupPayload,
  Exercise,
  Template,
  TemplateExercise,
  Workout,
  WorkoutExercise,
  WorkoutSet,
} from '../../domain/types';
import { createUnilateralPair, groupUnilateralSets } from '../../domain/unilateral';
import { generateId, nowIso } from '../../lib/id';
import { settingsRepo } from './settingsRepo';

export function hasWorkoutDivergedFromTemplate(workout: Workout, template: Template | undefined): boolean {
  if (!template) return false;
  if (workout.exercises.length !== template.exercises.length) return true;

  for (let i = 0; i < workout.exercises.length; i += 1) {
    const wEx = workout.exercises[i];
    const tEx = template.exercises[i];
    if (wEx.exerciseId !== tEx.exerciseId) return true;
    if ((wEx.supersetGroupId ?? null) !== (tEx.supersetGroupId ?? null)) return true;
    if (Boolean(wEx.isUnilateral) !== Boolean(tEx.isUnilateral)) return true;

    const wSetTypes = wEx.isUnilateral
      ? groupUnilateralSets(wEx.sets).map((g) => g.sets[0].setType)
      : wEx.sets.map((s) => s.setType);
    const tSetTypes = tEx.sets.map((s) => s.setType);
    if (wSetTypes.length !== tSetTypes.length) return true;
    for (let j = 0; j < wSetTypes.length; j += 1) {
      if (wSetTypes[j] !== tSetTypes[j]) return true;
    }
  }
  return false;
}

function havePRFlagsChanged(before: Workout, after: Workout): boolean {
  if (before === after) return false;
  for (let i = 0; i < after.exercises.length; i += 1) {
    const beforeSets = before.exercises[i]?.sets ?? [];
    const afterSets = after.exercises[i].sets;
    for (let j = 0; j < afterSets.length; j += 1) {
      const a = beforeSets[j]?.prFlags ?? [];
      const b = afterSets[j].prFlags ?? [];
      if (a.length !== b.length || a.some((flag, k) => flag !== b[k])) return true;
    }
  }
  return false;
}

export function workoutToTemplateExercises(workout: Workout): TemplateExercise[] {
  return workout.exercises.map((ex) => ({
    id: generateId(),
    exerciseId: ex.exerciseId,
    supersetGroupId: ex.supersetGroupId,
    restSecOverride: ex.restSecOverride,
    notes: ex.notes,
    isUnilateral: Boolean(ex.isUnilateral),
    sets: ex.isUnilateral
      ? groupUnilateralSets(ex.sets).map((g) => ({
          id: generateId(),
          setType: g.sets[0].setType,
          targetReps: g.sets[0].reps,
          targetDurationSec: g.sets[0].durationSec,
        }))
      : ex.sets.map((s) => ({
          id: generateId(),
          setType: s.setType,
          targetReps: s.reps,
          targetDurationSec: s.durationSec,
        })),
  }));
}

export const workoutRepo = {
  async getActiveWorkout(database: TrainHeavyDB = db): Promise<Workout | undefined> {
    const actives = await database.workouts.where('status').equals('active').toArray();
    return actives.find((w) => w.deletedAt === null);
  },

  async getById(id: string, database: TrainHeavyDB = db): Promise<Workout | undefined> {
    const w = await database.workouts.get(id);
    return w && w.deletedAt === null ? w : undefined;
  },

  async listCompleted(database: TrainHeavyDB = db): Promise<Workout[]> {
    const all = await database.workouts.where('status').equals('completed').toArray();
    return all
      .filter((w) => w.deletedAt === null)
      .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
  },

  async startEmptyWorkout(name = 'Workout', database: TrainHeavyDB = db): Promise<Workout> {
    const existing = await this.getActiveWorkout(database);
    if (existing) return existing;

    const now = nowIso();
    const workout: Workout = {
      id: generateId(),
      name,
      templateId: null,
      status: 'active',
      startedAt: now,
      completedAt: null,
      durationSec: 0,
      notes: '',
      exercises: [],
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    await database.workouts.put(workout);
    return workout;
  },

  async startFromTemplate(templateId: string, database: TrainHeavyDB = db): Promise<Workout> {
    const existing = await this.getActiveWorkout(database);
    if (existing) return existing;

    const tpl = await database.templates.get(templateId);
    if (!tpl || tpl.deletedAt !== null) {
      return this.startEmptyWorkout('Workout', database);
    }

    const exercisesList = await database.exercises.toArray();
    const exerciseMap = new Map(exercisesList.map((e) => [e.id, e]));

    // Map superset group IDs cleanly to fresh IDs for this workout instance
    const supersetMap = new Map<string, string>();
    const mapSuperset = (gid: string | null): string | null => {
      if (!gid) return null;
      if (!supersetMap.has(gid)) supersetMap.set(gid, generateId());
      return supersetMap.get(gid)!;
    };

    const workoutExercises: WorkoutExercise[] = tpl.exercises
      .map((tEx): WorkoutExercise | null => {
        const meta = exerciseMap.get(tEx.exerciseId);
        if (!meta) return null;

        const isUnilateral = Boolean(tEx.isUnilateral);
        const sets: WorkoutSet[] = isUnilateral
          ? tEx.sets.flatMap((s) => createUnilateralPair({ setType: s.setType }))
          : tEx.sets.map((s) => ({
              id: generateId(),
              setType: s.setType,
              weightKg: null,
              reps: null,
              durationSec: null,
              rpe: s.setType === 'warmup' ? WARMUP_DEFAULT_RPE : null,
              completed: false,
              completedAt: null,
              prFlags: [],
            }));

        return {
          id: generateId(),
          exerciseId: meta.id,
          exerciseNameSnapshot: meta.name,
          trackingTypeSnapshot: meta.trackingType,
          supersetGroupId: mapSuperset(tEx.supersetGroupId),
          restSecOverride: tEx.restSecOverride,
          notes: tEx.notes,
          isUnilateral,
          sets,
        };
      })
      .filter((x): x is WorkoutExercise => x !== null);

    const now = nowIso();
    const workout: Workout = {
      id: generateId(),
      name: tpl.name,
      templateId: tpl.id,
      status: 'active',
      startedAt: now,
      completedAt: null,
      durationSec: 0,
      notes: tpl.notes,
      exercises: workoutExercises,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };

    await database.workouts.put(workout);
    return workout;
  },

  async saveActiveWorkout(workout: Workout, database: TrainHeavyDB = db): Promise<void> {
    await database.workouts.put({
      ...workout,
      updatedAt: nowIso(),
    });
  },

  async discardActiveWorkout(id: string, database: TrainHeavyDB = db): Promise<void> {
    await database.workouts.delete(id);
  },

  async completeWorkout(
    workout: Workout,
    options?: {
      durationSecOverride?: number;
      saveAsNewTemplateName?: string;
      updateSourceTemplate?: boolean;
    },
    database: TrainHeavyDB = db,
  ): Promise<Workout> {
    const now = nowIso();
    const elapsedSec =
      options?.durationSecOverride ??
      Math.max(1, Math.round((new Date(now).getTime() - new Date(workout.startedAt).getTime()) / 1000));

    // Keep only exercises with at least 1 completed set (or keep all if user explicitly logged sets)
    const cleanedExercises = workout.exercises
      .map((ex) => ({
        ...ex,
        sets: ex.sets.filter((s) => s.completed),
      }))
      .filter((ex) => ex.sets.length > 0);

    const baseCompleted: Workout = {
      ...workout,
      status: 'completed',
      completedAt: now,
      durationSec: elapsedSec,
      exercises: cleanedExercises,
      updatedAt: now,
    };

    const priorCompleted = await this.listCompleted(database);
    const withPRs = evaluateWorkoutPRs(baseCompleted, priorCompleted);

    await database.workouts.put(withPRs);

    // Update template lastUsedAt and optionally sync structure
    if (withPRs.templateId) {
      const tpl = await database.templates.get(withPRs.templateId);
      if (tpl && tpl.deletedAt === null) {
        await database.templates.put({
          ...tpl,
          lastUsedAt: now,
          exercises: options?.updateSourceTemplate ? workoutToTemplateExercises(workout) : tpl.exercises,
          updatedAt: now,
        });
      }
    }

    // Optionally save freeform workout as new template
    if (options?.saveAsNewTemplateName?.trim()) {
      const allTpls = await database.templates.toArray();
      const maxOrder = allTpls
        .filter((t) => t.deletedAt === null)
        .reduce((max, t) => Math.max(max, t.sortOrder), -1);

      const newTemplate: Template = {
        id: generateId(),
        name: options.saveAsNewTemplateName.trim(),
        notes: withPRs.notes,
        sortOrder: maxOrder + 1,
        exercises: workoutToTemplateExercises(withPRs),
        lastUsedAt: now,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      await database.templates.put(newTemplate);
    }

    await this.syncWorkoutsSinceBackup(database);
    return withPRs;
  },

  async syncWorkoutsSinceBackup(database: TrainHeavyDB = db): Promise<number> {
    const [settings, allWorkouts] = await Promise.all([
      settingsRepo.get(database),
      database.workouts.toArray(),
    ]);
    const count = countWorkoutsSinceBackup(allWorkouts, settings.lastBackupAt);
    await settingsRepo.update({ workoutsSinceBackup: count }, database);
    return count;
  },

  async updateCompletedWorkout(workout: Workout, database: TrainHeavyDB = db): Promise<Workout> {
    const now = nowIso();
    await database.workouts.put({
      ...workout,
      updatedAt: now,
    });
    await this.recomputeAllPRs(database);
    return (await database.workouts.get(workout.id)) ?? workout;
  },

  async softDeleteWorkout(id: string, database: TrainHeavyDB = db): Promise<void> {
    const existing = await database.workouts.get(id);
    if (!existing) return;
    const now = nowIso();
    await database.workouts.put({
      ...existing,
      deletedAt: now,
      updatedAt: now,
    });
    await this.recomputeAllPRs(database);
    await this.syncWorkoutsSinceBackup(database);
  },

  async recomputeAllPRs(database: TrainHeavyDB = db): Promise<void> {
    const all = await database.workouts.toArray();
    const recomputed = recomputeAllWorkoutPRs(all);
    // Only write workouts whose PR flags actually changed, so unchanged history is not re-queued for cloud sync.
    const changed = recomputed.filter((w, i) => havePRFlagsChanged(all[i], w));
    if (changed.length > 0) {
      await database.workouts.bulkPut(changed);
    }
  },

  async getExerciseHistory(
    exerciseId: string,
    database: TrainHeavyDB = db,
    excludeWorkoutId?: string,
  ): Promise<ExerciseHistorySession[]> {
    const completed = await this.listCompleted(database);
    const sessions: ExerciseHistorySession[] = [];

    for (const w of completed) {
      if (excludeWorkoutId && w.id === excludeWorkoutId) continue;
      const ex = w.exercises.find((item) => item.exerciseId === exerciseId);
      if (ex && ex.sets.some((s) => s.completed)) {
        sessions.push({
          workoutId: w.id,
          workoutName: w.name,
          startedAt: w.startedAt,
          exercise: ex,
        });
      }
    }

    return sessions;
  },

  async getLastCompletedExerciseSets(
    exerciseId: string,
    database: TrainHeavyDB = db,
    excludeWorkoutId?: string,
  ): Promise<WorkoutSet[]> {
    const sessions = await this.getExerciseHistory(exerciseId, database, excludeWorkoutId);
    if (sessions.length === 0) return [];
    // sessions are sorted newest first
    return sessions[0].exercise.sets.filter((s) => s.completed);
  },

  async importJsonBackup(
    payload: BackupPayload,
    mode: 'merge' | 'replace',
    database: TrainHeavyDB = db,
  ): Promise<void> {
    const incomingWeights = payload.bodyWeightEntries ?? [];

    await database.transaction(
      'rw',
      database.exercises,
      database.templates,
      database.workouts,
      database.bodyWeightEntries,
      database.settings,
      async () => {
        if (mode === 'replace') {
          await Promise.all([
            database.exercises.clear(),
            database.templates.clear(),
            database.workouts.clear(),
            database.bodyWeightEntries.clear(),
          ]);
          await Promise.all([
            database.exercises.bulkPut(payload.exercises),
            database.templates.bulkPut(payload.templates),
            database.workouts.bulkPut(payload.workouts),
            incomingWeights.length > 0
              ? database.bodyWeightEntries.bulkPut(incomingWeights)
              : Promise.resolve(),
            database.settings.put({
              ...sanitizeBackupSettings(payload.settings),
              id: 'app',
              hasSeededDefaults: true,
              muscleTaxonomyVersion: CURRENT_MUSCLE_TAXONOMY_VERSION,
              updatedAt: nowIso(),
            }),
          ]);
        } else {
          // Merge by id, newest updatedAt wins
          const mergeTable = async <T extends { id: string; updatedAt: string }>(
            incoming: T[],
            table: { toArray: () => Promise<T[]>; bulkPut: (items: T[]) => Promise<unknown> },
          ) => {
            const existing = await table.toArray();
            const map = new Map(existing.map((i) => [i.id, i]));
            for (const item of incoming) {
              const cur = map.get(item.id);
              if (!cur || new Date(item.updatedAt).getTime() >= new Date(cur.updatedAt).getTime()) {
                map.set(item.id, item);
              }
            }
            await table.bulkPut(Array.from(map.values()));
          };

          await Promise.all([
            mergeTable(payload.exercises, database.exercises),
            mergeTable(payload.templates, database.templates),
            mergeTable(payload.workouts, database.workouts),
            incomingWeights.length > 0
              ? mergeTable(incomingWeights, database.bodyWeightEntries)
              : Promise.resolve(),
          ]);
        }
      },
    );

    await this.recomputeAllPRs(database);
    await this.syncWorkoutsSinceBackup(database);
  },

  async importCsvWorkouts(
    workouts: Workout[],
    newCustomExercises: Exercise[],
    database: TrainHeavyDB = db,
  ): Promise<void> {
    await database.transaction('rw', database.exercises, database.workouts, async () => {
      if (newCustomExercises.length > 0) {
        await database.exercises.bulkPut(newCustomExercises);
      }
      if (workouts.length > 0) {
        await database.workouts.bulkPut(workouts);
      }
    });
    await this.recomputeAllPRs(database);
    await this.syncWorkoutsSinceBackup(database);
  },
};
