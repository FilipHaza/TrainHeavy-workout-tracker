import { useLiveQuery } from 'dexie-react-hooks';
import { Trophy, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { MuscleBodyMap } from '../../components/ui/MuscleBodyMap';
import { db } from '../../data/db';
import { calculateWorkoutTotalVolume, countCompletedWorkingSets } from '../../domain/metrics';
import { computeWorkoutMuscles } from '../../domain/muscles';
import { formatDecimal, formatDuration } from '../../domain/numbers';
import { evaluateWorkoutPRs } from '../../domain/prEngine';
import type { Exercise, Template, Workout } from '../../domain/types';
import { hasWorkoutDivergedFromTemplate } from '../../data/repositories/workoutRepo';

interface FinishWorkoutModalProps {
  open: boolean;
  onClose: () => void;
  workout: Workout;
  sourceTemplate?: Template;
  priorCompletedWorkouts: Workout[];
  /** Optional exercise library map from the parent; avoids a duplicate live query. */
  exercisesMap?: Map<string, Exercise>;
  elapsedSec: number;
  onConfirmFinish: (options: {
    saveAsNewTemplateName?: string;
    updateSourceTemplate?: boolean;
  }) => Promise<void>;
  onDiscard: () => void;
}

export function FinishWorkoutModal({
  open,
  onClose,
  workout,
  sourceTemplate,
  priorCompletedWorkouts,
  exercisesMap: exercisesMapProp,
  elapsedSec,
  onConfirmFinish,
  onDiscard,
}: FinishWorkoutModalProps) {
  const [saveAsTemplate, setSaveAsTemplate] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState(workout.name);
  const [updateTemplate, setUpdateTemplate] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const liveExercisesMap = useLiveQuery(async () => {
    if (exercisesMapProp) return undefined;
    const all = await db.exercises.toArray();
    return new Map(all.map((e) => [e.id, e]));
  }, [exercisesMapProp]);
  const exercisesMap = exercisesMapProp ?? liveExercisesMap;

  const previewWorkout = useMemo(() => {
    const cleaned: Workout = {
      ...workout,
      status: 'completed',
      exercises: workout.exercises
        .map((ex) => ({ ...ex, sets: ex.sets.filter((s) => s.completed) }))
        .filter((ex) => ex.sets.length > 0),
    };
    return evaluateWorkoutPRs(cleaned, priorCompletedWorkouts);
  }, [workout, priorCompletedWorkouts]);

  const { completedSetsCount, totalCompletedIncludingWarmups, totalVolume } = useMemo(
    () => ({
      completedSetsCount: countCompletedWorkingSets(previewWorkout),
      totalCompletedIncludingWarmups: previewWorkout.exercises.reduce(
        (sum, ex) => sum + ex.sets.length,
        0,
      ),
      totalVolume: calculateWorkoutTotalVolume(previewWorkout),
    }),
    [previewWorkout],
  );

  const muscleBreakdown = useMemo(() => {
    if (!exercisesMap) return null;
    return computeWorkoutMuscles(previewWorkout, exercisesMap);
  }, [previewWorkout, exercisesMap]);

  const templateChanged = useMemo(() => {
    if (!sourceTemplate) return false;
    return hasWorkoutDivergedFromTemplate(workout, sourceTemplate);
  }, [workout, sourceTemplate]);

  const achievedPRs = useMemo(() => {
    const items: Array<{ id: string; exerciseName: string; flags: string[] }> = [];
    for (const ex of previewWorkout.exercises) {
      const flagSet = new Set<string>();
      for (const s of ex.sets) {
        for (const f of s.prFlags) flagSet.add(f);
      }
      if (flagSet.size > 0) {
        items.push({ id: ex.id, exerciseName: ex.exerciseNameSnapshot, flags: Array.from(flagSet) });
      }
    }
    return items;
  }, [previewWorkout]);

  const handleFinish = async () => {
    setSubmitting(true);
    try {
      await onConfirmFinish({
        saveAsNewTemplateName: !workout.templateId && saveAsTemplate ? newTemplateName.trim() : undefined,
        updateSourceTemplate: Boolean(workout.templateId && templateChanged && updateTemplate),
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Finish Workout?"
      subtitle={workout.name}
    >
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-xl border border-white/[0.08] bg-[#1B1B24] p-3 text-center">
            <div className="text-[11px] font-semibold uppercase text-[#8E8EA0]">Duration</div>
            <div className="mt-1 text-base font-extrabold tabular-nums text-[#F4F4F7]">
              {formatDuration(elapsedSec)}
            </div>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-[#1B1B24] p-3 text-center">
            <div className="text-[11px] font-semibold uppercase text-[#8E8EA0]">Sets</div>
            <div className="mt-1 text-base font-extrabold tabular-nums text-[#F4F4F7]">
              {completedSetsCount > 0 ? completedSetsCount : totalCompletedIncludingWarmups}
            </div>
          </div>
          <div className="rounded-xl border border-white/[0.08] bg-[#1B1B24] p-3 text-center">
            <div className="text-[11px] font-semibold uppercase text-[#8E8EA0]">Volume</div>
            <div className="mt-1 text-base font-extrabold tabular-nums text-[#F4F4F7]">
              {totalVolume > 0 ? `${formatDecimal(totalVolume)} kg` : '—'}
            </div>
          </div>
        </div>

        {totalCompletedIncludingWarmups === 0 && (
          <div className="rounded-xl border border-[#F59E0B]/30 bg-[#F59E0B]/10 p-3 text-xs text-[#FBBF24]">
            No sets are checked off yet. Unchecked sets won&apos;t be saved to your history.
          </div>
        )}

        {totalCompletedIncludingWarmups > 0 &&
          muscleBreakdown &&
          muscleBreakdown.muscleTags.length > 0 && (
            <MuscleBodyMap
              compact
              primary={muscleBreakdown.primary}
              secondary={muscleBreakdown.secondary}
              intensityByMuscle={muscleBreakdown.intensityByMuscle}
              muscleTags={muscleBreakdown.muscleTags}
              title="Muscles Worked"
            />
          )}

        {achievedPRs.length > 0 && (
          <div className="rounded-2xl border border-[#F59E0B]/25 bg-[#F59E0B]/10 p-3.5">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#FBBF24]">
              <Trophy className="h-4 w-4" aria-hidden="true" />
              New Personal Records
            </div>
            <div className="space-y-1.5">
              {achievedPRs.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-2 text-xs">
                  <span className="min-w-0 truncate font-semibold text-[#F4F4F7]">{item.exerciseName}</span>
                  <div className="flex gap-1">
                    {item.flags.map((f) => (
                      <Badge key={f} tone="amber">
                        {f.toUpperCase()} PR
                      </Badge>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Freeform workout -> option to save as template */}
        {!workout.templateId && totalCompletedIncludingWarmups > 0 && (
          <div className="rounded-xl border border-white/[0.08] bg-[#1B1B24]/70 p-3.5 space-y-2.5">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="block">
                <span className="block text-sm font-semibold text-[#F4F4F7]">Save as Template</span>
                <span className="block text-xs text-[#8E8EA0]">Reuse this exercise lineup next time</span>
              </span>
              <input
                type="checkbox"
                checked={saveAsTemplate}
                onChange={(e) => setSaveAsTemplate(e.target.checked)}
                className="h-5 w-5 accent-[#3B82F6] cursor-pointer"
              />
            </label>

            {saveAsTemplate && (
              <input
                type="text"
                name="templateName"
                autoComplete="off"
                aria-label="Template name"
                value={newTemplateName}
                onChange={(e) => setNewTemplateName(e.target.value)}
                placeholder="Template name…"
                className="h-10 w-full rounded-xl border border-white/[0.08] bg-[#121217] px-3 text-sm text-[#F4F4F7] focus:border-[#3B82F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
              />
            )}
          </div>
        )}

        {/* Template workout changed -> prompt to update template */}
        {workout.templateId && sourceTemplate && templateChanged && totalCompletedIncludingWarmups > 0 && (
          <div className="rounded-xl border border-[#3B82F6]/30 bg-[#3B82F6]/10 p-3.5 space-y-2">
            <div className="text-xs font-bold text-[#60A5FA]">
              Template &ldquo;{sourceTemplate.name}&rdquo; changed during workout
            </div>
            <p className="text-xs text-[#C4C4D0]">
              You modified exercises or sets compared to the original template.
            </p>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                aria-pressed={updateTemplate}
                onClick={() => setUpdateTemplate(true)}
                className={`h-9 rounded-lg border text-xs font-semibold cursor-pointer ${
                  updateTemplate
                    ? 'border-[#3B82F6] bg-[#3B82F6] text-white'
                    : 'border-white/[0.1] bg-[#121217] text-[#8E8EA0] hover:text-[#F4F4F7]'
                }`}
              >
                Update Template
              </button>
              <button
                type="button"
                aria-pressed={!updateTemplate}
                onClick={() => setUpdateTemplate(false)}
                className={`h-9 rounded-lg border text-xs font-semibold cursor-pointer ${
                  !updateTemplate
                    ? 'border-[#3B82F6] bg-[#3B82F6] text-white'
                    : 'border-white/[0.1] bg-[#121217] text-[#8E8EA0] hover:text-[#F4F4F7]'
                }`}
              >
                Keep Original
              </button>
            </div>
          </div>
        )}

        <div className="flex gap-2.5 pt-2">
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            Keep Training
          </Button>
          <Button
            variant="success"
            className="flex-1"
            disabled={submitting || totalCompletedIncludingWarmups === 0}
            onClick={handleFinish}
          >
            {submitting ? 'Saving…' : 'Complete Workout'}
          </Button>
        </div>

        <Button variant="danger" className="w-full" onClick={onDiscard}>
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          End Without Saving
        </Button>
      </div>
    </BottomSheet>
  );
}
