import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowDown, ArrowUp, Link2, Plus, Trash2, Unlink } from 'lucide-react';
import { useId, useMemo, useRef, useState } from 'react';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { Button } from '../../components/ui/Button';
import { MuscleBodyMap } from '../../components/ui/MuscleBodyMap';
import { db } from '../../data/db';
import { templateRepo } from '../../data/repositories/templateRepo';
import { computeTemplateMuscles } from '../../domain/muscles';
import type { Exercise, SetType, Template, TemplateExercise } from '../../domain/types';
import { generateId } from '../../lib/id';
import { computeSupersetMeta } from '../../lib/supersets';
import { useAppUiStore } from '../../stores/useAppUiStore';
import { ExercisePickerSheet } from '../exercises/ExercisePickerSheet';

interface TemplateEditorSheetProps {
  open: boolean;
  onClose: () => void;
  editingTemplate?: Template | null;
  exercisesMap?: Map<string, Exercise>;
}

const SET_TYPE_CYCLE: SetType[] = ['working', 'warmup', 'dropset'];

function setTypeBadgeText(t: SetType): string {
  switch (t) {
    case 'warmup':
      return 'W';
    case 'dropset':
      return 'D';
    case 'failure':
      return 'F';
    default:
      return 'S';
  }
}

function setTypeBadgeColor(t: SetType): string {
  switch (t) {
    case 'warmup':
      return 'bg-[#F59E0B]/15 text-[#FBBF24] border-[#F59E0B]/30';
    case 'dropset':
      return 'bg-[#38BDF8]/15 text-[#38BDF8] border-[#38BDF8]/30';
    case 'failure':
      return 'bg-[#EF4444]/15 text-[#F87171] border-[#EF4444]/30';
    default:
      return 'bg-[#1B1B24] text-[#F4F4F7] border-white/[0.1]';
  }
}

