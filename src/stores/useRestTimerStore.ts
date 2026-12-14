import { create } from 'zustand';
import {
  acquireWakeLock,
  playRestCompleteChime,
  releaseWakeLock,
  triggerRestCompleteVibration,
  unlockAudio,
} from '../lib/pwa';

const STORAGE_KEY = 'trainheavy_rest_timer_v1';

interface PersistedTimer {
  endsAt: number | null;
  totalSec: number;
  pausedRemainingSec: number | null;
  keepAwake: boolean;
  soundEnabled: boolean;
}

function loadPersisted(): PersistedTimer {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        endsAt: null,
        totalSec: 90,
        pausedRemainingSec: null,
        keepAwake: true,
        soundEnabled: true,
      };
    }
    const parsed = JSON.parse(raw) as Partial<PersistedTimer>;
    const endsAt = typeof parsed.endsAt === 'number' && parsed.endsAt > Date.now() ? parsed.endsAt : null;
    return {
      endsAt,
      totalSec: typeof parsed.totalSec === 'number' ? parsed.totalSec : 90,
      pausedRemainingSec:
        typeof parsed.pausedRemainingSec === 'number' ? parsed.pausedRemainingSec : null,
      keepAwake: parsed.keepAwake ?? true,
      soundEnabled: parsed.soundEnabled ?? true,
    };
  } catch {
    return {
      endsAt: null,
      totalSec: 90,
      pausedRemainingSec: null,
      keepAwake: true,
      soundEnabled: true,
    };
  }
}

function savePersisted(data: PersistedTimer): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota issues
  }
}

interface RestTimerState {
  endsAt: number | null;
  totalSec: number;
  remainingSec: number;
  isRunning: boolean;
  isPaused: boolean;
  keepAwake: boolean;
  soundEnabled: boolean;
  justCompletedAt: number | null;

  start: (durationSec: number, opts?: { keepAwake?: boolean; soundEnabled?: boolean }) => void;
  pause: () => void;
  resume: () => void;
  adjust: (deltaSec: number) => void;
  stop: () => void;
  tick: () => void;
  syncPrefs: (prefs: { keepAwake?: boolean; soundEnabled?: boolean }) => void;
}

const initial = loadPersisted();
const initialRemaining = initial.endsAt
  ? Math.max(0, Math.ceil((initial.endsAt - Date.now()) / 1000))
  : (initial.pausedRemainingSec ?? 0);

