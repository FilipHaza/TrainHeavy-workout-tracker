import { Check, Pause, Play, RotateCcw, Timer } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { formatMinutesSeconds } from '../../domain/numbers';
import { getSetDisplayLabel } from '../../domain/previousPairing';
import type { WorkoutSet } from '../../domain/types';
import { acquireWakeLock, releaseWakeLock } from '../../lib/pwa';
import { useRestTimerStore } from '../../stores/useRestTimerStore';

interface HoldStopwatchBarProps {
  sets: WorkoutSet[];
  keepAwake?: boolean;
  onFillDuration: (setIndex: number, durationSec: number) => void;
  onLogDuration: (setIndex: number, durationSec: number) => void;
}

export function HoldStopwatchBar({
  sets,
  keepAwake = true,
  onFillDuration,
  onLogDuration,
}: HoldStopwatchBarProps) {
  const [running, setRunning] = useState(false);
  const [accumulatedMs, setAccumulatedMs] = useState(0);
  const [startedAtMs, setStartedAtMs] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [manualTargetIndex, setManualTargetIndex] = useState<number | null>(null);
  const acquiredLockRef = useRef(false);

  const firstIncompleteIdx = sets.findIndex((s) => !s.completed);
  const defaultTargetIdx = firstIncompleteIdx >= 0 ? firstIncompleteIdx : Math.max(0, sets.length - 1);
  const targetIdx =
    manualTargetIndex !== null && manualTargetIndex < sets.length
      ? manualTargetIndex
      : defaultTargetIdx;
  const targetLabel = getSetDisplayLabel(sets, targetIdx);

  useEffect(() => {
    if (!running) return;
    // Only commit a new `nowMs` when the displayed whole second changes (<= 1 render/sec).
    const tick = () =>
      setNowMs((prev) => {
        const now = Date.now();
        const base = startedAtMs ?? now;
        const nextSec = Math.floor((accumulatedMs + Math.max(0, now - base)) / 1000);
        const prevSec = Math.floor((accumulatedMs + Math.max(0, prev - base)) / 1000);
        return nextSec === prevSec ? prev : now;
      });
    tick();
    const id = window.setInterval(tick, 250);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        tick();
        if (keepAwake) {
          void acquireWakeLock().then((ok) => {
            if (ok) acquiredLockRef.current = true;
          });
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [running, keepAwake, startedAtMs, accumulatedMs]);

  useEffect(() => {
    return () => {
      if (acquiredLockRef.current && !useRestTimerStore.getState().isRunning) {
        void releaseWakeLock();
      }
    };
  }, []);

  const totalMs = accumulatedMs + (running && startedAtMs !== null ? Math.max(0, nowMs - startedAtMs) : 0);
  const elapsedSec = Math.floor(totalMs / 1000);
  const hasElapsed = elapsedSec > 0 || accumulatedMs > 0;

  const maybeAcquireWakeLock = () => {
    if (!keepAwake) return;
    void acquireWakeLock().then((ok) => {
      if (ok) acquiredLockRef.current = true;
    });
  };

  const maybeReleaseWakeLock = () => {
    if (acquiredLockRef.current && !useRestTimerStore.getState().isRunning) {
      void releaseWakeLock();
    }
    acquiredLockRef.current = false;
  };

  const handleStart = () => {
    const ts = Date.now();
    setStartedAtMs(ts);
    setNowMs(ts);
    setRunning(true);
    maybeAcquireWakeLock();
  };

  const handlePause = () => {
    if (!running || startedAtMs === null) return;
    const total = accumulatedMs + Math.max(0, Date.now() - startedAtMs);
    setAccumulatedMs(total);
    setStartedAtMs(null);
    setRunning(false);
    maybeReleaseWakeLock();
  };

  const resetStopwatch = () => {
    setRunning(false);
    setAccumulatedMs(0);
    setStartedAtMs(null);
    maybeReleaseWakeLock();
  };

  const computeFinalSeconds = () => {
    const finalMs =
      accumulatedMs + (running && startedAtMs !== null ? Math.max(0, Date.now() - startedAtMs) : 0);
    return Math.max(1, Math.round(finalMs / 1000));
  };

  const handleFill = () => {
    const sec = computeFinalSeconds();
    onFillDuration(targetIdx, sec);
    resetStopwatch();
    setManualTargetIndex(null);
  };

  const handleLog = () => {
    const sec = computeFinalSeconds();
    onLogDuration(targetIdx, sec);
    resetStopwatch();
    setManualTargetIndex(null);
  };

  const cycleTargetSet = () => {
    if (sets.length <= 1) return;
    setManualTargetIndex((targetIdx + 1) % sets.length);
  };

  return (
    <div
      className={`mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-2.5 py-2 transition-colors ${
        running
          ? 'border-[#38BDF8]/40 bg-[#38BDF8]/10'
          : hasElapsed
            ? 'border-[#F59E0B]/35 bg-[#F59E0B]/10'
            : 'border-white/[0.08] bg-[#1B1B24]/70'
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <Timer
          aria-hidden="true"
          className={`h-4 w-4 shrink-0 ${
            running ? 'text-[#38BDF8]' : hasElapsed ? 'text-[#FBBF24]' : 'text-[#8E8EA0]'
          }`}
        />
        <span
          className={`font-mono text-base font-extrabold tabular-nums ${
            running ? 'text-[#F4F4F7]' : hasElapsed ? 'text-[#FBBF24]' : 'text-[#C4C4D0]'
          }`}
        >
          {formatMinutesSeconds(elapsedSec)}
        </span>
        <button
          type="button"
          onClick={cycleTargetSet}
          disabled={sets.length <= 1}
          aria-label={`Target set ${targetLabel}${sets.length > 1 ? ', tap to switch' : ''}`}
          title={sets.length > 1 ? 'Tap to select target set' : undefined}
          className="rounded-md border border-white/[0.08] bg-[#121217] px-1.5 py-0.5 text-[11px] font-bold text-[#60A5FA] hover:border-[#3B82F6]/50 disabled:cursor-default disabled:hover:border-white/[0.08] cursor-pointer"
        >
          Set {targetLabel}
        </button>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {!running && !hasElapsed && (
          <button
            type="button"
            onClick={handleStart}
            aria-label="Start hold stopwatch"
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#3B82F6] px-2.5 text-xs font-bold text-white hover:bg-[#2563EB] cursor-pointer"
          >
            <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            Start Hold
          </button>
        )}

        {running && (
          <>
            <button
              type="button"
              onClick={handlePause}
              aria-label="Pause hold stopwatch"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/[0.1] bg-[#121217] px-2.5 text-xs font-semibold text-[#F4F4F7] hover:bg-white/[0.06] cursor-pointer"
            >
              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
              Pause
            </button>
            <button
              type="button"
              onClick={handleLog}
              aria-label={`Log hold to Set ${targetLabel}`}
              className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#10B981] px-2.5 text-xs font-bold text-[#052E1C] hover:bg-[#059669] cursor-pointer"
            >
              <Check className="h-3.5 w-3.5 stroke-[2.75]" aria-hidden="true" />
              Log {targetLabel}
            </button>
          </>
        )}

        {!running && hasElapsed && (
          <>
            <button
              type="button"
              onClick={resetStopwatch}
              aria-label="Reset hold stopwatch"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.1] bg-[#121217] text-[#8E8EA0] hover:text-[#F4F4F7] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handleStart}
              aria-label="Resume hold stopwatch"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/[0.1] bg-[#121217] px-2 text-xs font-semibold text-[#F4F4F7] hover:bg-white/[0.06] cursor-pointer"
            >
              <Play className="h-3 w-3 fill-current" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handleFill}
              className="inline-flex h-8 items-center rounded-lg border border-[#3B82F6]/40 bg-[#3B82F6]/15 px-2 text-xs font-semibold text-[#60A5FA] hover:bg-[#3B82F6]/25 cursor-pointer"
            >
              Fill
            </button>
            <button
              type="button"
              onClick={handleLog}
              aria-label={`Log hold to Set ${targetLabel}`}
              className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#10B981] px-2.5 text-xs font-bold text-[#052E1C] hover:bg-[#059669] cursor-pointer"
            >
              <Check className="h-3.5 w-3.5 stroke-[2.75]" aria-hidden="true" />
              Log
            </button>
          </>
        )}
      </div>
    </div>
  );
}
