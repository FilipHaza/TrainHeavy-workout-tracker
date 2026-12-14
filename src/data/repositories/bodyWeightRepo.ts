import { db, type TrainHeavyDB } from '../db';
import type { BodyWeightEntry } from '../../domain/types';
import { generateId, nowIso } from '../../lib/id';

export interface LogBodyWeightInput {
  date: string; // YYYY-MM-DD
  weightKg: number;
  note?: string;
}

export const bodyWeightRepo = {
  async list(database: TrainHeavyDB = db): Promise<BodyWeightEntry[]> {
    const all = await database.bodyWeightEntries.toArray();
    return all
      .filter((e) => e.deletedAt === null)
      .sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return b.createdAt.localeCompare(a.createdAt);
      });
  },

  async logWeight(input: LogBodyWeightInput, database: TrainHeavyDB = db): Promise<BodyWeightEntry> {
    const now = nowIso();
    const entry: BodyWeightEntry = {
      id: generateId(),
      date: input.date,
      weightKg: Math.round(input.weightKg * 100) / 100,
      note: input.note?.trim() ?? '',
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    await database.bodyWeightEntries.put(entry);
    return entry;
  },

  async update(
    id: string,
    patch: Partial<Pick<BodyWeightEntry, 'date' | 'weightKg' | 'note'>>,
    database: TrainHeavyDB = db,
  ): Promise<BodyWeightEntry | undefined> {
    const existing = await database.bodyWeightEntries.get(id);
    if (!existing || existing.deletedAt !== null) return undefined;
    const updated: BodyWeightEntry = {
      ...existing,
      ...patch,
      weightKg:
        patch.weightKg !== undefined
          ? Math.round(patch.weightKg * 100) / 100
          : existing.weightKg,
      note: patch.note !== undefined ? patch.note.trim() : existing.note,
      updatedAt: nowIso(),
    };
    await database.bodyWeightEntries.put(updated);
    return updated;
  },

  async softDelete(id: string, database: TrainHeavyDB = db): Promise<void> {
    const existing = await database.bodyWeightEntries.get(id);
    if (!existing) return;
    const now = nowIso();
    await database.bodyWeightEntries.put({
      ...existing,
      deletedAt: now,
      updatedAt: now,
    });
  },
};