export const useRestTimerStore = create<RestTimerState>((set, get) => ({
  endsAt: initial.endsAt,
  totalSec: initial.totalSec,
  remainingSec: initialRemaining,
  isRunning: initial.endsAt !== null && initialRemaining > 0,
  isPaused: initial.endsAt === null && (initial.pausedRemainingSec ?? 0) > 0,
  keepAwake: initial.keepAwake,
  soundEnabled: initial.soundEnabled,
  justCompletedAt: null,

  start: (durationSec, opts) => {
    const safeDuration = Math.max(5, Math.round(durationSec));
    const endsAt = Date.now() + safeDuration * 1000;
    const keepAwake = opts?.keepAwake ?? get().keepAwake;
    const soundEnabled = opts?.soundEnabled ?? get().soundEnabled;

    if (soundEnabled) {
      unlockAudio();
    }
    if (keepAwake) {
      void acquireWakeLock();
    }

    savePersisted({
      endsAt,
      totalSec: safeDuration,
      pausedRemainingSec: null,
      keepAwake,
      soundEnabled,
    });

    set({
      endsAt,
      totalSec: safeDuration,
      remainingSec: safeDuration,
      isRunning: true,
      isPaused: false,
      keepAwake,
      soundEnabled,
      justCompletedAt: null,
    });
  },

  pause: () => {
    const state = get();
    if (!state.isRunning || !state.endsAt) return;
    const rem = Math.max(1, Math.ceil((state.endsAt - Date.now()) / 1000));
    void releaseWakeLock();

    savePersisted({
      endsAt: null,
      totalSec: state.totalSec,
      pausedRemainingSec: rem,
      keepAwake: state.keepAwake,
      soundEnabled: state.soundEnabled,
    });

    set({
      endsAt: null,
      remainingSec: rem,
      isRunning: false,
      isPaused: true,
    });
  },

  resume: () => {
    const state = get();
    if (!state.isPaused || state.remainingSec <= 0) return;
    const endsAt = Date.now() + state.remainingSec * 1000;
    if (state.soundEnabled) unlockAudio();
    if (state.keepAwake) void acquireWakeLock();

    savePersisted({
      endsAt,
      totalSec: state.totalSec,
      pausedRemainingSec: null,
      keepAwake: state.keepAwake,
      soundEnabled: state.soundEnabled,
    });

    set({
      endsAt,
      isRunning: true,
      isPaused: false,
    });
  },

  adjust: (deltaSec) => {
    const state = get();
    if (state.isRunning && state.endsAt) {
      const nextEndsAt = Math.max(Date.now() + 1000, state.endsAt + deltaSec * 1000);
      const nextRem = Math.max(1, Math.ceil((nextEndsAt - Date.now()) / 1000));
      const nextTotal = Math.max(state.totalSec, nextRem);
      savePersisted({
        endsAt: nextEndsAt,
        totalSec: nextTotal,
        pausedRemainingSec: null,
        keepAwake: state.keepAwake,
        soundEnabled: state.soundEnabled,
      });
      set({ endsAt: nextEndsAt, totalSec: nextTotal, remainingSec: nextRem });
    } else if (state.isPaused) {
      const nextRem = Math.max(5, state.remainingSec + deltaSec);
      const nextTotal = Math.max(state.totalSec, nextRem);
      savePersisted({
        endsAt: null,
        totalSec: nextTotal,
        pausedRemainingSec: nextRem,
        keepAwake: state.keepAwake,
        soundEnabled: state.soundEnabled,
      });
      set({ totalSec: nextTotal, remainingSec: nextRem });
    }
  },

  stop: () => {
    const state = get();
    void releaseWakeLock();
    savePersisted({
      endsAt: null,
      totalSec: state.totalSec,
      pausedRemainingSec: null,
      keepAwake: state.keepAwake,
      soundEnabled: state.soundEnabled,
    });
    set({
      endsAt: null,
      remainingSec: 0,
      isRunning: false,
      isPaused: false,
    });
  },

  tick: () => {
    const state = get();
    if (!state.isRunning || !state.endsAt) return;
    const rem = Math.ceil((state.endsAt - Date.now()) / 1000);
    if (rem <= 0) {
      void releaseWakeLock();
      if (state.soundEnabled) {
        playRestCompleteChime();
      }
      triggerRestCompleteVibration();

      savePersisted({
        endsAt: null,
        totalSec: state.totalSec,
        pausedRemainingSec: null,
        keepAwake: state.keepAwake,
        soundEnabled: state.soundEnabled,
      });

      set({
        endsAt: null,
        remainingSec: 0,
        isRunning: false,
        isPaused: false,
        justCompletedAt: Date.now(),
      });
    } else if (rem !== state.remainingSec) {
      set({ remainingSec: rem });
    }
  },

  syncPrefs: (prefs) => {
    const state = get();
    const keepAwake = prefs.keepAwake ?? state.keepAwake;
    const soundEnabled = prefs.soundEnabled ?? state.soundEnabled;

    if (state.isRunning) {
      if (keepAwake) void acquireWakeLock();
      else void releaseWakeLock();
    }

    savePersisted({
      endsAt: state.endsAt,
      totalSec: state.totalSec,
      pausedRemainingSec: state.isPaused ? state.remainingSec : null,
      keepAwake,
      soundEnabled,
    });
    set({ keepAwake, soundEnabled });
  },
}));
