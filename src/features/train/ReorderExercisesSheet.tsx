import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { Button } from '../../components/ui/Button';
import type { WorkoutExercise } from '../../domain/types';
import { computeSupersetMeta } from '../../lib/supersets';

interface ReorderExercisesSheetProps {
  open: boolean;
  onClose: () => void;
  exercises: WorkoutExercise[];
  onReorder: (nextExercises: WorkoutExercise[]) => void;
}

export function ReorderExercisesSheet({
  open,
  onClose,
  exercises,
  onReorder,
}: ReorderExercisesSheetProps) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  // Local order while dragging; committed once on pointer up (no DB write per swap).
  const [draft, setDraft] = useState<WorkoutExercise[] | null>(null);
  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const list = draft ?? exercises;
  const supersetMeta = useMemo(() => computeSupersetMeta(list), [list]);

  const moveByIndex = (fromIdx: number, toIdx: number, commit: boolean) => {
    if (toIdx < 0 || toIdx >= list.length || fromIdx === toIdx) return;
    const next = [...list];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    if (commit) onReorder(next);
    else setDraft(next);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>, id: string) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingId(id);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!draggingId) return;
    const currentIdx = list.findIndex((ex) => ex.id === draggingId);
    if (currentIdx === -1) return;

    const pointerY = e.clientY;
    for (let idx = 0; idx < list.length; idx += 1) {
      if (idx === currentIdx) continue;
      const el = rowRefs.current.get(list[idx].id);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      const midY = rect.top + rect.height / 2;
      if (idx < currentIdx && pointerY < midY) {
        moveByIndex(currentIdx, idx, false);
        break;
      }
      if (idx > currentIdx && pointerY > midY) {
        moveByIndex(currentIdx, idx, false);
        break;
      }
    }
  };

  const handlePointerUpOrCancel = () => {
    if (draft) onReorder(draft);
    setDraft(null);
    setDraggingId(null);
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Reorder Exercises"
      subtitle="Drag handle or tap arrows"
      maxHeightClass="max-h-[85dvh]"
    >
      <div className={`space-y-2 ${draggingId !== null ? 'select-none' : ''}`}>
        {list.map((ex, idx) => {
          const ss = supersetMeta.get(idx);
          const completedSets = ex.sets.filter((s) => s.completed).length;
          const isDragging = draggingId === ex.id;

          return (
            <div
              key={ex.id}
              ref={(el) => {
                if (el) rowRefs.current.set(ex.id, el);
                else rowRefs.current.delete(ex.id);
              }}
              className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition-colors ${
                isDragging
                  ? 'border-[#3B82F6] bg-[#3B82F6]/15 shadow-lg'
                  : 'border-white/[0.08] bg-[#1B1B24]/70'
              } ${ss ? `border-l-4 ${ss.style.border}` : ''}`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <button
                  type="button"
                  onPointerDown={(e) => handlePointerDown(e, ex.id)}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUpOrCancel}
                  onPointerCancel={handlePointerUpOrCancel}
                  aria-label={`Drag ${ex.exerciseNameSnapshot}`}
                  className="flex h-9 w-8 shrink-0 touch-none items-center justify-center rounded-lg text-[#8E8EA0] hover:bg-white/[0.06] hover:text-[#F4F4F7] cursor-grab active:cursor-grabbing"
                >
                  <GripVertical className="h-4 w-4" aria-hidden="true" />
                </button>

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    {ss && (
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${ss.style.badgeBg} ${ss.style.text}`}
                      >
                        {ss.groupLabel}
                      </span>
                    )}
                    <span className="truncate text-sm font-semibold text-[#F4F4F7]">
                      {ex.exerciseNameSnapshot}
                    </span>
                  </div>
                  <div className="text-[11px] tabular-nums text-[#8E8EA0]">
                    {completedSets}/{ex.sets.length} sets completed
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveByIndex(idx, idx - 1, true)}
                  aria-label={`Move ${ex.exerciseNameSnapshot} up`}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.08] bg-[#121217] text-[#F4F4F7] hover:bg-white/[0.08] disabled:opacity-30 cursor-pointer"
                >
                  <ArrowUp className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={idx === list.length - 1}
                  onClick={() => moveByIndex(idx, idx + 1, true)}
                  aria-label={`Move ${ex.exerciseNameSnapshot} down`}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.08] bg-[#121217] text-[#F4F4F7] hover:bg-white/[0.08] disabled:opacity-30 cursor-pointer"
                >
                  <ArrowDown className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          );
        })}

        <div className="pt-3">
          <Button className="w-full" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </BottomSheet>
  );
}
