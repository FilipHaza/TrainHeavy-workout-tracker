import { useId, useState } from 'react';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { Button } from '../../components/ui/Button';
import { settingsRepo } from '../../data/repositories/settingsRepo';
import {
  createEmptyRoutineDays,
  WEEKDAY_NAMES,
} from '../../domain/routine';
import type { RoutineDaySlot, Template, WeeklyRoutine } from '../../domain/types';
import { useAppUiStore } from '../../stores/useAppUiStore';

interface RoutineEditorSheetProps {
  open: boolean;
  onClose: () => void;
  editingRoutine: WeeklyRoutine | null;
  isCurrentlyActive: boolean;
  templates: Template[];
  completedDateKeys: Set<string>;
}

export function RoutineEditorSheet({
  open,
  onClose,
  editingRoutine,
  isCurrentlyActive,
  templates,
  completedDateKeys,
}: RoutineEditorSheetProps) {
  const pushToast = useAppUiStore((s) => s.pushToast);
  const nameInputId = useId();

  const [name, setName] = useState<string>(() => editingRoutine?.name ?? '');
  const [days, setDays] = useState<WeeklyRoutine['days']>(() =>
    editingRoutine
      ? ([...editingRoutine.days] as WeeklyRoutine['days'])
      : createEmptyRoutineDays(),
  );
  const [setActive, setSetActive] = useState<boolean>(() =>
    editingRoutine ? isCurrentlyActive : true,
  );
  const [saving, setSaving] = useState(false);

  const updateDaySlot = (index: number, nextSlot: RoutineDaySlot) => {
    setDays((prev) => {
      const next = [...prev] as WeeklyRoutine['days'];
      next[index] = nextSlot;
      return next;
    });
  };

  const workoutDaysCount = days.filter((d) => d.kind === 'workout').length;
  const restDaysCount = 7 - workoutDaysCount;

  const handleSave = async () => {
    if (!name.trim()) return;
    setSaving(true);
    try {
      await settingsRepo.upsertRoutine(
        {
          id: editingRoutine?.id,
          name: name.trim(),
          days,
          setActive,
        },
        completedDateKeys,
      );
      pushToast(editingRoutine ? 'Routine updated!' : 'Routine created!', 'success');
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
      title={editingRoutine ? 'Edit Routine' : 'Create Routine'}
      subtitle="Schedule workouts and rest days (Mon–Sun)"
      maxHeightClass="max-h-[90dvh]"
    >
      <div className="space-y-4">
        <div>
          <label
            htmlFor={nameInputId}
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#8E8EA0]"
          >
            Routine Name
          </label>
          <input
            id={nameInputId}
            type="text"
            value={name}
            maxLength={80}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Upper / Lower, Push Pull Legs"
            className="h-10 w-full rounded-xl border border-white/[0.08] bg-[#1B1B24] px-3 text-sm font-semibold text-[#F4F4F7] placeholder:text-[#555568] focus:border-[#3B82F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
          />
        </div>

        <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/[0.08] bg-[#1B1B24]/70 p-3.5">
          <div className="min-w-0">
            <div className="text-sm font-bold text-[#F4F4F7]">Set as Active Routine</div>
            <p className="mt-0.5 text-xs text-[#8E8EA0]">
              Only one routine can be active at a time
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={setActive}
            aria-label="Set as active routine"
            onClick={() => setSetActive((prev) => !prev)}
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
              setActive ? 'bg-[#3B82F6]' : 'bg-white/[0.15]'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 rounded-full bg-white transition-transform ${
                setActive ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <div className="space-y-2.5">
          {WEEKDAY_NAMES.map((dayName, idx) => {
            const slot = days[idx];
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

        <div className="border-t border-white/[0.08] pt-3 space-y-3">
          <div className="text-center text-xs font-medium text-[#8E8EA0]">
            {workoutDaysCount} workout {workoutDaysCount === 1 ? 'day' : 'days'} · {restDaysCount}{' '}
            rest {restDaysCount === 1 ? 'day' : 'days'}
          </div>
          <Button
            className="w-full"
            disabled={saving || !name.trim()}
            onClick={() => void handleSave()}
          >
            {saving ? 'Saving…' : editingRoutine ? 'Save Routine' : 'Create Routine'}
          </Button>
        </div>
      </div>
    </BottomSheet>
  );
}
