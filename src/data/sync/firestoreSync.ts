import type { Firestore, Timestamp } from 'firebase/firestore/lite';
import { normalizeExerciseMuscles } from '../../domain/muscles';
import {
  mergeSyncedSettings,
  resolveLwwRecord,
  shouldSyncExercise,
  shouldSyncWorkout,
  stripUndefined,
  SYNC_SCHEMA_VERSION,
} from '../../domain/sync';
import type { BodyWeightEntry, Exercise, Settings, Template, Workout } from '../../domain/types';
import { getFirebaseServices } from '../../lib/firebase';
import { nowIso } from '../../lib/id';
import { db } from '../db';
import { workoutRepo } from '../repositories/workoutRepo';
import { ensureDatabaseSeeded, resetSeedCache } from '../seed';
import {
  clearSyncState,
  countPendingChanges,
  getLastSyncedUid,
  markCollectionDirty,
  markSettingsDirty,
  readSyncState,
  setLastSyncedUid,
  writeSyncState,
  type SyncCollectionKey,
} from './syncState';

interface RemoteEnvelope<T> {
  schemaVersion: number;
  data: T;
  updatedAt: string;
  syncedAt?: Timestamp;
}

export interface SyncRunResult {
  pushedCount: number;
  pulledCount: number;
  lastSyncedAt: string;
  pendingCount: number;
}

const MAX_BATCH_OPS = 400;

let activeUid: string | null = null;
let isApplyingRemote = false;
let hooksInstalled = false;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let onLocalMutationCallback: ((pendingCount: number, immediate?: boolean) => void) | null = null;

export function setSyncActiveUser(uid: string | null): void {
  activeUid = uid;
}

export function setOnLocalMutation(cb: ((pendingCount: number, immediate?: boolean) => void) | null): void {
  onLocalMutationCallback = cb;
}

function notifyDirty(pendingCount: number, immediate = false): void {
  if (!onLocalMutationCallback) return;
  if (immediate) {
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    onLocalMutationCallback(pendingCount, true);
    return;
  }

  if (debounceTimer) {
    clearTimeout(debounceTimer);
  }
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    onLocalMutationCallback?.(pendingCount, false);
  }, 2000);
}

function recordCollectionChange(col: SyncCollectionKey, id: string, immediate = false): void {
  if (isApplyingRemote || !activeUid) return;
  const state = markCollectionDirty(activeUid, col, id);
  notifyDirty(countPendingChanges(state), immediate);
}

function recordSettingsChange(): void {
  if (isApplyingRemote || !activeUid) return;
  const state = markSettingsDirty(activeUid);
  notifyDirty(countPendingChanges(state), false);
}

/**
 * Installs Dexie create/update hooks once on the default IndexedDB instance so every
 * user mutation is automatically tracked for offline-safe Firestore sync.
 */
export function installDexieSyncHooks(): void {
  if (hooksInstalled) return;
  hooksInstalled = true;

  db.exercises.hook('creating', (primKey, obj) => {
    if (shouldSyncExercise(obj)) {
      recordCollectionChange('exercises', String(primKey || obj.id));
    }
  });
  db.exercises.hook('updating', (modifications, primKey, obj) => {
    const merged = { ...obj, ...(modifications as Partial<Exercise>) };
    if (shouldSyncExercise(merged)) {
      recordCollectionChange('exercises', String(primKey || obj.id));
    }
  });

  db.templates.hook('creating', (primKey, obj) => {
    recordCollectionChange('templates', String(primKey || obj.id));
  });
  db.templates.hook('updating', (_modifications, primKey, obj) => {
    recordCollectionChange('templates', String(primKey || obj.id));
  });

  db.workouts.hook('creating', (primKey, obj) => {
    if (shouldSyncWorkout(obj)) {
      recordCollectionChange('workouts', String(primKey || obj.id), true);
    }
  });
  db.workouts.hook('updating', (modifications, primKey, obj) => {
    const merged = { ...obj, ...(modifications as Partial<Workout>) };
    if (shouldSyncWorkout(merged)) {
      // Trigger immediate push when a workout transitions to completed
      const justCompleted = obj.status !== 'completed' && merged.status === 'completed';
      recordCollectionChange('workouts', String(primKey || obj.id), justCompleted);
    }
  });

  db.bodyWeightEntries.hook('creating', (primKey, obj) => {
    recordCollectionChange('bodyWeightEntries', String(primKey || obj.id));
  });
  db.bodyWeightEntries.hook('updating', (_modifications, primKey, obj) => {
    recordCollectionChange('bodyWeightEntries', String(primKey || obj.id));
  });

  db.settings.hook('creating', () => {
    recordSettingsChange();
  });
  db.settings.hook('updating', () => {
    recordSettingsChange();
  });
}

