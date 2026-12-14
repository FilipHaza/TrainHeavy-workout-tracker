import { db, type TrainHeavyDB } from '../db';
import type { Template, TemplateExercise } from '../../domain/types';
import { generateId, nowIso } from '../../lib/id';

export interface SaveTemplateInput {
  name: string;
  notes?: string;
  exercises: TemplateExercise[];
}

export const templateRepo = {
  async list(database: TrainHeavyDB = db): Promise<Template[]> {
    const all = await database.templates.toArray();
    return all
      .filter((t) => t.deletedAt === null)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  },

  async getById(id: string, database: TrainHeavyDB = db): Promise<Template | undefined> {
    const tpl = await database.templates.get(id);
    return tpl && tpl.deletedAt === null ? tpl : undefined;
  },

  async create(input: SaveTemplateInput, database: TrainHeavyDB = db): Promise<Template> {
    const existing = await this.list(database);
    const maxOrder = existing.reduce((max, t) => Math.max(max, t.sortOrder), -1);
    const now = nowIso();

    const tpl: Template = {
      id: generateId(),
      name: input.name.trim() || 'Untitled Template',
      notes: input.notes?.trim() ?? '',
      sortOrder: maxOrder + 1,
      exercises: input.exercises,
      lastUsedAt: null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    await database.templates.put(tpl);
    return tpl;
  },

  async update(
    id: string,
    patch: Partial<Omit<Template, 'id' | 'createdAt'>>,
    database: TrainHeavyDB = db,
  ): Promise<Template | undefined> {
    const existing = await database.templates.get(id);
    if (!existing || existing.deletedAt !== null) return undefined;
    const updated: Template = {
      ...existing,
      ...patch,
      updatedAt: nowIso(),
    };
    await database.templates.put(updated);
    return updated;
  },

  async duplicate(id: string, database: TrainHeavyDB = db): Promise<Template | undefined> {
    const source = await this.getById(id, database);
    if (!source) return undefined;

    const clonedExercises: TemplateExercise[] = source.exercises.map((ex) => ({
      ...ex,
      id: generateId(),
      sets: ex.sets.map((s) => ({ ...s, id: generateId() })),
    }));

    return this.create(
      {
        name: `${source.name} (Copy)`,
        notes: source.notes,
        exercises: clonedExercises,
      },
      database,
    );
  },

  async softDelete(id: string, database: TrainHeavyDB = db): Promise<void> {
    const existing = await database.templates.get(id);
    if (!existing) return;
    const now = nowIso();
    await database.templates.put({
      ...existing,
      deletedAt: now,
      updatedAt: now,
    });
  },
};
