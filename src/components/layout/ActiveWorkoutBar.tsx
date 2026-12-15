import { ChevronUp, Timer } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Workout } from '../../domain/types';
import { formatClockTimer } from '../../domain/numbers';
import { useAppUiStore } from '../../stores/useAppUiStore';
import { useRestTimerStore } from '../../stores/useRestTimerStore';

interface ActiveWorkoutBarProps {
  workout: Workout;
}

export function ActiveWorkoutBar({ workout }: ActiveWorkoutBarProps) {
  const setWorkoutMinimized = useAppUiStore((s) => s.setWorkoutMinimized);
  const restRunning = useRestTimerStore((s) => s.isRunning);
  const restRemaining = useRestTimerStore((s) => s.remainingSec);

  const [elapsedSec, setElapsedSec] = useState(() =>
    Math.max(0, Math.floor((Date.now() - new Date(workout.startedAt).getTime()) / 1000)),
  );

  useEffect(() => {
    const update = () => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - new Date(workout.startedAt).getTime()) / 1000)));
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [workout.startedAt]);

  return (
    <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom,0px))] z-30 mx-auto max-w-lg px-3 pb-2">
      <button
        type="button"
        onClick={() => setWorkoutMinimized(false)}
        className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#3B82F6]/35 bg-[#121217]/95 px-4 py-2.5 shadow-xl backdrop-blur-md cursor-pointer hover:bg-[#1B1B24] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#10B981]" />
          <div className="min-w-0 text-left">
            <div className="truncate text-sm font-bold text-[#F4F4F7]">{workout.name}</div>
            <div className="text-[11px] font-medium tabular-nums text-[#8E8EA0]">
              Active · {formatClockTimer(elapsedSec)}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {restRunning && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-[#3B82F6]/15 px-2 py-1 text-xs font-bold tabular-nums text-[#60A5FA]">
              <Timer className="h-3.5 w-3.5" aria-hidden="true" />
              {formatClockTimer(restRemaining)}
            </span>
          )}
          <ChevronUp className="h-4 w-4 text-[#8E8EA0]" aria-hidden="true" />
        </div>
      </button>
    </div>
  );
}
