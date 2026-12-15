import { describe, expect, it, beforeEach, vi } from 'vitest';
import { TrainHeavyDB } from '../db';
import { ensureDatabaseSeeded } from '../seed';
import { bodyWeightRepo } from '../repositories/bodyWeightRepo';
import { exerciseRepo } from '../repositories/exerciseRepo';
import { templateRepo } from '../repositories/templateRepo';
import {
  hasWorkoutDivergedFromTemplate,
  workoutRepo,
  workoutToTemplateExercises,
} from '../repositories/workoutRepo';
import { validateBackupPayload } from '../../domain/backup';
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

    expect(exercises.length).toBeGreaterThanOrEqual(85);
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

  it('logs, updates, lists, and deletes bodyweight entries', async () => {
    const first = await bodyWeightRepo.logWeight(
      { date: '2026-12-10', weightKg: 82.4, note: 'Morning' },
      testDb,
    );
    const second = await bodyWeightRepo.logWeight(
      { date: '2026-12-14', weightKg: 81.8, note: 'Fasted' },
      testDb,
    );

    const listed = await bodyWeightRepo.list(testDb);
    expect(listed.map((e) => e.weightKg)).toEqual([81.8, 82.4]);

    await bodyWeightRepo.update(second.id, { weightKg: 81.6 }, testDb);
    await bodyWeightRepo.softDelete(first.id, testDb);

    const after = await bodyWeightRepo.list(testDb);
    expect(after).toHaveLength(1);
    expect(after[0].weightKg).toBe(81.6);
  });

  it('migrates v1 database exercises and restores v1 JSON backups with legacy muscle names', async () => {
    // Simulate an existing v1 custom exercise + outdated seeded exercise + v1 settings
    await testDb.settings.update('app', { muscleTaxonomyVersion: 1 });
    await testDb.exercises.put({
      id: 'custom-v1-chest',
      name: 'Custom Guillotine Press',
      trackingType: 'weight_reps',
      category: 'strength',
      primaryMuscle: 'chest' as unknown as 'lower_chest',
      secondaryMuscles: ['shoulders' as unknown as 'front_delts'],
      equipment: 'barbell',
      isCustom: true,
      isArchived: false,
      defaultRestSec: 90,
      notes: '',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      deletedAt: null,
    });
    await testDb.exercises.delete('ex-hip-adduction-machine');
    await testDb.exercises.delete('ex-good-morning');
    await testDb.exercises.update('ex-back-extension', { primaryMuscle: 'glutes' });

    await ensureDatabaseSeeded(testDb);

    const migratedCustom = await testDb.exercises.get('custom-v1-chest');
    expect(migratedCustom?.primaryMuscle).toBe('lower_chest');
    expect(migratedCustom?.secondaryMuscles).toEqual(
      expect.arrayContaining(['upper_chest', 'front_delts', 'side_delts']),
    );
    expect(await testDb.exercises.get('ex-hip-adduction-machine')).toBeDefined();
    expect((await testDb.exercises.get('ex-back-extension'))?.primaryMuscle).toBe('lower_back');
    expect((await testDb.exercises.get('ex-good-morning'))?.primaryMuscle).toBe('lower_back');

    // Validate v1 JSON backup payload normalization
    const v1Json = JSON.stringify({
      schemaVersion: 1,
      appName: 'TrainHeavy',
      exportedAt: '2026-12-01T00:00:00.000Z',
      exercises: [migratedCustom],
      templates: [],
      workouts: [],
      settings: await testDb.settings.get('app'),
    });
    const validation = validateBackupPayload(v1Json);
    expect(validation.valid).toBe(true);
    expect(validation.stats?.bodyWeightEntries).toBe(0);
  });

  it('soft-deletes custom exercises from the library while keeping historical workouts intact', async () => {
    const custom = await exerciseRepo.createCustom(
      {
        name: 'Custom Landmine Press',
        trackingType: 'weight_reps',
        category: 'strength',
        primaryMuscle: 'upper_chest',
        secondaryMuscles: ['front_delts', 'triceps'],
        equipment: 'barbell',
      },
      testDb,
    );

    const active = await workoutRepo.startEmptyWorkout('Custom Check', testDb);
    active.exercises = [
      {
        id: generateId(),
        exerciseId: custom.id,
        exerciseNameSnapshot: custom.name,
        trackingTypeSnapshot: custom.trackingType,
        supersetGroupId: null,
        restSecOverride: null,
        notes: '',
        sets: [
          {
            id: generateId(),
            setType: 'working',
            weightKg: 35,
            reps: 10,
            durationSec: null,
            rpe: 8,
            completed: true,
            completedAt: new Date().toISOString(),
            prFlags: [],
          },
        ],
      },
    ];
    const completed = await workoutRepo.completeWorkout(active, undefined, testDb);

    await exerciseRepo.softDelete(custom.id, testDb);

    const listed = await exerciseRepo.list(true, testDb);
    expect(listed.some((e) => e.id === custom.id)).toBe(false);
    expect(await exerciseRepo.getById(custom.id, testDb)).toBeUndefined();

    const loadedWorkout = await workoutRepo.getById(completed.id, testDb);
    expect(loadedWorkout?.exercises[0]?.exerciseNameSnapshot).toBe('Custom Landmine Press');
  });

  it('expands unilateral template exercises into R/L pairs and collapses pairs cleanly without false divergence', async () => {
    const uniTpl = await templateRepo.create(
      {
        name: 'Unilateral Pull',
        notes: '',
        exercises: [
          {
            id: generateId(),
            exerciseId: 'ex-dumbbell-row',
            supersetGroupId: null,
            restSecOverride: 90,
            notes: '',
            isUnilateral: true,
            sets: [
              { id: generateId(), setType: 'warmup', targetReps: null, targetDurationSec: null },
              { id: generateId(), setType: 'working', targetReps: null, targetDurationSec: null },
              { id: generateId(), setType: 'working', targetReps: null, targetDurationSec: null },
            ],
          },
        ],
      },
      testDb,
    );

    const active = await workoutRepo.startFromTemplate(uniTpl.id, testDb);
    expect(active.exercises[0].isUnilateral).toBe(true);
    expect(active.exercises[0].sets).toHaveLength(6);
    expect(active.exercises[0].sets.map((s) => s.side)).toEqual(['R', 'L', 'R', 'L', 'R', 'L']);
    expect(active.exercises[0].sets[0].pairId).toBe(active.exercises[0].sets[1].pairId);
    expect(hasWorkoutDivergedFromTemplate(active, uniTpl)).toBe(false);

    const collapsed = workoutToTemplateExercises(active);
    expect(collapsed[0].isUnilateral).toBe(true);
    expect(collapsed[0].sets).toHaveLength(3);
    expect(collapsed[0].sets.map((s) => s.setType)).toEqual(['warmup', 'working', 'working']);
  });

  it('recomputeAllPRs only writes workouts whose PR flags changed', async () => {
    const makeCompleted = (id: string, startedAt: string, weightKg: number, prFlags: Array<'weight'>) => ({
      id,
      name: id,
      templateId: null,
      status: 'completed' as const,
      startedAt,
      completedAt: startedAt,
      durationSec: 3600,
      notes: '',
      createdAt: startedAt,
      updatedAt: startedAt,
      deletedAt: null,
      exercises: [
        {
          id: `${id}-ex`,
          exerciseId: 'ex-bench-press-barbell',
          exerciseNameSnapshot: 'Bench',
          trackingTypeSnapshot: 'weight_reps' as const,
          supersetGroupId: null,
          restSecOverride: null,
          notes: '',
          sets: [
            {
              id: `${id}-s`,
              setType: 'working' as const,
              weightKg,
              reps: 5,
              durationSec: null,
              rpe: null,
              completed: true,
              completedAt: startedAt,
              prFlags,
            },
          ],
        },
      ],
    });

    // w1 is the baseline (no flags, correct). w2 beats it but is stored without flags (stale).
    await testDb.workouts.bulkPut([
      makeCompleted('w1', '2026-01-01T10:00:00.000Z', 80, []),
      makeCompleted('w2', '2026-01-08T10:00:00.000Z', 90, []),
    ]);

    const spy = vi.spyOn(testDb.workouts, 'bulkPut');
    await workoutRepo.recomputeAllPRs(testDb);
    expect(spy).toHaveBeenCalledTimes(1);
    const written = spy.mock.calls[0][0] as ReadonlyArray<{ id: string }>;
    expect(written.map((w) => w.id)).toEqual(['w2']);

    // Second run: nothing changed -> no write at all
    spy.mockClear();
    await workoutRepo.recomputeAllPRs(testDb);
    expect(spy).not.toHaveBeenCalled();
  });
});
