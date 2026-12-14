import { Pause, Play, RotateCcw, Sun, Volume2, VolumeX } from 'lucide-react';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { Button } from '../../components/ui/Button';
import { settingsRepo } from '../../data/repositories/settingsRepo';
import { formatClockTimer } from '../../domain/numbers';
import { isWakeLockSupported } from '../../lib/pwa';
import { useRestTimerStore } from '../../stores/useRestTimerStore';

interface RestTimerSheetProps {
  open: boolean;
  onClose: () => void;
  defaultRestSec: number;
}

const PRESETS = [
  { label: '60s', sec: 60 },
  { label: '90s', sec: 90 },
  { label: '2:00', sec: 120 },
  { label: '3:00', sec: 180 },
];

export function RestTimerSheet({ open, onClose, defaultRestSec }: RestTimerSheetProps) {
  const {
    remainingSec,
    totalSec,
    isRunning,
    isPaused,
    keepAwake,
    soundEnabled,
    start,
    pause,
    resume,
    adjust,
    stop,
    syncPrefs,
  } = useRestTimerStore();

  const activeTotal = totalSec > 0 ? totalSec : defaultRestSec;
  const displaySec = isRunning || isPaused ? remainingSec : defaultRestSec;
  const pct = isRunning || isPaused ? Math.min(100, Math.max(0, (displaySec / activeTotal) * 100)) : 100;

  const wakeSupported = isWakeLockSupported();

  const toggleWakeLock = async () => {
    const next = !keepAwake;
    syncPrefs({ keepAwake: next });
    await settingsRepo.update({ wakeLockDuringRest: next });
  };

  const toggleSound = async () => {
    const next = !soundEnabled;
    syncPrefs({ soundEnabled: next });
    await settingsRepo.update({ timerSoundEnabled: next });
  };

  return (
    <BottomSheet open={open} onClose={onClose} title="Rest Timer" subtitle="Runs accurately across screen lock">
      <div className="space-y-5">
        <div className="flex flex-col items-center py-2">
          <div className="text-5xl font-extrabold tracking-tight tabular-nums text-[#F4F4F7]">
            {formatClockTimer(displaySec)}
          </div>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#1B1B24]">
            <div
              className="h-full rounded-full bg-[#3B82F6] transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        {/* Quick -15 / +15 and Main Controls */}
        <div className="flex items-center justify-center gap-2.5">
          <Button
            variant="secondary"
            size="md"
            disabled={!isRunning && !isPaused}
            onClick={() => adjust(-15)}
          >
            -15s
          </Button>

          {isRunning ? (
            <Button variant="secondary" size="lg" className="min-w-[120px]" onClick={pause}>
              <Pause className="h-4 w-4" />
              Pause
            </Button>
          ) : isPaused ? (
            <Button size="lg" className="min-w-[120px]" onClick={resume}>
              <Play className="h-4 w-4 fill-current" />
              Resume
            </Button>
          ) : (
            <Button
              size="lg"
              className="min-w-[120px]"
              onClick={() => start(defaultRestSec, { keepAwake, soundEnabled })}
            >
              <Play className="h-4 w-4 fill-current" />
              Start {formatClockTimer(defaultRestSec)}
            </Button>
          )}

          <Button
            variant="secondary"
            size="md"
            disabled={!isRunning && !isPaused}
            onClick={() => adjust(15)}
          >
            +15s
          </Button>
        </div>

        {(isRunning || isPaused) && (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={stop}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8E8EA0] hover:text-[#F87171] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset / Stop Timer
            </button>
          </div>
        )}

        {/* Presets */}
        <div>
          <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#8E8EA0]">
            Quick Start Preset
          </div>
          <div className="grid grid-cols-4 gap-2">
            {PRESETS.map((p) => (
              <button
                key={p.sec}
                type="button"
                onClick={() => start(p.sec, { keepAwake, soundEnabled })}
                className="h-10 rounded-xl border border-white/[0.08] bg-[#1B1B24] text-sm font-bold tabular-nums text-[#F4F4F7] hover:border-[#3B82F6] cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Wake Lock & Chime Preferences */}
        <div className="space-y-2 border-t border-white/[0.08] pt-3">
          <button
            type="button"
            onClick={toggleSound}
            className="flex w-full items-center justify-between rounded-xl bg-[#1B1B24]/60 px-3.5 py-2.5 text-left cursor-pointer"
          >
            <div className="flex items-center gap-2.5">
              {soundEnabled ? (
                <Volume2 className="h-4 w-4 text-[#3B82F6]" />
              ) : (
                <VolumeX className="h-4 w-4 text-[#8E8EA0]" />
              )}
              <div>
                <div className="text-xs font-semibold text-[#F4F4F7]">Completion Chime & Vibrate</div>
                <div className="text-[11px] text-[#8E8EA0]">Plays when timer finishes in foreground</div>
              </div>
            </div>
            <span className={`text-xs font-bold ${soundEnabled ? 'text-[#10B981]' : 'text-[#8E8EA0]'}`}>
              {soundEnabled ? 'ON' : 'OFF'}
            </span>
          </button>

          <button
            type="button"
            onClick={toggleWakeLock}
            disabled={!wakeSupported}
            className="flex w-full items-center justify-between rounded-xl bg-[#1B1B24]/60 px-3.5 py-2.5 text-left disabled:opacity-50 cursor-pointer"
          >
            <div className="flex items-center gap-2.5">
              <Sun className={`h-4 w-4 ${keepAwake && wakeSupported ? 'text-[#F59E0B]' : 'text-[#8E8EA0]'}`} />
              <div>
                <div className="text-xs font-semibold text-[#F4F4F7]">Keep Screen Awake</div>
                <div className="text-[11px] text-[#8E8EA0]">
                  {wakeSupported ? 'Prevents screen sleep while timer runs' : 'Not supported in this browser'}
                </div>
              </div>
            </div>
            <span
              className={`text-xs font-bold ${
                keepAwake && wakeSupported ? 'text-[#10B981]' : 'text-[#8E8EA0]'
              }`}
            >
              {wakeSupported ? (keepAwake ? 'ON' : 'OFF') : 'N/A'}
            </span>
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}
