import Dexie, { type Table } from 'dexie';
import type { Exercise, Settings, Template, Workout } from '../domain/types';

export class TrainHeavyDB extends Dexie {
  exercises!: Table<Exercise, string>;
  templates!: Table<Template, string>;
  workouts!: Table<Workout, string>;
  settings!: Table<Settings, string>;

  constructor(dbName = 'TrainHeavyDB') {
    super(dbName);

    this.version(1).stores({
      exercises: '&id, name, category, primaryMuscle, isArchived, deletedAt',
      templates: '&id, sortOrder, deletedAt',
      workouts: '&id, status, startedAt, completedAt, templateId, deletedAt',
      settings: '&id',
    });
  }
}

export const db = new TrainHeavyDB();
