import { describe, expect, it } from 'vitest';
import { createDefaultSettings } from '../../data/seed';
import { SEED_EPOCH, SEED_EXERCISES } from '../../data/seedExercises';
import {
  mergeSyncedSettings,
  resolveLwwRecord,
  shouldSyncExercise,
  shouldSyncWorkout,
  stripUndefined,
  validateFirebaseConfig,
} from '../sync';
import type { Workout } from '../types';

describe('Cloud Sync pure domain helpers', () => {
  it('recursively strips undefined keys for Firestore compatibility', () => {
    const input = {
      id: 'w1',
      notes: 'Clean',
      optional: undefined,
      sets: [
        { id: 's1', side: 'R' as const, pairId: undefined, weightKg: 60 },
        { id: 's2', side: undefined, weightKg: null },
      ],
    };
    const cleaned = stripUndefined(input);
    expect('optional' in cleaned).toBe(false);
    expect('pairId' in cleaned.sets[0]).toBe(false);
    expect(cleaned.sets[0].side).toBe('R');
    expect('side' in cleaned.sets[1]).toBe(false);
    expect(cleaned.sets[1].weightKg).toBeNull();
  });

  it('skips untouched seed exercises and syncs custom, edited, archived, or deleted exercises', () => {
    const untouchedSeed = SEED_EXERCISES[0];
    expect(untouchedSeed.updatedAt).toBe(SEED_EPOCH);
    expect(shouldSyncExercise(untouchedSeed)).toBe(false);

    expect(shouldSyncExercise({ ...untouchedSeed, updatedAt: '2026-12-14T10:00:00.000Z' })).toBe(true);
    expect(shouldSyncExercise({ ...untouchedSeed, isCustom: true })).toBe(true);
    expect(shouldSyncExercise({ ...untouchedSeed, isArchived: true })).toBe(true);
    expect(shouldSyncExercise({ ...untouchedSeed, deletedAt: '2026-12-14T10:00:00.000Z' })).toBe(true);
  });

  it('syncs only completed workouts and keeps active workouts local', () => {
    const baseWorkout: Workout = {
      id: 'w1',
      name: 'Upper A',
      templateId: null,
      status: 'active',
      startedAt: '2026-12-14T10:00:00.000Z',
      completedAt: null,
      durationSec: 0,
      notes: '',
      exercises: [],
      createdAt: '2026-12-14T10:00:00.000Z',
      updatedAt: '2026-12-14T10:00:00.000Z',
      deletedAt: null,
    };
    expect(shouldSyncWorkout(baseWorkout)).toBe(false);
    expect(shouldSyncWorkout({ ...baseWorkout, status: 'completed' })).toBe(true);
  });

  it('resolves LWW conflicts deterministically by updatedAt timestamp', () => {
    const older = { updatedAt: '2026-12-14T10:00:00.000Z' };
    const newer = { updatedAt: '2026-12-14T12:00:00.000Z' };
    expect(resolveLwwRecord(undefined, older)).toBe('remote');
    expect(resolveLwwRecord(older, newer)).toBe('remote');
    expect(resolveLwwRecord(newer, older)).toBe('local');
    expect(resolveLwwRecord(newer, newer)).toBe('remote');
  });

  it('merges synced profile and preferences while preserving device-local metadata', () => {
    const local = {
      ...createDefaultSettings(),
      hasSeededDefaults: true,
      muscleTaxonomyVersion: 3,
      lastBackupAt: '2026-12-10T10:00:00.000Z',
      profileName: 'Old Name',
      updatedAt: '2026-12-14T08:00:00.000Z',
    };

    const mergedFromNewerRemote = mergeSyncedSettings(local, {
      profileName: 'Filip',
      heightCm: 184,
      targetWeightKg: 82.5,
      effortScale: 'rir',
      defaultRestSec: 120,
      weeklyRoutines: [
        {
          id: 'r1',
          name: 'PPL',
          days: [
            { kind: 'workout', templateId: null },
            { kind: 'workout', templateId: null },
            { kind: 'workout', templateId: null },
            { kind: 'rest' },
            { kind: 'workout', templateId: null },
            { kind: 'rest' },
            { kind: 'rest' },
          ],
          createdAt: '2026-12-14T10:00:00.000Z',
          updatedAt: '2026-12-14T10:00:00.000Z',
        },
      ],
      activeRoutineId: 'r1',
      routineLastEvaluatedDate: '2026-12-14',
      updatedAt: '2026-12-14T12:00:00.000Z',
      hasSeededDefaults: false,
      muscleTaxonomyVersion: 1,
    });

    expect(mergedFromNewerRemote.profileName).toBe('Filip');
    expect(mergedFromNewerRemote.heightCm).toBe(184);
    expect(mergedFromNewerRemote.targetWeightKg).toBe(82.5);
    expect(mergedFromNewerRemote.effortScale).toBe('rir');
    expect(mergedFromNewerRemote.defaultRestSec).toBe(120);
    expect(mergedFromNewerRemote.weeklyRoutines).toHaveLength(1);
    expect(mergedFromNewerRemote.activeRoutineId).toBe('r1');
    expect(mergedFromNewerRemote.routineLastEvaluatedDate).toBe('2026-12-14');
    // Device-local flags stay preserved
    expect(mergedFromNewerRemote.hasSeededDefaults).toBe(true);
    expect(mergedFromNewerRemote.muscleTaxonomyVersion).toBe(3);

    // Older remote should NOT overwrite newer local profile fields,
    // BUT per-date newer restDayLog entries MUST still merge via LWW
    const localWithRest = {
      ...local,
      restDayLog: {
        '2026-12-10': { active: true, source: 'manual' as const, updatedAt: '2026-12-10T10:00:00.000Z' },
        '2026-12-11': { active: false, source: 'manual' as const, updatedAt: '2026-12-12T10:00:00.000Z' },
      },
    };
    const keptLocal = mergeSyncedSettings(localWithRest, {
      profileName: 'Stale',
      updatedAt: '2026-12-13T08:00:00.000Z',
      restDayLog: {
        '2026-12-11': { active: true, source: 'manual', updatedAt: '2026-12-11T10:00:00.000Z' },
        '2026-12-12': { active: true, source: 'routine', updatedAt: '2026-12-13T09:00:00.000Z' },
      },
    });
    expect(keptLocal.profileName).toBe('Old Name');
    expect(keptLocal.restDayLog?.['2026-12-10']?.active).toBe(true);
    expect(keptLocal.restDayLog?.['2026-12-11']?.active).toBe(false); // local 12-12 beats remote 12-11
    expect(keptLocal.restDayLog?.['2026-12-12']?.active).toBe(true); // remote 12-12 added
  });

  it('validates Firebase Web App config objects', () => {
    expect(
      validateFirebaseConfig({
        apiKey: ' AIzaSyTest123 ',
        authDomain: 'my-app.firebaseapp.com',
        projectId: 'my-app-123',
        appId: '1:12345:web:abcdef',
      }),
    ).toEqual({
      apiKey: 'AIzaSyTest123',
      authDomain: 'my-app.firebaseapp.com',
      projectId: 'my-app-123',
      appId: '1:12345:web:abcdef',
    });

    expect(validateFirebaseConfig({ apiKey: 'AIza', authDomain: '', projectId: 'x', appId: 'y' })).toBeNull();
    expect(
      validateFirebaseConfig({
        apiKey: 'AIza',
        authDomain: 'a.firebaseapp.com',
        projectId: 'invalid project!',
        appId: '1:2:web:3',
      }),
    ).toBeNull();
  });
});
