import { useLiveQuery } from 'dexie-react-hooks';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { db } from '../../data/db';
import { settingsRepo } from '../../data/repositories/settingsRepo';
import { workoutRepo } from '../../data/repositories/workoutRepo';
import { ensureDatabaseSeeded } from '../../data/seed';
import { countWorkoutsSinceBackup } from '../../domain/backup';
const ActiveWorkoutView = lazy(() =>
  import('../../features/train/ActiveWorkoutView').then((m) => ({ default: m.ActiveWorkoutView })),
);
import { acquireWakeLock, requestPersistentStorage } from '../../lib/pwa';
import { useAppUiStore } from '../../stores/useAppUiStore';
import { useRestTimerStore } from '../../stores/useRestTimerStore';
import { useSyncStore } from '../../stores/useSyncStore';
import { ErrorBoundary } from '../ui/ErrorBoundary';
import { ToastContainer } from '../ui/ToastContainer';
import { ActiveWorkoutBar } from './ActiveWorkoutBar';
import { BottomNav } from './BottomNav';

export function AppShell() {
  const { pathname } = useLocation();
  const [seeded, setSeeded] = useState(false);
  const isWorkoutMinimized = useAppUiStore((s) => s.isWorkoutMinimized);
  const pushToast = useAppUiStore((s) => s.pushToast);

  const timerRunning = useRestTimerStore((s) => s.isRunning);
  const timerKeepAwake = useRestTimerStore((s) => s.keepAwake);
  const tickTimer = useRestTimerStore((s) => s.tick);
  const justCompletedAt = useRestTimerStore((s) => s.justCompletedAt);
  const syncTimerPrefs = useRestTimerStore((s) => s.syncPrefs);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  useEffect(() => {
    let mounted = true;
    void (async () => {
      await ensureDatabaseSeeded();
      await settingsRepo.materializeRestDays();
      void requestPersistentStorage();
      const s = await settingsRepo.get();
      syncTimerPrefs({
        keepAwake: s.wakeLockDuringRest,
        soundEnabled: s.timerSoundEnabled,
      });
      if (mounted) {
        setSeeded(true);
        void useSyncStore.getState().init();
      }
    })();
    return () => {
      mounted = false;
    };
  }, [syncTimerPrefs]);

  // Automatically trigger cloud sync when coming online or returning to foreground
  useEffect(() => {
    if (!seeded) return;

    const handleSyncWake = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        void useSyncStore.getState().triggerSync({ silent: true });
      }
    };

    const handleOffline = () => {
      const store = useSyncStore.getState();
      if (store.user) {
        useSyncStore.setState({ status: 'offline' });
      }
    };

    window.addEventListener('online', handleSyncWake);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleSyncWake);
    return () => {
      window.removeEventListener('online', handleSyncWake);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleSyncWake);
    };
  }, [seeded]);

  // Global rest timer ticker + visibilitychange wake-lock re-acquisition
  useEffect(() => {
    if (!timerRunning) return;

    tickTimer();
    const intervalId = window.setInterval(tickTimer, 250);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        tickTimer();
        if (timerKeepAwake) {
          void acquireWakeLock();
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [timerRunning, timerKeepAwake, tickTimer]);

  useEffect(() => {
    if (justCompletedAt) {
      pushToast('Rest complete — next set!', 'success');
    }
  }, [justCompletedAt, pushToast]);

  const activeWorkout = useLiveQuery(
    async () => (seeded ? workoutRepo.getActiveWorkout() : undefined),
    [seeded],
  );
  const settings = useLiveQuery(
    async () => (seeded ? settingsRepo.get() : undefined),
    [seeded],
  );
  const liveWorkoutsSinceBackup = useLiveQuery(async () => {
    if (!seeded || !settings) return 0;
    const all = await db.workouts.toArray();
    return countWorkoutsSinceBackup(all, settings.lastBackupAt);
  }, [seeded, settings?.lastBackupAt]);

  if (!seeded || !settings) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#09090B] text-xs font-semibold text-[#8E8EA0]">
        Loading TrainHeavy…
      </div>
    );
  }

  const daysSinceBackup = settings.lastBackupAt
    ? Math.floor((Date.now() - new Date(settings.lastBackupAt).getTime()) / (1000 * 60 * 60 * 24))
    : null;
  const backupDue =
    (liveWorkoutsSinceBackup ?? 0) >= 10 || (daysSinceBackup !== null && daysSinceBackup >= 14);

  const showFullActiveOverlay = Boolean(activeWorkout && !isWorkoutMinimized);

  return (
    <div className="min-h-[100dvh] bg-[#09090B] text-[#F4F4F7]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[80] focus:rounded-xl focus:bg-[#3B82F6] focus:px-4 focus:py-2 focus:text-xs focus:font-bold focus:text-white"
      >
        Skip to main content
      </a>
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 z-30 h-[env(safe-area-inset-top,0px)] bg-[#09090B]/95 backdrop-blur-md"
      />
      <ToastContainer />

      <main
        id="main-content"
        className={`mx-auto max-w-lg px-4 pt-[calc(1rem+env(safe-area-inset-top,0px))] ${
          activeWorkout && isWorkoutMinimized
            ? 'pb-[calc(9.5rem+env(safe-area-inset-bottom,0px))]'
            : 'pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))]'
        }`}
      >
        <ErrorBoundary resetKey={pathname}>
          <Suspense
            fallback={
              <div className="flex min-h-[40dvh] items-center justify-center text-xs font-semibold text-[#8E8EA0]">
                Loading…
              </div>
            }
          >
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>

      {activeWorkout && isWorkoutMinimized && <ActiveWorkoutBar workout={activeWorkout} />}
      <BottomNav backupDue={backupDue} />

      {showFullActiveOverlay && activeWorkout && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#09090B] text-xs font-semibold text-[#8E8EA0]">
              Loading workout…
            </div>
          }
        >
          <ActiveWorkoutView workout={activeWorkout} settings={settings} />
        </Suspense>
      )}
    </div>
  );
}
