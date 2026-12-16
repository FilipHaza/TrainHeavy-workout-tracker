import { CalendarRange, Pencil } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { toLocalDateKey } from '../../domain/calendar';
import {
  createDefaultWeeklyRoutine,
  getEffectiveWeeklyGoal,
  getWeekdayIndex,
  WEEKDAY_SHORT,
} from '../../domain/routine';
import type { Settings, Template } from '../../domain/types';

interface WeeklyRoutineCardProps {
  settings: Settings;
  templates: Template[];
  onOpenEditor: () => void;
  onQuickToggle: (nextEnabled: boolean) => void;
}

export function WeeklyRoutineCard({
  settings,
  templates,
  onOpenEditor,
  onQuickToggle,
}: WeeklyRoutineCardProps) {
  const routine = settings.weeklyRoutine ?? createDefaultWeeklyRoutine();
  const templatesById = new Map(templates.map((t) => [t.id, t]));
  const todayIdx = getWeekdayIndex(toLocalDateKey(new Date()));
  const weeklyGoal = getEffectiveWeeklyGoal(settings);

  const workoutDaysCount = routine.days.filter((d) => d.kind === 'workout').length;
  const restDaysCount = 7 - workoutDaysCount;

  const todaySlot = routine.days[todayIdx];
  const todayLabel =
    todaySlot.kind === 'rest'
      ? 'Rest Day'
      : todaySlot.templateId
        ? (templatesById.get(todaySlot.templateId)?.name ?? 'Any Workout')
        : 'Any Workout';

  return (
    <section className="rounded-2xl border border-white/[0.08] bg-[#121217] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <CalendarRange className="h-4 w-4 shrink-0 text-[#3B82F6]" aria-hidden="true" />
          <h2 className="truncate text-sm font-bold uppercase tracking-wider text-[#8E8EA0]">
            Weekly Routine
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            role="switch"
            aria-checked={routine.enabled}
            aria-label="Toggle weekly routine"
            onClick={() => onQuickToggle(!routine.enabled)}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
              routine.enabled ? 'bg-[#3B82F6]' : 'bg-white/[0.15]'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${
                routine.enabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
          <Button size="sm" variant="secondary" onClick={onOpenEditor}>
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            Edit
          </Button>
        </div>
      </div>

      {routine.enabled ? (
        <>
          <div className="grid grid-cols-7 gap-1">
            {WEEKDAY_SHORT.map((shortLabel, idx) => {
              const slot = routine.days[idx];
              const isToday = idx === todayIdx;
              const isRest = slot.kind === 'rest';
              const tplName =
                slot.kind === 'workout' && slot.templateId
                  ? templatesById.get(slot.templateId)?.name
                  : null;
              const cellLabel = isRest
                ? 'Rest'
                : tplName
                  ? tplName.slice(0, 5)
                  : 'Any';

              return (
                <button
                  key={shortLabel}
                  type="button"
                  onClick={onOpenEditor}
                  className={`flex flex-col items-center justify-center rounded-xl py-2 px-1 text-center transition-colors cursor-pointer ${
                    isToday
                      ? 'border border-[#3B82F6] bg-[#3B82F6]/15 text-[#F4F4F7]'
                      : isRest
                        ? 'bg-[#1B1B24]/40 text-[#8E8EA0] hover:bg-[#1B1B24]'
                        : 'bg-[#1B1B24]/80 text-[#C4C4D0] hover:bg-[#1B1B24]'
                  }`}
                >
                  <span className="text-[10px] font-bold uppercase text-[#8E8EA0]">
                    {shortLabel}
                  </span>
                  <span
                    className={`mt-1 w-full truncate text-[10px] font-semibold ${
                      isRest ? 'text-[#FBBF24]/90' : 'text-[#60A5FA]'
                    }`}
                  >
                    {cellLabel}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between text-xs text-[#8E8EA0]">
            <span className="truncate">
              Today: <span className="font-semibold text-[#F4F4F7]">{todayLabel}</span>
            </span>
            <span className="shrink-0 tabular-nums">
              {workoutDaysCount}W · {restDaysCount}R
            </span>
          </div>
        </>
      ) : (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-[#1B1B24]/60 px-3 py-2.5 text-xs text-[#8E8EA0]">
          <span>
            Routine off · Goal:{' '}
            <span className="font-semibold text-[#F4F4F7]">
              {weeklyGoal} {weeklyGoal === 1 ? 'workout' : 'workouts'}/week
            </span>
          </span>
          <button
            type="button"
            onClick={onOpenEditor}
            className="font-semibold text-[#60A5FA] hover:underline cursor-pointer shrink-0"
          >
            Configure
          </button>
        </div>
      )}
    </section>
  );
}