/**
 * Clears all local IndexedDB user tables and re-seeds clean built-in defaults.
 * Used when switching accounts or when explicitly requested on Sign Out.
 */
export async function clearLocalUserData(): Promise<void> {
  isApplyingRemote = true;
  try {
    await db.transaction(
      'rw',
      db.exercises,
      db.templates,
      db.workouts,
      db.bodyWeightEntries,
      db.settings,
      async () => {
        await Promise.all([
          db.exercises.clear(),
          db.templates.clear(),
          db.workouts.clear(),
          db.bodyWeightEntries.clear(),
          db.settings.clear(),
        ]);
      },
    );
    resetSeedCache();
    await ensureDatabaseSeeded(db);
  } finally {
    isApplyingRemote = false;
  }
}

async function enqueueAllLocalDataForInitialSync(uid: string): Promise<void> {
  const state = readSyncState(uid);
  const [exercises, templates, workouts, weights] = await Promise.all([
    db.exercises.toArray(),
    db.templates.toArray(),
    db.workouts.toArray(),
    db.bodyWeightEntries.toArray(),
  ]);

  const exSet = new Set(state.dirty.exercises);
  for (const ex of exercises) {
    if (shouldSyncExercise(ex)) exSet.add(ex.id);
  }

  const tplSet = new Set(state.dirty.templates);
  for (const tpl of templates) {
    tplSet.add(tpl.id);
  }

  const wSet = new Set(state.dirty.workouts);
  for (const w of workouts) {
    if (shouldSyncWorkout(w)) wSet.add(w.id);
  }

  const bwSet = new Set(state.dirty.bodyWeightEntries);
  for (const bw of weights) {
    bwSet.add(bw.id);
  }

  state.dirty = {
    exercises: Array.from(exSet),
    templates: Array.from(tplSet),
    workouts: Array.from(wSet),
    bodyWeightEntries: Array.from(bwSet),
    settings: true,
  };
  writeSyncState(uid, state);
}

interface PendingWriteOp {
  pathSegments: [string, string, string, string];
  payload: Record<string, unknown>;
}