export function TemplateEditorSheet({
  open,
  onClose,
  editingTemplate,
  exercisesMap: exercisesMapProp,
}: TemplateEditorSheetProps) {
  const pushToast = useAppUiStore((s) => s.pushToast);

  const [name, setName] = useState(editingTemplate?.name ?? '');
  const [notes, setNotes] = useState(editingTemplate?.notes ?? '');
  const [exercises, setExercises] = useState<TemplateExercise[]>(() =>
    editingTemplate
      ? editingTemplate.exercises.map((ex) => ({
          ...ex,
          sets: ex.sets.map((s) => ({ ...s })),
        }))
      : [],
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [exercisesError, setExercisesError] = useState<string | null>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const nameInputId = useId();
  const notesInputId = useId();

  const liveExerciseLib = useLiveQuery(async () => {
    if (exercisesMapProp) return undefined;
    const all = await db.exercises.toArray();
    return new Map(all.map((e) => [e.id, e]));
  }, [exercisesMapProp]);
  const exerciseLib = exercisesMapProp ?? liveExerciseLib;

  const supersetMeta = useMemo(() => computeSupersetMeta(exercises), [exercises]);

  const templateMuscles = useMemo(() => {
    if (!exerciseLib || exercises.length === 0) return null;
    return computeTemplateMuscles({ exercises }, exerciseLib);
  }, [exercises, exerciseLib]);

  const handleAddExercises = (picked: Exercise[]) => {
    const additions: TemplateExercise[] = picked.map((ex) => ({
      id: generateId(),
      exerciseId: ex.id,
      supersetGroupId: null,
      restSecOverride: ex.defaultRestSec,
      notes: '',
      isUnilateral: false,
      sets: [
        { id: generateId(), setType: 'working', targetReps: null, targetDurationSec: null },
        { id: generateId(), setType: 'working', targetReps: null, targetDurationSec: null },
        { id: generateId(), setType: 'working', targetReps: null, targetDurationSec: null },
      ],
    }));
    setExercises((prev) => [...prev, ...additions]);
  };

  const toggleUnilateral = (exIdx: number) => {
    setExercises((prev) =>
      prev.map((ex, i) => (i === exIdx ? { ...ex, isUnilateral: !ex.isUnilateral } : ex)),
    );
  };

  const moveExercise = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= exercises.length) return;
    setExercises((prev) => {
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const removeExercise = (idx: number) => {
    setExercises((prev) => prev.filter((_, i) => i !== idx));
  };

  const addSet = (exIdx: number) => {
    setExercises((prev) =>
      prev.map((ex, i) =>
        i === exIdx
          ? {
              ...ex,
              sets: [
                ...ex.sets,
                { id: generateId(), setType: 'working', targetReps: null, targetDurationSec: null },
              ],
            }
          : ex,
      ),
    );
  };

  const removeSet = (exIdx: number, setIdx: number) => {
    setExercises((prev) =>
      prev.map((ex, i) => {
        if (i !== exIdx || ex.sets.length <= 1) return ex;
        return { ...ex, sets: ex.sets.filter((_, j) => j !== setIdx) };
      }),
    );
  };

  const cycleSetType = (exIdx: number, setIdx: number) => {
    setExercises((prev) =>
      prev.map((ex, i) => {
        if (i !== exIdx) return ex;
        return {
          ...ex,
          sets: ex.sets.map((s, j) => {
            if (j !== setIdx) return s;
            const nextType = SET_TYPE_CYCLE[(SET_TYPE_CYCLE.indexOf(s.setType) + 1) % SET_TYPE_CYCLE.length];
            return { ...s, setType: nextType };
          }),
        };
      }),
    );
  };

  const toggleSupersetWithNext = (idx: number) => {
    if (idx >= exercises.length - 1) return;
    setExercises((prev) => {
      const cur = prev[idx];
      const nxt = prev[idx + 1];
      if (cur.supersetGroupId && cur.supersetGroupId === nxt.supersetGroupId) {
        // Unlink next from this group
        return prev.map((ex, i) => (i === idx + 1 ? { ...ex, supersetGroupId: null } : ex));
      }
      const groupId = cur.supersetGroupId ?? nxt.supersetGroupId ?? generateId();
      return prev.map((ex, i) =>
        i === idx || i === idx + 1 ? { ...ex, supersetGroupId: groupId } : ex,
      );
    });
  };

  const handleSave = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError('Enter a template name.');
      nameInputRef.current?.focus();
      return;
    }
    if (exercises.length === 0) {
      setExercisesError('Add at least one exercise to the template.');
      return;
    }

    setSaving(true);
    try {
      if (editingTemplate) {
        await templateRepo.update(editingTemplate.id, {
          name: trimmed,
          notes: notes.trim(),
          exercises,
        });
        pushToast(`Updated “${trimmed}”`, 'success');
      } else {
        await templateRepo.create({
          name: trimmed,
          notes: notes.trim(),
          exercises,
        });
        pushToast(`Created template “${trimmed}”`, 'success');
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <BottomSheet
        open={open}
        onClose={onClose}
        title={editingTemplate ? 'Edit Template' : 'New Template'}
        subtitle="Configure exercises, sets & supersets"
        maxHeightClass="max-h-[92dvh]"
      >
        <div className="space-y-4">
          <div>
            <label
              htmlFor={nameInputId}
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#8E8EA0]"
            >
              Template Name
            </label>
            <input
              ref={nameInputRef}
              id={nameInputId}
              name="templateName"
              autoComplete="off"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (nameError) setNameError(null);
              }}
              placeholder="e.g. Push Day A…"
              aria-invalid={Boolean(nameError)}
              className="h-11 w-full rounded-xl border border-white/[0.08] bg-[#1B1B24] px-3.5 text-sm font-semibold text-[#F4F4F7] placeholder:text-[#555568] focus:border-[#3B82F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
            />
            {nameError && (
              <p role="alert" className="mt-1 text-xs font-medium text-[#F87171]">
                {nameError}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor={notesInputId}
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#8E8EA0]"
            >
              Notes (optional)
            </label>
            <input
              id={notesInputId}
              name="templateNotes"
              autoComplete="off"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Focus, tempo, or warm-up cues…"
              className="h-10 w-full rounded-xl border border-white/[0.08] bg-[#1B1B24] px-3.5 text-xs text-[#F4F4F7] placeholder:text-[#555568] focus:border-[#3B82F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
            />
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#8E8EA0]">
                Exercises ({exercises.length})
              </span>
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#60A5FA] hover:text-[#93C5FD] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Exercise
              </button>
            </div>

            {exercisesError && exercises.length === 0 && (
              <p role="alert" className="text-xs font-medium text-[#F87171]">
                {exercisesError}
              </p>
            )}

            {exercises.length === 0 ? (
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-white/[0.14] bg-[#1B1B24]/40 py-8 text-xs font-semibold text-[#8E8EA0] hover:border-[#3B82F6]/50 hover:text-[#F4F4F7] cursor-pointer"
              >
                <Plus className="h-4 w-4 text-[#3B82F6]" aria-hidden="true" />
                Tap to add exercises
              </button>
            ) : (
              exercises.map((tEx, exIdx) => {
                const meta = exerciseLib?.get(tEx.exerciseId);
                const ss = supersetMeta.get(exIdx);
                const linkedNext =
                  exIdx < exercises.length - 1 &&
                  tEx.supersetGroupId !== null &&
                  tEx.supersetGroupId === exercises[exIdx + 1]?.supersetGroupId;

                return (
                  <div
                    key={tEx.id}
                    className={`rounded-xl border border-white/[0.08] bg-[#1B1B24]/60 p-3 ${
                      ss ? `border-l-4 ${ss.style.border}` : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          {ss && (
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${ss.style.badgeBg} ${ss.style.text}`}
                            >
                              {ss.groupLabel}
                            </span>
                          )}
                          <span className="truncate text-sm font-semibold text-[#F4F4F7]">
                            {meta?.name ?? 'Exercise'}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleUnilateral(exIdx)}
                          title={
                            tEx.isUnilateral
                              ? 'Unilateral (R & L pairs per set)'
                              : 'Bilateral (single set)'
                          }
                          aria-pressed={Boolean(tEx.isUnilateral)}
                          aria-label={`Toggle unilateral mode for ${meta?.name ?? 'exercise'}`}
                          className={`h-7 rounded-lg border px-2 text-[11px] font-bold cursor-pointer transition-colors ${
                            tEx.isUnilateral
                              ? 'border-[#38BDF8]/50 bg-[#38BDF8]/15 text-[#38BDF8]'
                              : 'border-white/[0.08] bg-[#121217] text-[#8E8EA0] hover:text-[#F4F4F7]'
                          }`}
                        >
                          {tEx.isUnilateral ? 'R/L' : 'Bi'}
                        </button>
                        <button
                          type="button"
                          onClick={() => moveExercise(exIdx, -1)}
                          disabled={exIdx === 0}
                          aria-label="Move up"
                          className="flex h-7 w-7 items-center justify-center rounded-lg text-[#8E8EA0] hover:bg-white/[0.08] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveExercise(exIdx, 1)}
                          disabled={exIdx === exercises.length - 1}
                          aria-label="Move down"
                          className="flex h-7 w-7 items-center justify-center rounded-lg text-[#8E8EA0] hover:bg-white/[0.08] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        {exIdx < exercises.length - 1 && (
                          <button
                            type="button"
                            onClick={() => toggleSupersetWithNext(exIdx)}
                            aria-label={linkedNext ? 'Unlink superset' : 'Superset with next exercise'}
                            title={linkedNext ? 'Unlink superset' : 'Superset with next exercise'}
                            className={`flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer ${
                              linkedNext
                                ? 'bg-[#06B6D4]/20 text-[#22D3EE]'
                                : 'text-[#8E8EA0] hover:bg-white/[0.08]'
                            }`}
                          >
                            {linkedNext ? (
                              <Unlink className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => removeExercise(exIdx)}
                          aria-label="Remove exercise"
                          className="flex h-7 w-7 items-center justify-center rounded-lg text-[#8E8EA0] hover:bg-[#EF4444]/15 hover:text-[#F87171] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      {tEx.sets.map((s, sIdx) => (
                        <div
                          key={s.id}
                          className="inline-flex items-center overflow-hidden rounded-lg border border-white/[0.08] bg-[#121217]"
                        >
                          <button
                            type="button"
                            onClick={() => cycleSetType(exIdx, sIdx)}
                            aria-label={`Set ${sIdx + 1} type: ${s.setType}, tap to cycle`}
                            title="Tap to change set type (Working / Warmup / Dropset)"
                            className={`px-2 py-1 text-xs font-bold border-r border-white/[0.06] hover:brightness-125 cursor-pointer ${setTypeBadgeColor(
                              s.setType,
                            )}`}
                          >
                            {setTypeBadgeText(s.setType)}
                          </button>
                          {tEx.sets.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeSet(exIdx, sIdx)}
                              aria-label="Remove set"
                              className="px-1.5 py-1 text-[10px] text-[#8E8EA0] hover:text-[#F87171] cursor-pointer"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={() => addSet(exIdx)}
                        className="inline-flex h-7 items-center gap-1 rounded-lg border border-dashed border-white/[0.15] px-2 text-[11px] font-semibold text-[#8E8EA0] hover:text-[#F4F4F7] cursor-pointer"
                      >
                        <Plus className="h-3 w-3" aria-hidden="true" />
                        Set
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {exercises.length > 0 && templateMuscles && (
            <MuscleBodyMap
              compact
              primary={templateMuscles.primary}
              secondary={templateMuscles.secondary}
              intensityByMuscle={templateMuscles.intensityByMuscle}
              muscleTags={templateMuscles.muscleTags}
              title="Template Muscle Coverage"
            />
          )}

          <div className="flex gap-2.5 pt-2">
            <Button variant="secondary" className="flex-1" onClick={onClose}>
              Cancel
            </Button>
            <Button className="flex-1" onClick={handleSave} disabled={saving}>
              {saving ? 'Saving…' : 'Save Template'}
            </Button>
          </div>
        </div>
      </BottomSheet>

      {pickerOpen && (
        <ExercisePickerSheet
          open
          onClose={() => setPickerOpen(false)}
          onSelect={handleAddExercises}
        />
      )}
    </>
  );
}
