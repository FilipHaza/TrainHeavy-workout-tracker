import { describe, expect, it, beforeEach } from 'vitest';
import { TrainHeavyDB } from '../db';
import { ensureDatabaseSeeded } from '../seed';
import { templateRepo } from '../repositories/templateRepo';
import { hasWorkoutDivergedFromTemplate, workoutRepo } from '../repositories/workoutRepo';
import { generateId } from '../../lib/id';

describe('IndexedDB seeding, templates & workout lifecycle', () => {
  let testDb: TrainHeavyDB;

  beforeEach(async () => {
    testDb = new TrainHeavyDB(`TestDB-${generateId()}`);
    await ensureDatabaseSeeded(testDb);
  });

  it('seeds English exercises and 3 starter templates once without resurrecting deleted templates', async () => {
    const exercises = await testDb.exercises.toArray();
    const templates = await templateRepo.list(testDb);

    expect(exercises.length).toBeGreaterThanOrEqual(80);
    expect(templates.map((t) => t.name)).toEqual(['Upper A', 'Lower A', 'Calisthenics & Core']);

    // Delete all starter templates
    for (const tpl of templates) {
      await templateRepo.softDelete(tpl.id, testDb);
    }
    expect(await templateRepo.list(testDb)).toHaveLength(0);

    // Re-running seeder must NOT resurrect deleted templates
    await ensureDatabaseSeeded(testDb);
    expect(await templateRepo.list(testDb)).toHaveLength(0);
  });

  it('persists active workout across reload, completes it, and syncs template changes', async () => {
    const templates = await templateRepo.list(testDb);
    const upperA = templates.find((t) => t.name === 'Upper A')!;

    const active = await workoutRepo.startFromTemplate(upperA.id, testDb);
    expect(active.status).toBe('active');
    expect(active.exercises.length).toBe(5);

    // Complete all sets on Bench Press + add an extra working set (diverges from template)
    active.exercises[0].sets[0].weightKg = 40;
    active.exercises[0].sets[0].reps = 8;
    active.exercises[0].sets[0].completed = true;

    active.exercises[0].sets[1].weightKg = 82.5;
    active.exercises[0].sets[1].reps = 6;
    active.exercises[0].sets[1].rpe = 8.5;
    active.exercises[0].sets[1].completed = true;

    active.exercises[0].sets[2].weightKg = 82.5;
    active.exercises[0].sets[2].reps = 6;
    active.exercises[0].sets[2].completed = true;

    active.exercises[0].sets[3].weightKg = 82.5;
    active.exercises[0].sets[3].reps = 6;
    active.exercises[0].sets[3].completed = true;

    active.exercises[0].sets.push({
      id: generateId(),
      setType: 'working',
      weightKg: 82.5,
      reps: 6,
      durationSec: null,
      rpe: 9,
      completed: true,
      completedAt: new Date().toISOString(),
      prFlags: [],
    });

    await workoutRepo.saveActiveWorkout(active, testDb);

    // Simulate reload: fetch active workout again
    const reloaded = await workoutRepo.getActiveWorkout(testDb);
    expect(reloaded?.id).toBe(active.id);
    expect(reloaded?.exercises[0].sets[1].weightKg).toBe(82.5);
    expect(hasWorkoutDivergedFromTemplate(reloaded!, upperA)).toBe(true);

    // Finish workout and update template
    const completed = await workoutRepo.completeWorkout(
      reloaded!,
      { updateSourceTemplate: true },
      testDb,
    );
    expect(completed.status).toBe('completed');
    expect(await workoutRepo.getActiveWorkout(testDb)).toBeUndefined();

    const updatedUpperA = await templateRepo.getById(upperA.id, testDb);
    expect(updatedUpperA?.exercises).toHaveLength(5);
    expect(updatedUpperA?.exercises[0].sets.length).toBe(5); // 1 warmup + 4 working
  });

  it('saves a freeform workout as a new template', async () => {
    const empty = await workoutRepo.startEmptyWorkout('Quick Pump', testDb);
    empty.exercises.push({
      id: generateId(),
      exerciseId: 'ex-pull-up',
      exerciseNameSnapshot: 'Pull-Up',
      trackingTypeSnapshot: 'bodyweight_reps',
      supersetGroupId: null,
      restSecOverride: null,
      notes: '',
      sets: [
        {
          id: generateId(),
          setType: 'working',
          weightKg: null,
          reps: 10,
          durationSec: null,
          rpe: 8,
          completed: true,
          completedAt: new Date().toISOString(),
          prFlags: [],
        },
      ],
    });
    await workoutRepo.saveActiveWorkout(empty, testDb);
    await workoutRepo.completeWorkout(empty, { saveAsNewTemplateName: 'My Pull Day' }, testDb);

    const templates = await templateRepo.list(testDb);
    expect(templates.some((t) => t.name === 'My Pull Day')).toBe(true);
  });

  it('decrements workoutsSinceBackup when a completed workout is deleted', async () => {
    const empty = await workoutRepo.startEmptyWorkout('Temp Workout', testDb);
    empty.exercises.push({
      id: generateId(),
      exerciseId: 'ex-plank',
      exerciseNameSnapshot: 'Plank',
      trackingTypeSnapshot: 'duration',
      supersetGroupId: null,
      restSecOverride: null,
      notes: '',
      sets: [
        {
          id: generateId(),
          setType: 'working',
          weightKg: null,
          reps: null,
          durationSec: 60,
          rpe: 8,
          completed: true,
          completedAt: new Date().toISOString(),
          prFlags: [],
        },
      ],
    });
    await workoutRepo.saveActiveWorkout(empty, testDb);
    const completed = await workoutRepo.completeWorkout(empty, undefined, testDb);

    expect((await testDb.settings.get('app'))?.workoutsSinceBackup).toBe(1);

    await workoutRepo.softDeleteWorkout(completed.id, testDb);
    expect((await testDb.settings.get('app'))?.workoutsSinceBackup).toBe(0);
  });
});