async function commitBatchedWrites(firestore: Firestore, ops: PendingWriteOp[]): Promise<void> {
  if (ops.length === 0) return;
  const { doc, serverTimestamp, writeBatch } = await import('firebase/firestore/lite');

  for (let i = 0; i < ops.length; i += MAX_BATCH_OPS) {
    const chunk = ops.slice(i, i + MAX_BATCH_OPS);
    const batch = writeBatch(firestore);
    for (const op of chunk) {
      const ref = doc(firestore, ...op.pathSegments);
      batch.set(ref, {
        ...op.payload,
        syncedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  }
}

let inFlightSync: Promise<SyncRunResult> | null = null;

/**
 * Executes a full Push + Incremental Pull sync cycle with Cloud Firestore.
 */
export async function syncWithFirestore(
  uid: string,
  options?: { forceFullPull?: boolean },
): Promise<SyncRunResult> {
  if (inFlightSync) {
    return inFlightSync;
  }

  const run = async (): Promise<SyncRunResult> => {
    const services = await getFirebaseServices();
    if (!services) {
      throw new Error('Firebase is not configured.');
    }

    const { firestore } = services;
    const { collection, doc, getDoc, getDocs, query, Timestamp, where } = await import(
      'firebase/firestore/lite'
    );

    // Guard against cross-account local data mixing when a different user signs in
    const prevUid = getLastSyncedUid();
    if (prevUid && prevUid !== uid) {
      await clearLocalUserData();
      clearSyncState(uid);
    }

    let state = readSyncState(uid);
    if (!state.hasCompletedInitialSync) {
      await enqueueAllLocalDataForInitialSync(uid);
      state = readSyncState(uid);
    }

    const pullCursorMillis = options?.forceFullPull ? 0 : state.lastPullMillis;

    // 1) PUSH local dirty records in batches
    const ops: PendingWriteOp[] = [];
    const pushedCollections: Record<SyncCollectionKey, Set<string>> = {
      exercises: new Set(state.dirty.exercises),
      templates: new Set(state.dirty.templates),
      workouts: new Set(state.dirty.workouts),
      bodyWeightEntries: new Set(state.dirty.bodyWeightEntries),
    };
    const pushSettings = state.dirty.settings;

    const [exItems, tplItems, wItems, bwItems, localSettings] = await Promise.all([
      pushedCollections.exercises.size > 0
        ? db.exercises.bulkGet(Array.from(pushedCollections.exercises))
        : Promise.resolve([]),
      pushedCollections.templates.size > 0
        ? db.templates.bulkGet(Array.from(pushedCollections.templates))
        : Promise.resolve([]),
      pushedCollections.workouts.size > 0
        ? db.workouts.bulkGet(Array.from(pushedCollections.workouts))
        : Promise.resolve([]),
      pushedCollections.bodyWeightEntries.size > 0
        ? db.bodyWeightEntries.bulkGet(Array.from(pushedCollections.bodyWeightEntries))
        : Promise.resolve([]),
      pushSettings ? db.settings.get('app') : Promise.resolve(undefined),
    ]);

    for (const item of exItems) {
      if (!item || !shouldSyncExercise(item)) continue;
      ops.push({
        pathSegments: ['users', uid, 'exercises', item.id],
        payload: {
          schemaVersion: SYNC_SCHEMA_VERSION,
          data: stripUndefined(item),
          updatedAt: item.updatedAt,
        },
      });
    }

    for (const item of tplItems) {
      if (!item) continue;
      ops.push({
        pathSegments: ['users', uid, 'templates', item.id],
        payload: {
          schemaVersion: SYNC_SCHEMA_VERSION,
          data: stripUndefined(item),
          updatedAt: item.updatedAt,
        },
      });
    }

    for (const item of wItems) {
      if (!item || !shouldSyncWorkout(item)) continue;
      ops.push({
        pathSegments: ['users', uid, 'workouts', item.id],
        payload: {
          schemaVersion: SYNC_SCHEMA_VERSION,
          data: stripUndefined(item),
          updatedAt: item.updatedAt,
        },
      });
    }

    for (const item of bwItems) {
      if (!item) continue;
      ops.push({
        pathSegments: ['users', uid, 'bodyWeightEntries', item.id],
        payload: {
          schemaVersion: SYNC_SCHEMA_VERSION,
          data: stripUndefined(item),
          updatedAt: item.updatedAt,
        },
      });
    }

    if (localSettings) {
      ops.push({
        pathSegments: ['users', uid, 'meta', 'settings'],
        payload: {
          schemaVersion: SYNC_SCHEMA_VERSION,
          data: stripUndefined({
            effortScale: localSettings.effortScale,
            defaultRestSec: localSettings.defaultRestSec,
            autoStartRestTimer: localSettings.autoStartRestTimer,
            wakeLockDuringRest: localSettings.wakeLockDuringRest,
            timerSoundEnabled: localSettings.timerSoundEnabled,
            profileName: localSettings.profileName ?? '',
            heightCm: localSettings.heightCm ?? null,
            targetWeightKg: localSettings.targetWeightKg ?? null,
            weeklyRoutines: localSettings.weeklyRoutines,
            activeRoutineId: localSettings.activeRoutineId,
            routineLastEvaluatedDate: localSettings.routineLastEvaluatedDate,
            restDayLog: localSettings.restDayLog,
            updatedAt: localSettings.updatedAt,
          }),
          updatedAt: localSettings.updatedAt,
        },
      });
    }

    await commitBatchedWrites(firestore, ops);

    // Clear only the IDs we just pushed (preserving anything dirtied concurrently during push)
    const afterPushState = readSyncState(uid);
    afterPushState.dirty = {
      exercises: afterPushState.dirty.exercises.filter((id) => !pushedCollections.exercises.has(id)),
      templates: afterPushState.dirty.templates.filter((id) => !pushedCollections.templates.has(id)),
      workouts: afterPushState.dirty.workouts.filter((id) => !pushedCollections.workouts.has(id)),
      bodyWeightEntries: afterPushState.dirty.bodyWeightEntries.filter(
        (id) => !pushedCollections.bodyWeightEntries.has(id),
      ),
      settings: pushSettings ? false : afterPushState.dirty.settings,
    };
    writeSyncState(uid, afterPushState);

    // 2) PULL remote documents updated since pullCursorMillis
    let maxSeenMillis = pullCursorMillis;
    const pullCollection = async <T extends { id: string; updatedAt: string }>(
      colName: SyncCollectionKey,
    ): Promise<T[]> => {
      const colRef = collection(firestore, 'users', uid, colName);
      const snap =
        pullCursorMillis > 0
          ? await getDocs(
              query(colRef, where('syncedAt', '>', Timestamp.fromMillis(pullCursorMillis))),
            )
          : await getDocs(colRef);

      const results: T[] = [];
      for (const d of snap.docs) {
        const env = d.data() as RemoteEnvelope<T>;
        if (!env || !env.data || typeof env.data !== 'object') continue;
        const syncedMs = env.syncedAt?.toMillis?.() ?? 0;
        if (syncedMs > maxSeenMillis) {
          maxSeenMillis = syncedMs;
        }
        results.push(env.data);
      }
      return results;
    };

    const [remoteExercises, remoteTemplates, remoteWorkouts, remoteWeights, remoteSettingsSnap] =
      await Promise.all([
        pullCollection<Exercise>('exercises'),
        pullCollection<Template>('templates'),
        pullCollection<Workout>('workouts'),
        pullCollection<BodyWeightEntry>('bodyWeightEntries'),
        getDoc(doc(firestore, 'users', uid, 'meta', 'settings')),
      ]);

    const remoteSettingsEnv = remoteSettingsSnap.exists()
      ? (remoteSettingsSnap.data() as RemoteEnvelope<Partial<Settings>>)
      : null;
    if (remoteSettingsEnv?.syncedAt?.toMillis) {
      const ms = remoteSettingsEnv.syncedAt.toMillis();
      if (ms > maxSeenMillis) maxSeenMillis = ms;
    }

    // 3) MERGE pulled remote data into Dexie using LWW under `isApplyingRemote` guard
    let pulledCount = 0;
    let workoutsChanged = false;
    const syncedIso = nowIso();

    isApplyingRemote = true;
    try {
      await db.transaction(
        'rw',
        db.exercises,
        db.templates,
        db.workouts,
        db.bodyWeightEntries,
        db.settings,
        async () => {
          if (remoteExercises.length > 0) {
            const existing = await db.exercises.bulkGet(remoteExercises.map((e) => e.id));
            const toPut: Exercise[] = [];
            remoteExercises.forEach((remote, idx) => {
              const local = existing[idx];
              if (resolveLwwRecord(local, remote) === 'remote') {
                const norm = normalizeExerciseMuscles(
                  remote.primaryMuscle,
                  remote.secondaryMuscles ?? [],
                );
                toPut.push({
                  ...remote,
                  primaryMuscle: norm.primaryMuscle,
                  secondaryMuscles: norm.secondaryMuscles,
                });
              }
            });
            if (toPut.length > 0) {
              await db.exercises.bulkPut(toPut);
              pulledCount += toPut.length;
            }
          }

          if (remoteTemplates.length > 0) {
            const existing = await db.templates.bulkGet(remoteTemplates.map((t) => t.id));
            const toPut: Template[] = [];
            remoteTemplates.forEach((remote, idx) => {
              const local = existing[idx];
              if (resolveLwwRecord(local, remote) === 'remote') {
                toPut.push(remote);
              }
            });
            if (toPut.length > 0) {
              await db.templates.bulkPut(toPut);
              pulledCount += toPut.length;
            }
          }

          if (remoteWorkouts.length > 0) {
            const existing = await db.workouts.bulkGet(remoteWorkouts.map((w) => w.id));
            const toPut: Workout[] = [];
            remoteWorkouts.forEach((remote, idx) => {
              if (!shouldSyncWorkout(remote)) return;
              const local = existing[idx];
              if (resolveLwwRecord(local, remote) === 'remote') {
                toPut.push(remote);
              }
            });
            if (toPut.length > 0) {
              await db.workouts.bulkPut(toPut);
              pulledCount += toPut.length;
              workoutsChanged = true;
            }
          }

          if (remoteWeights.length > 0) {
            const existing = await db.bodyWeightEntries.bulkGet(remoteWeights.map((b) => b.id));
            const toPut: BodyWeightEntry[] = [];
            remoteWeights.forEach((remote, idx) => {
              const local = existing[idx];
              if (resolveLwwRecord(local, remote) === 'remote') {
                toPut.push(remote);
              }
            });
            if (toPut.length > 0) {
              await db.bodyWeightEntries.bulkPut(toPut);
              pulledCount += toPut.length;
            }
          }

          const localSettings = await db.settings.get('app');
          if (localSettings) {
            const merged = remoteSettingsEnv?.data
              ? mergeSyncedSettings(localSettings, remoteSettingsEnv.data)
              : localSettings;
            if (merged !== localSettings) {
              pulledCount += 1;
            }
            // Mark automatic cloud sync as a completed backup so "Backup Due" badge clears
            await db.settings.put({
              ...merged,
              lastBackupAt: syncedIso,
              workoutsSinceBackup: 0,
            });
          }
        },
      );

      if (workoutsChanged) {
        await workoutRepo.recomputeAllPRs(db);
      }
    } finally {
      isApplyingRemote = false;
    }

    // 4) Persist new cursor & lastSyncedUid
    const finalState = readSyncState(uid);
    finalState.lastSyncedAt = syncedIso;
    // Subtract 1s overlap safety margin only when advancing cursor from real timestamps
    finalState.lastPullMillis = maxSeenMillis > 0 ? maxSeenMillis : Date.now();
    finalState.hasCompletedInitialSync = true;
    writeSyncState(uid, finalState);
    setLastSyncedUid(uid);

    return {
      pushedCount: ops.length,
      pulledCount,
      lastSyncedAt: syncedIso,
      pendingCount: countPendingChanges(finalState),
    };
  };

  inFlightSync = run().finally(() => {
    inFlightSync = null;
  });

  return inFlightSync;
}
