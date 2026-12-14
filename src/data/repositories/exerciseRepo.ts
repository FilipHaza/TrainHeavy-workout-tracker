import { db, type TrainHeavyDB } from '../db';
import type { Equipment, Exercise, ExerciseCategory, MuscleGroup, TrackingType } from '../../domain/types';
import { generateId, nowIso } from '../../lib/id';

export interface CreateExerciseInput {
  name: string;
  trackingType: TrackingType;
  category: ExerciseCategory;
  primaryMuscle: MuscleGroup;
  secondaryMuscles?: MuscleGroup[];
  equipment: Equipment;
  defaultRestSec?: number;
  notes?: string;
}

export const exerciseRepo = {
  async list(includeArchived = false, database: TrainHeavyDB = db): Promise<Exercise[]> {
    const all = await database.exercises.toArray();
    return all
      .filter((e) => e.deletedAt === null && (includeArchived || !e.isArchived))
      .sort((a, b) => a.name.localeCompare(b.name));
  },

  async getById(id: string, database: TrainHeavyDB = db): Promise<Exercise | undefined> {
    const ex = await database.exercises.get(id);
    return ex && ex.deletedAt === null ? ex : undefined;
  },

  async createCustom(input: CreateExerciseInput, database: TrainHeavyDB = db): Promise<Exercise> {
    const now = nowIso();
    const exercise: Exercise = {
      id: generateId(),
      name: input.name.trim(),
      trackingType: input.trackingType,
      category: input.category,
      primaryMuscle: input.primaryMuscle,
      secondaryMuscles: input.secondaryMuscles ?? [],
      equipment: input.equipment,
      isCustom: true,
      isArchived: false,
      defaultRestSec: input.defaultRestSec ?? 90,
      notes: input.notes?.trim() ?? '',
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    await database.exercises.put(exercise);
    return exercise;
  },

  async update(
    id: string,
    patch: Partial<Omit<Exercise, 'id' | 'createdAt'>>,
    database: TrainHeavyDB = db,
  ): Promise<Exercise | undefined> {
    const existing = await database.exercises.get(id);
    if (!existing || existing.deletedAt !== null) return undefined;
    const updated: Exercise = {
      ...existing,
      ...patch,
      updatedAt: nowIso(),
    };
    await database.exercises.put(updated);
    return updated;
  },

  async setArchived(id: string, isArchived: boolean, database: TrainHeavyDB = db): Promise<void> {
    await this.update(id, { isArchived }, database);
  },

  async softDelete(id: string, database: TrainHeavyDB = db): Promise<void> {
    const existing = await database.exercises.get(id);
    if (!existing) return;
    const now = nowIso();
    await database.exercises.put({
      ...existing,
      deletedAt: now,
      updatedAt: now,
    });
  },
};
