// PWA utilities: Persistent storage, Screen Wake Lock, Web Audio chime & Haptics

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
      return false;
    }
    const already = await navigator.storage.persisted?.();
    if (already) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function getPersistentStorageStatus(): Promise<'persisted' | 'standard' | 'unsupported'> {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage?.persisted) {
      return 'unsupported';
    }
    const persisted = await navigator.storage.persisted();
    return persisted ? 'persisted' : 'standard';
  } catch {
    return 'unsupported';
  }
}

// Screen Wake Lock manager
interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
}

let activeSentinel: WakeLockSentinelLike | null = null;

export function isWakeLockSupported(): boolean {
  return typeof navigator !== 'undefined' && 'wakeLock' in navigator;
}

export async function acquireWakeLock(): Promise<boolean> {
  try {
    if (!isWakeLockSupported()) return false;
    if (document.visibilityState !== 'visible') return false;
    if (activeSentinel && !activeSentinel.released) return true;
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
    };
    const sentinel = await nav.wakeLock?.request('screen');
    if (sentinel) {
      activeSentinel = sentinel;
      sentinel.addEventListener?.('release', () => {
        if (activeSentinel === sentinel) {
          activeSentinel = null;
        }
      });
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function releaseWakeLock(): Promise<void> {
  try {
    if (activeSentinel && !activeSentinel.released) {
      await activeSentinel.release();
    }
  } catch {
    // Graceful fallback if browser rejects release
  } finally {
    activeSentinel = null;
  }
}

// Web Audio API double-chime & haptic vibration
let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  try {
    if (typeof window === 'undefined') return null;
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new Ctor();
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function unlockAudio(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
  } catch {
    // Ignore audio context failures
  }
}

export function playRestCompleteChime(): void {
  try {
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
      return;
    }
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const now = ctx.currentTime;
    const playTone = (startAt: number, freq: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startAt);
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.exponentialRampToValueAtTime(0.18, startAt + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startAt);
      osc.stop(startAt + duration + 0.02);
    };

    // Pleasant clean two-note chime (C6 -> E6)
    playTone(now, 1046.5, 0.14);
    playTone(now + 0.16, 1318.51, 0.22);
  } catch {
    // Graceful fallback
  }
}

export function triggerRestCompleteVibration(): void {
  try {
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
      return;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([120, 70, 120]);
    }
  } catch {
    // Ignore on unsupported devices (e.g. iOS Safari)
  }
}
