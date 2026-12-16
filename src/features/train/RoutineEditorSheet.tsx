import { Minus, Plus } from 'lucide-react';
import { useState } from 'react';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { Button } from '../../components/ui/Button';
import { settingsRepo } from '../../data/repositories/settingsRepo';
import {
  createDefaultWeeklyRoutine,
  WEEKDAY_NAMES,
} from '../../domain/routine';
import type { RoutineDaySlot, Settings, Template, WeeklyRoutine } from '../../domain/types';
import { useAppUiStore } from '../../stores/useAppUiStore';

interface RoutineEditorSheetProps {
  open: boolean;
  onClose: () => void;
  settings: Settings;
  templates: Template[];
  completedDateKeys: Set<string>;
}

export function RoutineEditorSheet({
  open,
  onClose,
  settings,
  templates,
  completedDateKeys,
}: RoutineEditorSheetProps) {
  const pushToast = useAppUiStore((s) => s.pushToast);

  const [routine, setRoutine] = useState<WeeklyRoutine>(() => {
    const base = settings.weeklyRoutine ?? createDefaultWeeklyRoutine();
    return {
      ...base,
      days: [...base.days] as WeeklyRoutine['days'],
    };
  });
  const [weeklyGoal, setWeeklyGoal] = useState<number>(
    () => settings.weeklyGoalWorkouts ?? 3,
  );
  const [saving, setSaving] = useState(false);

  const updateDaySlot = (index: number, nextSlot: RoutineDaySlot) => {
    setRoutine((prev) => {
      const nextDays = [...prev.days] as WeeklyRoutine['days'];
      nextDays[index] = nextSlot;
      return { ...prev, days: nextDays };
    });
  };

  const workoutDaysCount = routine.days.filter((d) => d.kind === 'workout').length;
  const restDaysCount = 7 - workoutDaysCount;

  const handleSave = async () => {
    setSaving(true);
    try {
      await settingsRepo.saveWeeklyRoutine(routine, completedDateKeys, weeklyGoal);
      pushToast('Weekly routine saved!', 'success');
      onClose();
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Failed to save routine.',
        'danger',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Weekly Routine"
      subtitle="Schedule workouts and rest days"
      maxHeightClass="max-h-[90dvh]"
    >
      <div className="space-y-4">
        {/* Master ON/OFF switch */}
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#1B1B24]/70 p-3.5">
          <div className="min-w-0">
            <div className="text-sm font-bold text-[#F4F4F7]">Enable Weekly Routine</div>
            <p className="mt-0.5 text-xs text-[#8E8EA0]">
              {routine.enabled
                ? 'Repeating Mon–Sun plan with automatic rest-day tracking'
                : 'Off — track consistency with a flexible weekly workout goal'}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={routine.enabled}
            aria-label="Enable weekly routine"
            onClick={() => setRoutine((prev) => ({ ...prev, enabled: !prev.enabled }))}
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
              routine.enabled ? 'bg-[#3B82F6]' : 'bg-white/[0.15]'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 rounded-full bg-white transition-transform ${
                routine.enabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {routine.enabled ? (
          <div className="space-y-2.5">
            {WEEKDAY_NAMES.map((dayName, idx) => {
              const slot = routine.days[idx];
              const isRest = slot.kind === 'rest';

              return (
                <div
                  key={dayName}
                  className="rounded-xl border border-white/[0.08] bg-[#1B1B24]/50 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#F4F4F7]">{dayName}</span>
                    <div className="grid grid-cols-2 gap-1 rounded-lg border border-white/[0.08] bg-[#121217] p-0.5">
                      <button
                        type="button"
                        aria-pressed={!isRest}
                        onClick={() =>
                          updateDaySlot(idx, {
                            kind: 'workout',
                            templateId: slot.kind === 'workout' ? slot.templateId : null,
                          })
                        }
                        className={`rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                          !isRest
                            ? 'bg-[#3B82F6] text-white'
                            : 'text-[#8E8EA0] hover:text-[#F4F4F7]'
                        }`}
                      >
                        Workout
                      </button>
                      <button
                        type="button"
                        aria-pressed={isRest}
                        onClick={() => updateDaySlot(idx, { kind: 'rest' })}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                          isRest
                            ? 'bg-[#F59E0B]/20 text-[#FBBF24]'
                            : 'text-[#8E8EA0] hover:text-[#F4F4F7]'
                        }`}
                      >
                        Rest
                      </button>
                    </div>
                  </div>

                  {!isRest && (
                    <select
                      aria-label={`Workout template for ${dayName}`}
                      value={slot.templateId ?? ''}
                      onChange={(e) =>
                        updateDaySlot(idx, {
                          kind: 'workout',
                          templateId: e.target.value || null,
                        })
                      }
                      className="h-9 w-full rounded-lg border border-white/[0.08] bg-[#121217] px-2.5 text-xs font-medium text-[#F4F4F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
                    >
                      <option value="" className="bg-[#121217]">
                        Any Workout
                      </option>
                      {templates.map((tpl) => (
                        <option key={tpl.id} value={tpl.id} className="bg-[#121217]">
                          {tpl.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-white/[0.08] bg-[#1B1B24]/50 p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-[#F4F4F7]">Weekly Workout Goal</div>
                <p className="mt-0.5 text-xs text-[#8E8EA0]">
                  Used for Home progress &amp; History weekly streak
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  aria-label="Decrease weekly goal"
                  disabled={weeklyGoal <= 1}
                  onClick={() => setWeeklyGoal((g) => Math.max(1, g - 1))}
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.08] bg-[#121217] text-[#F4F4F7] hover:bg-[#1B1B24] disabled:opacity-40 cursor-pointer"
                >
                  <Minus className="h-4 w-4" aria-hidden="true" />
                </button>
                <span className="w-8 text-center text-base font-extrabold tabular-nums text-[#F4F4F7]">
                  {weeklyGoal}
                </span>
                <button
                  type="button"
                  aria-label="Increase weekly goal"
                  disabled={weeklyGoal >= 7}
                  onClick={() => setWeeklyGoal((g) => Math.min(7, g + 1))}
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.08] bg-[#121217] text-[#F4F4F7] hover:bg-[#1B1B24] disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="border-t border-white/[0.08] pt-3 space-y-3">
          <div className="text-center text-xs font-medium text-[#8E8EA0]">
            {routine.enabled
              ? `${workoutDaysCount} workout ${workoutDaysCount === 1 ? 'day' : 'days'} · ${restDaysCount} rest ${restDaysCount === 1 ? 'day' : 'days'}`
              : `Goal: ${weeklyGoal} ${weeklyGoal === 1 ? 'workout' : 'workouts'}/week`}
          </div>
          <Button className="w-full" disabled={saving} onClick={() => void handleSave()}>
            {saving ? 'Saving…' : 'Save Routine'}
          </Button>
        </div>
      </div>
    </BottomSheet>
  );
}
