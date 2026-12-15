import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowUpDown, ChevronDown, Dumbbell, Plus, StickyNote, Timer, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { db } from '../../data/db';
import { workoutRepo } from '../../data/repositories/workoutRepo';
import { formatClockTimer } from '../../domain/numbers';
import { computeBestBaseline, type ExerciseBaseline } from '../../domain/prEngine';
import type { Exercise, Settings, Workout, WorkoutExercise, WorkoutSet } from '../../domain/types';
import { generateId } from '../../lib/id';
import { unlockAudio } from '../../lib/pwa';
import { computeSupersetMeta } from '../../lib/supersets';
import { useAppUiStore } from '../../stores/useAppUiStore';
import { useRestTimerStore } from '../../stores/useRestTimerStore';
import { ExercisePickerSheet } from '../exercises/ExercisePickerSheet';
import { FinishWorkoutModal } from './FinishWorkoutModal';
import { ReorderExercisesSheet } from './ReorderExercisesSheet';
import { RestTimerSheet } from './RestTimerSheet';
import { WorkoutExerciseCard } from './WorkoutExerciseCard';

interface ActiveWorkoutViewProps {
  workout: Workout;
  settings: Settings;
}

const EMPTY_SETS: WorkoutSet[] = [];
const EMPTY_WORKOUTS: Workout[] = [];
const EMPTY_BASELINE: ExerciseBaseline = {
  hasPriorHistory: false,
  bestWeight: null,
  minAssistance: null,
  best1RM: null,
  bestReps: null,
  bestDurationSec: null,
  bestSetVolume: null,
};

function computeElapsedSec(startedAt: string): number {
  return Math.max(0, Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000));
}

