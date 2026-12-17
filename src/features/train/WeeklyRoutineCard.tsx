import { CalendarRange, Layers, Pencil, Plus } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { toLocalDateKey } from '../../domain/calendar';
import {
  getActiveRoutine,
  getWeekdayIndex,
  WEEKDAY_SHORT,
} from '../../domain/routine';
import type { Settings, Template, WeeklyRoutine } from '../../domain/types';

interface WeeklyRoutineCardProps {
  settings: Settings;
  templates: Template[];
  onCreateRoutine: () => void;
  onEditRoutine: (routine: WeeklyRoutine) => void;
  onOpenManager: () => void;
}

export function WeeklyRoutineCard({
  settings,
  templates,
  onCreateRoutine,
  onEditRoutine,
  onOpenManager,
}: WeeklyRoutineCardProps) {
  const routines = settings.weeklyRoutines ?? [];
  const activeRoutine = getActiveRoutine(settings);
  const templatesById = new Map(templates.map((t) => [t.id, t]));
  const todayIdx = getWeekdayIndex(toLocalDateKey(new Date()));

  if (routines.length === 0) {
    return (
      <section className="rounded-2xl border border-white/[0.08] bg-[#121217] p-4 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <CalendarRange className="h-4 w-4 shrink-0 text-[#3B82F6]" aria-hidden="true" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#8E8EA0]">
              Weekly Routine
            </h2>
          </div>
          <p className="mt-1 text-xs text-[#8E8EA0]">
            Plan your Mon–Sun schedule &amp; automatic rest days
          </p>
        </div>
        <Button size="sm" onClick={onCreateRoutine} className="shrink-0">
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Create Routine
        </Button>
      </section>
    );
  }

  if (!activeRoutine) {
    return (
      <section className="rounded-2xl border border-white/[0.08] bg-[#121217] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <CalendarRange className="h-4 w-4 shrink-0 text-[#8E8EA0]" aria-hidden="true" />
            <h2 className="truncate text-sm font-bold uppercase tracking-wider text-[#8E8EA0]">
              Weekly Routine
            </h2>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Button size="sm" variant="secondary" onClick={onOpenManager}>
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              Switch / Manage
            </Button>
            <Button size="sm" onClick={onCreateRoutine}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Create
            </Button>
          </div>
        </div>
        <div className="rounded-xl bg-[#1B1B24]/60 px-3 py-2 text-xs text-[#8E8EA0]">
          No active routine ·{' '}
          <span className="font-semibold text-[#F4F4F7]">
            {routines.length} {routines.length === 1 ? 'routine' : 'routines'} saved
          </span>
        </div>
      </section>
    );
  }

  const workoutDaysCount = activeRoutine.days.filter((d) => d.kind === 'workout').length;
  const restDaysCount = 7 - workoutDaysCount;

  const todaySlot = activeRoutine.days[todayIdx];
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
          <h2 className="truncate text-sm font-bold text-[#F4F4F7]">
            {activeRoutine.name}
          </h2>
          <Badge tone="blue" className="shrink-0">Active</Badge>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => onEditRoutine(activeRoutine)}
            aria-label={`Edit ${activeRoutine.name}`}
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            Edit
          </Button>
          <Button size="sm" variant="secondary" onClick={onOpenManager}>
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            Manage
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1">
        {WEEKDAY_SHORT.map((shortLabel, idx) => {
          const slot = activeRoutine.days[idx];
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
              onClick={() => onEditRoutine(activeRoutine)}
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
    </section>
  );
}
