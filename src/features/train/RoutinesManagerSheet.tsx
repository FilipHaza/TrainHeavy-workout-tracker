import { Check, Pencil, Plus, Power, Trash2 } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { Button } from '../../components/ui/Button';
import { WEEKDAY_SHORT } from '../../domain/routine';
import type { WeeklyRoutine } from '../../domain/types';

interface RoutinesManagerSheetProps {
  open: boolean;
  onClose: () => void;
  routines: WeeklyRoutine[];
  activeRoutineId: string | null;
  onActivate: (routineId: string | null) => void;
  onEdit: (routine: WeeklyRoutine) => void;
  onDelete: (routine: WeeklyRoutine) => void;
  onCreateNew: () => void;
}

export function RoutinesManagerSheet({
  open,
  onClose,
  routines,
  activeRoutineId,
  onActivate,
  onEdit,
  onDelete,
  onCreateNew,
}: RoutinesManagerSheetProps) {
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Weekly Routines"
      subtitle="Only one routine can be active at a time"
      maxHeightClass="max-h-[88dvh]"
    >
      <div className="space-y-3">
        {routines.length === 0 ? (
          <div className="rounded-2xl border border-white/[0.08] bg-[#1B1B24]/50 p-5 text-center text-xs text-[#8E8EA0]">
            No routines created yet. Create one to plan your weekly workouts and rest days.
          </div>
        ) : (
          <div className="space-y-2.5">
            {routines.map((routine) => {
              const isActive = routine.id === activeRoutineId;
              const workoutCount = routine.days.filter((d) => d.kind === 'workout').length;
              const restCount = 7 - workoutCount;

              return (
                <div
                  key={routine.id}
                  className={`rounded-2xl border p-3.5 space-y-2.5 ${
                    isActive
                      ? 'border-[#3B82F6]/45 bg-[#3B82F6]/10'
                      : 'border-white/[0.08] bg-[#1B1B24]/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="truncate text-sm font-bold text-[#F4F4F7]">
                          {routine.name}
                        </span>
                        {isActive && <Badge tone="blue">Active</Badge>}
                      </div>
                      <div className="mt-0.5 text-[11px] tabular-nums text-[#8E8EA0]">
                        {workoutCount} workout · {restCount} rest
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={`Edit ${routine.name}`}
                        onClick={() => onEdit(routine)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-[#8E8EA0] hover:bg-white/[0.07] hover:text-[#F4F4F7] cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${routine.name}`}
                        onClick={() => onDelete(routine)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-[#8E8EA0] hover:bg-[#EF4444]/15 hover:text-[#F87171] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {/* Compact Mon-Sun workout/rest strip */}
                  <div className="grid grid-cols-7 gap-1">
                    {WEEKDAY_SHORT.map((label, idx) => {
                      const isWorkout = routine.days[idx].kind === 'workout';
                      return (
                        <div
                          key={label}
                          className={`rounded-md py-1 text-center text-[10px] font-bold ${
                            isWorkout
                              ? 'bg-[#3B82F6]/20 text-[#60A5FA]'
                              : 'bg-white/[0.04] text-[#555568]'
                          }`}
                        >
                          {label}
                        </div>
                      );
                    })}
                  </div>

                  <Button
                    size="sm"
                    variant={isActive ? 'secondary' : 'primary'}
                    className="w-full"
                    onClick={() => onActivate(isActive ? null : routine.id)}
                  >
                    {isActive ? (
                      <>
                        <Power className="h-3.5 w-3.5" aria-hidden="true" />
                        Deactivate
                      </>
                    ) : (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Activate
                      </>
                    )}
                  </Button>
                </div>
              );
            })}
          </div>
        )}

        <div className="border-t border-white/[0.08] pt-3">
          <Button className="w-full" onClick={onCreateNew}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Create Routine
          </Button>
        </div>
      </div>
    </BottomSheet>
  );
}
