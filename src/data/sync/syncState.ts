export type SyncCollectionKey = 'exercises' | 'templates' | 'workouts' | 'bodyWeightEntries';

export interface DirtyQueue {
  exercises: string[];
  templates: string[];
  workouts: string[];
  bodyWeightEntries: string[];
  settings: boolean;
}

export interface PersistedSyncState {
  lastSyncedAt: string | null;
  lastPullMillis: number;
  hasCompletedInitialSync: boolean;
  dirty: DirtyQueue;
}

const SYNC_STATE_PREFIX = 'trainheavy_sync_v1_';
const LAST_SYNCED_UID_KEY = 'trainheavy_last_synced_uid_v1';
const syncStateCache = new Map<string, PersistedSyncState>();

function createEmptySyncState(): PersistedSyncState {
  return {
    lastSyncedAt: null,
    lastPullMillis: 0,
    hasCompletedInitialSync: false,
    dirty: {
      exercises: [],
      templates: [],
      workouts: [],
      bodyWeightEntries: [],
      settings: false,
    },
  };
}

export function getLastSyncedUid(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(LAST_SYNCED_UID_KEY);
  } catch {
    return null;
  }
}

export function setLastSyncedUid(uid: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (uid) {
      window.localStorage.setItem(LAST_SYNCED_UID_KEY, uid);
    } else {
      window.localStorage.removeItem(LAST_SYNCED_UID_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function readSyncState(uid: string): PersistedSyncState {
  if (typeof window === 'undefined') return createEmptySyncState();
  const cached = syncStateCache.get(uid);
  if (cached) return cached;
  try {
    const raw = window.localStorage.getItem(`${SYNC_STATE_PREFIX}${uid}`);
    if (!raw) {
      const empty = createEmptySyncState();
      syncStateCache.set(uid, empty);
      return empty;
    }
    const parsed = JSON.parse(raw) as Partial<PersistedSyncState>;
    const dirty = parsed.dirty;
    const state: PersistedSyncState = {
      lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : null,
      lastPullMillis:
        typeof parsed.lastPullMillis === 'number' && Number.isFinite(parsed.lastPullMillis)
          ? parsed.lastPullMillis
          : 0,
      hasCompletedInitialSync: Boolean(parsed.hasCompletedInitialSync),
      dirty: {
        exercises: Array.isArray(dirty?.exercises) ? dirty.exercises : [],
        templates: Array.isArray(dirty?.templates) ? dirty.templates : [],
        workouts: Array.isArray(dirty?.workouts) ? dirty.workouts : [],
        bodyWeightEntries: Array.isArray(dirty?.bodyWeightEntries) ? dirty.bodyWeightEntries : [],
        settings: Boolean(dirty?.settings),
      },
    };
    syncStateCache.set(uid, state);
    return state;
  } catch {
    return createEmptySyncState();
  }
}

export function writeSyncState(uid: string, state: PersistedSyncState): void {
  syncStateCache.set(uid, state);
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${SYNC_STATE_PREFIX}${uid}`, JSON.stringify(state));
  } catch {
    // Ignore storage errors
  }
}

export function clearSyncState(uid: string): void {
  syncStateCache.delete(uid);
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(`${SYNC_STATE_PREFIX}${uid}`);
  } catch {
    // Ignore storage errors
  }
}

export function markCollectionDirty(uid: string, col: SyncCollectionKey, id: string): PersistedSyncState {
  const state = readSyncState(uid);
  if (!state.dirty[col].includes(id)) {
    state.dirty[col] = [...state.dirty[col], id];
    writeSyncState(uid, state);
  }
  return state;
}

export function markSettingsDirty(uid: string): PersistedSyncState {
  const state = readSyncState(uid);
  if (!state.dirty.settings) {
    state.dirty.settings = true;
    writeSyncState(uid, state);
  }
  return state;
}

export function countPendingChanges(state: PersistedSyncState): number {
  return (
    state.dirty.exercises.length +
    state.dirty.templates.length +
    state.dirty.workouts.length +
    state.dirty.bodyWeightEntries.length +
    (state.dirty.settings ? 1 : 0)
  );
}
