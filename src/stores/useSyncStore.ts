import { create } from 'zustand';
import {
  clearLocalUserData,
  installDexieSyncHooks,
  setOnLocalMutation,
  setSyncActiveUser,
  syncWithFirestore,
} from '../data/sync/firestoreSync';
import { countPendingChanges, readSyncState, setLastSyncedUid } from '../data/sync/syncState';
import type { FirebaseClientConfig } from '../domain/sync';
import {
  clearCustomFirebaseConfig,
  getActiveFirebaseConfig,
  getFirebaseServices,
  saveCustomFirebaseConfig,
  type FirebaseConfigSource,
} from '../lib/firebase';

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

export interface SyncUser {
  uid: string;
  email: string | null;
}

interface SyncStoreState {
  configured: boolean;
  configSource: FirebaseConfigSource;
  projectId: string | null;
  authReady: boolean;
  user: SyncUser | null;
  status: SyncStatus;
  lastSyncedAt: string | null;
  pendingCount: number;
  errorMessage: string | null;

  init: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  signOut: (clearLocalData: boolean) => Promise<void>;
  triggerSync: (opts?: { forceFullPull?: boolean; silent?: boolean }) => Promise<boolean>;
  saveCustomConfig: (input: Partial<FirebaseClientConfig>) => Promise<boolean>;
  clearCustomConfig: () => Promise<void>;
}

let unsubscribeAuth: (() => void) | null = null;

function formatFirebaseError(err: unknown): string {
  if (!err || typeof err !== 'object') return 'Unexpected Firebase error.';
  const code = 'code' in err ? String((err as { code?: string }).code) : '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'No internet connection. Try again when online.';
    case 'permission-denied':
      return 'Access denied by Firestore rules. Check your email in firestore.rules.';
    default:
      return err instanceof Error ? err.message : 'Sync failed.';
  }
}

export const useSyncStore = create<SyncStoreState>((set, get) => ({
  configured: false,
  configSource: 'none',
  projectId: null,
  authReady: false,
  user: null,
  status: 'idle',
  lastSyncedAt: null,
  pendingCount: 0,
  errorMessage: null,

  init: async () => {
    installDexieSyncHooks();

    if (unsubscribeAuth) {
      unsubscribeAuth();
      unsubscribeAuth = null;
    }

    const active = getActiveFirebaseConfig();
    if (!active.config) {
      setSyncActiveUser(null);
      setOnLocalMutation(null);
      set({
        configured: false,
        configSource: 'none',
        projectId: null,
        authReady: true,
        user: null,
        status: 'idle',
        lastSyncedAt: null,
        pendingCount: 0,
        errorMessage: null,
      });
      return;
    }

    set({
      configured: true,
      configSource: active.source,
      projectId: active.config.projectId,
      authReady: false,
      errorMessage: null,
    });

    try {
      const services = await getFirebaseServices();
      if (!services) {
        set({ authReady: true, configured: false, configSource: 'none', projectId: null });
        return;
      }

      const { onAuthStateChanged } = await import('firebase/auth');

      setOnLocalMutation((pendingCount) => {
        const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
        set({
          pendingCount,
          status: isOnline ? get().status : 'offline',
        });
        if (isOnline && get().user) {
          void get().triggerSync({ silent: true });
        }
      });

      unsubscribeAuth = onAuthStateChanged(services.auth, (fbUser) => {
        if (fbUser) {
          setSyncActiveUser(fbUser.uid);
          const persisted = readSyncState(fbUser.uid);
          const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
          set({
            authReady: true,
            user: { uid: fbUser.uid, email: fbUser.email },
            lastSyncedAt: persisted.lastSyncedAt,
            pendingCount: countPendingChanges(persisted),
            status: isOnline ? 'idle' : 'offline',
            errorMessage: null,
          });
          if (isOnline) {
            void get().triggerSync({ silent: true });
          }
        } else {
          setSyncActiveUser(null);
          set({
            authReady: true,
            user: null,
            status: 'idle',
            lastSyncedAt: null,
            pendingCount: 0,
            errorMessage: null,
          });
        }
      });
    } catch (err) {
      set({
        authReady: true,
        status: 'error',
        errorMessage: formatFirebaseError(err),
      });
    }
  },

  signIn: async (email, password) => {
    const services = await getFirebaseServices();
    if (!services) {
      throw new Error('Firebase is not configured.');
    }
    const { signInWithEmailAndPassword } = await import('firebase/auth');
    try {
      set({ errorMessage: null });
      await signInWithEmailAndPassword(services.auth, email.trim(), password);
    } catch (err) {
      const msg = formatFirebaseError(err);
      set({ errorMessage: msg });
      throw new Error(msg);
    }
  },

  sendPasswordReset: async (email) => {
    const services = await getFirebaseServices();
    if (!services) {
      throw new Error('Firebase is not configured.');
    }
    const { sendPasswordResetEmail } = await import('firebase/auth');
    try {
      await sendPasswordResetEmail(services.auth, email.trim());
    } catch (err) {
      throw new Error(formatFirebaseError(err));
    }
  },

  signOut: async (clearLocalData) => {
    const services = await getFirebaseServices();
    setSyncActiveUser(null);
    if (services) {
      const { signOut } = await import('firebase/auth');
      await signOut(services.auth);
    }
    if (clearLocalData) {
      await clearLocalUserData();
      setLastSyncedUid(null);
    }
    set({
      user: null,
      status: 'idle',
      lastSyncedAt: null,
      pendingCount: 0,
      errorMessage: null,
    });
  },

  triggerSync: async (opts) => {
    const { user, configured } = get();
    if (!configured || !user) return false;

    const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
    if (!isOnline) {
      const persisted = readSyncState(user.uid);
      set({
        status: 'offline',
        pendingCount: countPendingChanges(persisted),
        errorMessage: null,
      });
      return false;
    }

    set({ status: 'syncing', errorMessage: null });
    try {
      const res = await syncWithFirestore(user.uid, {
        forceFullPull: opts?.forceFullPull,
      });
      set({
        status: 'synced',
        lastSyncedAt: res.lastSyncedAt,
        pendingCount: res.pendingCount,
        errorMessage: null,
      });
      return true;
    } catch (err) {
      const msg = formatFirebaseError(err);
      set({
        status: 'error',
        errorMessage: msg,
      });
      if (!opts?.silent) {
        throw new Error(msg);
      }
      return false;
    }
  },

  saveCustomConfig: async (input) => {
    const saved = await saveCustomFirebaseConfig(input);
    if (!saved) return false;
    await get().init();
    return true;
  },

  clearCustomConfig: async () => {
    if (get().user) {
      await get().signOut(false);
    }
    await clearCustomFirebaseConfig();
    await get().init();
  },
}));
