import { SEED_EPOCH } from '../data/seedExercises';
import { sanitizeBackupSettings } from './backup';
import type { Exercise, RestDayRecord, Settings, Workout } from './types';

export const SYNC_SCHEMA_VERSION = 2;

export interface FirebaseClientConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
}

/**
 * Recursively strips keys with `undefined` values because Firestore rejects `undefined`.
 */
export function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

/**
 * Skips untouched built-in seed exercises so initial sync stays fast and lean.
 * Custom, edited, archived, or soft-deleted exercises always sync.
 */
export function shouldSyncExercise(ex: Exercise): boolean {
  if (ex.isCustom || ex.isArchived || ex.deletedAt !== null) {
    return true;
  }
  return ex.updatedAt !== SEED_EPOCH;
}

/**
 * Active in-progress workouts stay strictly local until finished (status === 'completed').
 */
export function shouldSyncWorkout(workout: Workout): boolean {
  return workout.status === 'completed';
}

function toTimestampMs(iso: string | undefined): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Deterministic Last-Write-Wins comparison using client `updatedAt` ISO timestamps.
 */
export function resolveLwwRecord<T extends { updatedAt: string }>(
  local: T | undefined,
  remote: T,
): 'remote' | 'local' {
  if (!local) return 'remote';
  const remoteMs = toTimestampMs(remote.updatedAt);
  const localMs = toTimestampMs(local.updatedAt);
  return remoteMs >= localMs ? 'remote' : 'local';
}

/**
 * Per-date Last-Write-Wins merge for `restDayLog` so offline edits on multiple devices
 * never clobber one another even if another settings field was modified later.
 */
export function mergeRestDayLogs(
  localLog?: Record<string, RestDayRecord>,
  remoteLog?: Record<string, RestDayRecord>,
): { merged: Record<string, RestDayRecord>; changedFromLocal: boolean } {
  const local = localLog ?? {};
  const remote = remoteLog ?? {};
  const merged: Record<string, RestDayRecord> = { ...local };
  let changedFromLocal = false;

  for (const [dateKey, remoteRec] of Object.entries(remote)) {
    const localRec = local[dateKey];
    if (!localRec || toTimestampMs(remoteRec.updatedAt) >= toTimestampMs(localRec.updatedAt)) {
      if (
        !localRec ||
        localRec.active !== remoteRec.active ||
        localRec.source !== remoteRec.source ||
        localRec.updatedAt !== remoteRec.updatedAt
      ) {
        changedFromLocal = true;
      }
      merged[dateKey] = remoteRec;
    }
  }

  return { merged, changedFromLocal };
}

/**
 * Merges synced profile & training preference fields from remote settings while preserving
 * device-local metadata such as `hasSeededDefaults` and `muscleTaxonomyVersion`.
 * `restDayLog` is always merged per-date via LWW regardless of which Settings doc won.
 */
export function mergeSyncedSettings(local: Settings, remoteRaw: unknown): Settings {
  const remote = sanitizeBackupSettings(remoteRaw);
  const { merged: mergedRestDayLog, changedFromLocal } = mergeRestDayLogs(
    local.restDayLog,
    remote.restDayLog,
  );

  const winner = resolveLwwRecord(local, remote);
  if (winner === 'local') {
    if (!changedFromLocal) return local;
    return {
      ...local,
      restDayLog: mergedRestDayLog,
    };
  }

  return {
    ...local,
    effortScale: remote.effortScale,
    defaultRestSec: remote.defaultRestSec,
    autoStartRestTimer: remote.autoStartRestTimer,
    wakeLockDuringRest: remote.wakeLockDuringRest,
    timerSoundEnabled: remote.timerSoundEnabled,
    profileName: remote.profileName,
    heightCm: remote.heightCm,
    targetWeightKg: remote.targetWeightKg,
    weeklyRoutines: remote.weeklyRoutines ?? local.weeklyRoutines,
    activeRoutineId:
      remote.activeRoutineId !== undefined ? remote.activeRoutineId : local.activeRoutineId,
    routineLastEvaluatedDate:
      remote.routineLastEvaluatedDate !== undefined
        ? remote.routineLastEvaluatedDate
        : local.routineLastEvaluatedDate,
    restDayLog: mergedRestDayLog,
    updatedAt: remote.updatedAt,
  };
}

/**
 * Validates the 4 required Firebase Web App config strings.
 */
export function validateFirebaseConfig(
  input: Partial<FirebaseClientConfig> | null | undefined,
): FirebaseClientConfig | null {
  if (!input || typeof input !== 'object') return null;
  const apiKey = typeof input.apiKey === 'string' ? input.apiKey.trim() : '';
  const authDomain = typeof input.authDomain === 'string' ? input.authDomain.trim() : '';
  const projectId = typeof input.projectId === 'string' ? input.projectId.trim() : '';
  const appId = typeof input.appId === 'string' ? input.appId.trim() : '';

  if (!apiKey || !authDomain || !projectId || !appId) {
    return null;
  }
  if (!/^[a-z0-9-]+$/i.test(projectId)) {
    return null;
  }

  return { apiKey, authDomain, projectId, appId };
}