/** Owns the 1 Hz tick so the rest of the workout view does not re-render every second. */
function WorkoutElapsedClock({ startedAt }: { startedAt: string }) {
  const [elapsedSec, setElapsedSec] = useState(() => computeElapsedSec(startedAt));

  useEffect(() => {
    const update = () => setElapsedSec(computeElapsedSec(startedAt));
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [startedAt]);

  return <>{formatClockTimer(elapsedSec)}</>;
}

/** Subscribes to the rest timer so only this pill re-renders on each tick. */
function RestTimerPill({ onClick }: { onClick: () => void }) {
  const restRunning = useRestTimerStore((s) => s.isRunning);
  const restPaused = useRestTimerStore((s) => s.isPaused);
  const restRemaining = useRestTimerStore((s) => s.remainingSec);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Rest timer"
      className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold tabular-nums cursor-pointer transition-colors ${
        restRunning
          ? 'border-[#3B82F6]/50 bg-[#3B82F6]/15 text-[#60A5FA]'
          : restPaused
            ? 'border-[#F59E0B]/40 bg-[#F59E0B]/15 text-[#FBBF24]'
            : 'border-white/[0.08] bg-[#121217] text-[#C4C4D0] hover:text-[#F4F4F7]'
      }`}
    >
      <Timer className="h-3.5 w-3.5" aria-hidden="true" />
      {restRunning || restPaused ? formatClockTimer(restRemaining) : 'Rest'}
    </button>
  );
}

export function ActiveWorkoutView({ workout, settings }: ActiveWorkoutViewProps) {
  const navigate = useNavigate();
  const pushToast = useAppUiStore((s) => s.pushToast);
  const setWorkoutMinimized = useAppUiStore((s) => s.setWorkoutMinimized);

  const startRestTimer = useRestTimerStore((s) => s.start);
  const stopRestTimer = useRestTimerStore((s) => s.stop);

  const [finishElapsedSec, setFinishElapsedSec] = useState(0);
  const [nameDraft, setNameDraft] = useState(workout.name);
  const [notesDraft, setNotesDraft] = useState(workout.notes);
  const draftWorkoutIdRef = useRef(workout.id);
  const [showWorkoutNotes, setShowWorkoutNotes] = useState(() => workout.notes.trim().length > 0);
  const [addExerciseOpen, setAddExerciseOpen] = useState(false);
  const [replacingIndex, setReplacingIndex] = useState<number | null>(null);
  const [reorderOpen, setReorderOpen] = useState(false);
  const [restSheetOpen, setRestSheetOpen] = useState(false);
  const [finishModalOpen, setFinishModalOpen] = useState(false);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);

  // Reset local drafts only when a different workout becomes active
  useEffect(() => {
    if (draftWorkoutIdRef.current === workout.id) return;
    draftWorkoutIdRef.current = workout.id;
    setNameDraft(workout.name);
    setNotesDraft(workout.notes);
  }, [workout.id, workout.name, workout.notes]);

  const completedWorkouts = useLiveQuery(async () => {
    return workoutRepo.listCompleted();
  }, []);

  const exercisesLib = useLiveQuery(async () => {
    const all = await db.exercises.toArray();
    return new Map(all.map((e) => [e.id, e]));
  }, []);

  const sourceTemplate = useLiveQuery(async () => {
    if (!workout.templateId) return undefined;
    const tpl = await db.templates.get(workout.templateId);
    return tpl && tpl.deletedAt === null ? tpl : undefined;
  }, [workout.templateId]);

  // Precompute previous completed sets & baselines per exerciseId
  const previousSetsByExercise = useMemo(() => {
    const map = new Map<string, WorkoutSet[]>();
    if (!completedWorkouts) return map;
    for (const ex of workout.exercises) {
      if (map.has(ex.exerciseId)) continue;
      for (const cw of completedWorkouts) {
        const match = cw.exercises.find((item) => item.exerciseId === ex.exerciseId);
        const matchSets = match?.sets.filter((s) => s.completed);
        if (matchSets && matchSets.length > 0) {
          map.set(ex.exerciseId, matchSets);
          break;
        }
      }
    }
    return map;
  }, [completedWorkouts, workout.exercises]);

  const baselinesByExercise = useMemo(() => {
    const map = new Map<string, ExerciseBaseline>();
    const list = completedWorkouts ?? [];
    for (const ex of workout.exercises) {
      if (map.has(ex.exerciseId)) continue;
      map.set(ex.exerciseId, computeBestBaseline(list, ex.exerciseId, ex.trackingTypeSnapshot));
    }
    return map;
  }, [completedWorkouts, workout.exercises]);

  const supersetMeta = useMemo(() => computeSupersetMeta(workout.exercises), [workout.exercises]);

  const persistWorkout = async (next: Workout) => {
    await workoutRepo.saveActiveWorkout(next);
  };

  const handleAddExercises = async (picked: Exercise[]) => {
    const additions: WorkoutExercise[] = picked.map((ex) => ({
      id: generateId(),
      exerciseId: ex.id,
      exerciseNameSnapshot: ex.name,
      trackingTypeSnapshot: ex.trackingType,
      supersetGroupId: null,
      restSecOverride: ex.defaultRestSec,
      notes: '',
      sets: [
        {
          id: generateId(),
          setType: 'working',
          weightKg: null,
          reps: null,
          durationSec: null,
          rpe: null,
          completed: false,
          completedAt: null,
          prFlags: [],
        },
      ],
    }));

    await persistWorkout({
      ...workout,
      exercises: [...workout.exercises, ...additions],
    });
  };

  const handleReplaceExercise = async (picked: Exercise[]) => {
    if (replacingIndex === null || picked.length === 0) return;
    const replacement = picked[0];
    const nextExercises = workout.exercises.map((ex, idx) => {
      if (idx !== replacingIndex) return ex;
      return {
        ...ex,
        exerciseId: replacement.id,
        exerciseNameSnapshot: replacement.name,
        trackingTypeSnapshot: replacement.trackingType,
        restSecOverride: replacement.defaultRestSec,
        sets: ex.sets.map((s) => ({ ...s, completed: false, completedAt: null, prFlags: [] })),
      };
    });
    setReplacingIndex(null);
    await persistWorkout({ ...workout, exercises: nextExercises });
  };

  const handleUpdateExercise = async (idx: number, updated: WorkoutExercise) => {
    const nextExercises = workout.exercises.map((ex, i) => (i === idx ? updated : ex));
    await persistWorkout({ ...workout, exercises: nextExercises });
  };

  const handleMoveExercise = async (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= workout.exercises.length) return;
    const next = [...workout.exercises];
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    await persistWorkout({ ...workout, exercises: next });
  };

  const handleRemoveExercise = async (idx: number) => {
    const next = workout.exercises.filter((_, i) => i !== idx);
    await persistWorkout({ ...workout, exercises: next });
  };

  const handleToggleSupersetWithNext = async (idx: number) => {
    if (idx >= workout.exercises.length - 1) return;
    const cur = workout.exercises[idx];
    const nxt = workout.exercises[idx + 1];
    let nextExercises: WorkoutExercise[];

    if (cur.supersetGroupId && cur.supersetGroupId === nxt.supersetGroupId) {
      nextExercises = workout.exercises.map((ex, i) =>
        i === idx + 1 ? { ...ex, supersetGroupId: null } : ex,
      );
    } else {
      const gid = cur.supersetGroupId ?? nxt.supersetGroupId ?? generateId();
      nextExercises = workout.exercises.map((ex, i) =>
        i === idx || i === idx + 1 ? { ...ex, supersetGroupId: gid } : ex,
      );
    }

    await persistWorkout({ ...workout, exercises: nextExercises });
  };

  const handleSetCompleted = (ex: WorkoutExercise) => {
    if (settings.timerSoundEnabled) {
      unlockAudio();
    }
    if (settings.autoStartRestTimer) {
      const libMeta = exercisesLib?.get(ex.exerciseId);
      const restSec = ex.restSecOverride ?? libMeta?.defaultRestSec ?? settings.defaultRestSec;
      startRestTimer(restSec, {
        keepAwake: settings.wakeLockDuringRest,
        soundEnabled: settings.timerSoundEnabled,
      });
    }
  };

  const handleConfirmFinish = async (options: {
    saveAsNewTemplateName?: string;
    updateSourceTemplate?: boolean;
  }) => {
    const finished = await workoutRepo.completeWorkout(
      workout,
      {
        durationSecOverride: computeElapsedSec(workout.startedAt),
        saveAsNewTemplateName: options.saveAsNewTemplateName,
        updateSourceTemplate: options.updateSourceTemplate,
      },
    );
    stopRestTimer();
    setFinishModalOpen(false);
    setWorkoutMinimized(false);
    pushToast('Workout saved!', 'success');
    navigate(`/history/${finished.id}`);
  };

  const handleDiscard = async () => {
    stopRestTimer();
    await workoutRepo.discardActiveWorkout(workout.id);
    setDiscardConfirmOpen(false);
    setWorkoutMinimized(false);
    pushToast('Workout discarded', 'info');
  };

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-[#09090B]">
      {/* Sticky Top Bar */}
      <header className="sticky top-0 z-10 border-b border-white/[0.08] bg-[#09090B]/95 backdrop-blur-md pt-safe">
        <div className="mx-auto flex h-14 max-w-lg items-center justify-between gap-2 px-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setWorkoutMinimized(true)}
              aria-label="Minimize workout"
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#121217] text-[#8E8EA0] hover:text-[#F4F4F7] border border-white/[0.08] cursor-pointer"
            >
              <ChevronDown className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="text-sm font-bold tabular-nums text-[#F4F4F7]">
              <WorkoutElapsedClock startedAt={workout.startedAt} />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDiscardConfirmOpen(true)}
              aria-label="Discard workout without saving"
              title="End without saving"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#EF4444]/30 bg-[#EF4444]/10 text-[#F87171] hover:bg-[#EF4444]/20 cursor-pointer transition-colors"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>

            {/* Unobtrusive Rest Timer Pill */}
            <RestTimerPill
              onClick={() => {
                if (settings.timerSoundEnabled) unlockAudio();
                setRestSheetOpen(true);
              }}
            />

            <Button
              size="sm"
              variant="success"
              onClick={() => {
                if (nameDraft !== workout.name || notesDraft !== workout.notes) {
                  void persistWorkout({ ...workout, name: nameDraft, notes: notesDraft });
                }
                setFinishElapsedSec(computeElapsedSec(workout.startedAt));
                setFinishModalOpen(true);
              }}
            >
              Finish
            </Button>
          </div>
        </div>
      </header>

      {/* Scrollable Workout Body */}
      <main className="flex-1 overflow-y-auto pb-safe">
        <div className="mx-auto max-w-lg space-y-4 px-3 py-4 pb-24">
          {/* Workout Title + Notes */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <input
                type="text"
                name="workoutName"
                autoComplete="off"
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                onBlur={() => {
                  if (nameDraft !== workout.name) void persistWorkout({ ...workout, name: nameDraft });
                }}
                aria-label="Workout name"
                className="w-full rounded-lg bg-transparent text-xl font-extrabold tracking-tight text-[#F4F4F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
              />
              {workout.exercises.length >= 2 && (
                <button
                  type="button"
                  onClick={() => setReorderOpen(true)}
                  aria-label="Reorder exercises"
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#121217] px-2.5 text-xs font-semibold text-[#C4C4D0] hover:text-[#F4F4F7] cursor-pointer"
                >
                  <ArrowUpDown className="h-3.5 w-3.5 text-[#3B82F6]" aria-hidden="true" />
                  Order
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowWorkoutNotes((v) => !v)}
                aria-expanded={showWorkoutNotes}
                aria-label="Toggle workout notes"
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border cursor-pointer ${
                  showWorkoutNotes || workout.notes.trim()
                    ? 'border-[#3B82F6]/40 bg-[#3B82F6]/15 text-[#60A5FA]'
                    : 'border-white/[0.08] bg-[#121217] text-[#8E8EA0] hover:text-[#F4F4F7]'
                }`}
              >
                <StickyNote className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {showWorkoutNotes && (
              <textarea
                name="workoutNotes"
                autoComplete="off"
                aria-label="Session notes"
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                onBlur={() => {
                  if (notesDraft !== workout.notes) void persistWorkout({ ...workout, notes: notesDraft });
                }}
                rows={2}
                placeholder="Session notes (sleep, energy, gym location)…"
                className="w-full rounded-xl border border-white/[0.08] bg-[#121217] p-3 text-xs text-[#F4F4F7] placeholder:text-[#555568] focus:border-[#3B82F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
              />
            )}
          </div>

          {/* Exercise Cards */}
          {workout.exercises.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/[0.12] bg-[#121217]/50 px-6 py-12 text-center">
              <Dumbbell className="h-7 w-7 text-[#8E8EA0]" aria-hidden="true" />
              <p className="mt-2.5 text-sm font-bold text-[#F4F4F7]">Empty Workout</p>
              <p className="mt-1 text-xs text-[#8E8EA0]">
                Add exercises as you go and log your sets on the fly.
              </p>
              <Button className="mt-4" onClick={() => setAddExerciseOpen(true)}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add Exercise
              </Button>
            </div>
          ) : (
            <div className="space-y-3.5">
              {workout.exercises.map((ex, idx) => (
                <WorkoutExerciseCard
                  key={ex.id}
                  workoutExercise={ex}
                  exerciseIndex={idx}
                  totalExercises={workout.exercises.length}
                  previousSets={previousSetsByExercise.get(ex.exerciseId) ?? EMPTY_SETS}
                  priorBaseline={baselinesByExercise.get(ex.exerciseId) ?? EMPTY_BASELINE}
                  effortScale={settings.effortScale}
                  keepAwake={settings.wakeLockDuringRest}
                  supersetMeta={supersetMeta.get(idx)}
                  isLinkedWithNext={
                    idx < workout.exercises.length - 1 &&
                    ex.supersetGroupId !== null &&
                    ex.supersetGroupId === workout.exercises[idx + 1]?.supersetGroupId
                  }
                  onUpdate={(updated) => handleUpdateExercise(idx, updated)}
                  onMove={(dir) => handleMoveExercise(idx, dir)}
                  onOpenReorder={() => setReorderOpen(true)}
                  onRemove={() => handleRemoveExercise(idx)}
                  onReplace={() => setReplacingIndex(idx)}
                  onToggleSupersetWithNext={() => handleToggleSupersetWithNext(idx)}
                  onOpenExerciseStats={(exerciseId) => {
                    setWorkoutMinimized(true);
                    navigate(`/exercises/${exerciseId}`);
                  }}
                  onSetCompleted={handleSetCompleted}
                />
              ))}
            </div>
          )}

          {/* Bottom Actions */}
          <div className="space-y-2.5 pt-2">
            <Button
              variant="secondary"
              size="lg"
              className="w-full"
              onClick={() => setAddExerciseOpen(true)}
            >
              <Plus className="h-4 w-4 text-[#3B82F6]" aria-hidden="true" />
              Add Exercise
            </Button>

            <Button
              variant="danger"
              size="md"
              className="w-full"
              onClick={() => setDiscardConfirmOpen(true)}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Discard Workout
            </Button>
          </div>
        </div>
      </main>

      {(addExerciseOpen || replacingIndex !== null) && (
        <ExercisePickerSheet
          open
          onClose={() => {
            setAddExerciseOpen(false);
            setReplacingIndex(null);
          }}
          title={replacingIndex !== null ? 'Replace Exercise' : 'Add Exercise'}
          multiSelect={replacingIndex === null}
          onSelect={replacingIndex !== null ? handleReplaceExercise : handleAddExercises}
        />
      )}

      {reorderOpen && (
        <ReorderExercisesSheet
          open
          onClose={() => setReorderOpen(false)}
          exercises={workout.exercises}
          onReorder={(nextExercises) => void persistWorkout({ ...workout, exercises: nextExercises })}
        />
      )}

      {restSheetOpen && (
        <RestTimerSheet
          open
          onClose={() => setRestSheetOpen(false)}
          defaultRestSec={settings.defaultRestSec}
        />
      )}

      {finishModalOpen && (
        <FinishWorkoutModal
          open
          onClose={() => setFinishModalOpen(false)}
          workout={workout}
          sourceTemplate={sourceTemplate}
          priorCompletedWorkouts={completedWorkouts ?? EMPTY_WORKOUTS}
          exercisesMap={exercisesLib}
          elapsedSec={finishElapsedSec}
          onConfirmFinish={handleConfirmFinish}
          onDiscard={() => {
            setFinishModalOpen(false);
            setDiscardConfirmOpen(true);
          }}
        />
      )}

      <ConfirmDialog
        open={discardConfirmOpen}
        title="Discard Active Workout?"
        description="All sets logged in this active session will be permanently discarded."
        confirmLabel="Discard"
        onConfirm={handleDiscard}
        onCancel={() => setDiscardConfirmOpen(false)}
      />
    </div>
  );
}
