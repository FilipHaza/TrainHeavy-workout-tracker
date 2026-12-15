import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BarChart2,
  Copy,
  Link2,
  MoreHorizontal,
  Plus,
  RefreshCw,
  StickyNote,
  Trash2,
  Unlink,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { WARMUP_DEFAULT_RPE } from '../../domain/effort';
import { pairSetsWithPrevious } from '../../domain/previousPairing';
import type { ExerciseBaseline } from '../../domain/prEngine';
import type { EffortScale, WorkoutExercise, WorkoutSet } from '../../domain/types';
import {
  convertSetsToBilateral,
  convertSetsToUnilateral,
  createUnilateralPair,
  groupUnilateralSets,
  isPairCompleted,
} from '../../domain/unilateral';
import { generateId } from '../../lib/id';
import type { SupersetMeta } from '../../lib/supersets';
import { HoldStopwatchBar } from './HoldStopwatchBar';
import { SetRow } from './SetRow';
import { getTrackingColumns } from './trackingLayout';

interface WorkoutExerciseCardProps {
  workoutExercise: WorkoutExercise;
  exerciseIndex: number;
  totalExercises: number;
  previousSets: WorkoutSet[];
  priorBaseline: ExerciseBaseline;
  effortScale: EffortScale;
  keepAwake?: boolean;
  supersetMeta?: SupersetMeta;
  isLinkedWithNext: boolean;
  onUpdate: (next: WorkoutExercise) => void;
  onMove: (dir: -1 | 1) => void;
  onOpenReorder: () => void;
  onRemove: () => void;
  onReplace: () => void;
  onToggleSupersetWithNext: () => void;
  onOpenExerciseStats: (exerciseId: string) => void;
  onSetCompleted: (exercise: WorkoutExercise) => void;
}

export function WorkoutExerciseCard({
  workoutExercise,
  exerciseIndex,
  totalExercises,
  previousSets,
  priorBaseline,
  effortScale,
  keepAwake = true,
  supersetMeta,
  isLinkedWithNext,
  onUpdate,
  onMove,
  onOpenReorder,
  onRemove,
  onReplace,
  onToggleSupersetWithNext,
  onOpenExerciseStats,
  onSetCompleted,
}: WorkoutExerciseCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);
  const [showNotes, setShowNotes] = useState(() => workoutExercise.notes.trim().length > 0);

  const isUnilateral = Boolean(workoutExercise.isUnilateral);
  const trackingType = workoutExercise.trackingTypeSnapshot;
  const pairedPrevious = useMemo(
    () => pairSetsWithPrevious(workoutExercise.sets, previousSets),
    [workoutExercise.sets, previousSets],
  );
  const pairGroups = useMemo(
    () => (isUnilateral ? groupUnilateralSets(workoutExercise.sets) : []),
    [isUnilateral, workoutExercise.sets],
  );

  const { hasWeightCol, hasRepsCol, hasDurationCol, gridTemplateColumns } = getTrackingColumns(
    trackingType,
    isUnilateral,
  );

  // Single-pass display labels so SetRow rendering does not recompute unilateral groups per row.
  const displayLabels = useMemo(() => {
    const sets = workoutExercise.sets;
    if (isUnilateral) {
      const labels = new Array<string>(sets.length);
      let workingGroupNum = 0;
      for (const g of pairGroups) {
        const allWarmup = g.sets.every((s) => s.setType === 'warmup');
        const allDrop = g.sets.every((s) => s.setType === 'dropset');
        const allFail = g.sets.every((s) => s.setType === 'failure');
        let prefix = '';
        if (allWarmup) prefix = 'W';
        else if (allDrop) prefix = 'D';
        else if (allFail) prefix = 'F';
        else {
          workingGroupNum += 1;
          prefix = String(workingGroupNum);
        }
        for (const i of g.indices) {
          const s = sets[i];
          labels[i] = `${prefix}${s?.side ?? ''}`;
        }
      }
      return labels;
    }

    let workingCount = 0;
    return sets.map((s) => {
      if (s.setType === 'warmup') return 'W';
      if (s.setType === 'dropset') return 'D';
      if (s.setType === 'failure') return 'F';
      workingCount += 1;
      return String(workingCount);
    });
  }, [isUnilateral, pairGroups, workoutExercise.sets]);

  const weightHeader =
    trackingType === 'weighted_bodyweight' || trackingType === 'weighted_duration'
      ? '+KG'
      : trackingType === 'assisted_bodyweight'
        ? '-KG'
        : 'KG';

  const handleToggleUnilateral = (targetUnilateral: boolean) => {
    if (targetUnilateral === isUnilateral) return;
    const nextSets = targetUnilateral
      ? convertSetsToUnilateral(workoutExercise.sets)
      : convertSetsToBilateral(workoutExercise.sets);
    onUpdate({
      ...workoutExercise,
      isUnilateral: targetUnilateral,
      sets: nextSets,
    });
  };

  const handleSetChange = (idx: number, nextSet: WorkoutSet) => {
    const target = workoutExercise.sets[idx];
    let nextSets = workoutExercise.sets.map((s, i) => (i === idx ? nextSet : s));

    if (isUnilateral && target && target.pairId) {
      const setTypeChanged = nextSet.setType !== target.setType;
      const rightWeightEntered =
        target.side === 'R' &&
        nextSet.weightKg !== target.weightKg &&
        nextSet.weightKg !== null;

      if (setTypeChanged || rightWeightEntered) {
        nextSets = nextSets.map((s, i) => {
          if (i === idx || s.pairId !== target.pairId) return s;
          let updated = s;
          if (setTypeChanged) {
            updated = {
              ...updated,
              setType: nextSet.setType,
              ...(nextSet.setType === 'warmup' ? { rpe: WARMUP_DEFAULT_RPE } : {}),
            };
          }
          if (
            rightWeightEntered &&
            updated.side === 'L' &&
            updated.weightKg === null &&
            !updated.completed
          ) {
            updated = { ...updated, weightKg: nextSet.weightKg };
          }
          return updated;
        });
      }
    }

    onUpdate({ ...workoutExercise, sets: nextSets });
  };

  const handleToggleSetComplete = (idx: number, nextCompleted: boolean) => {
    const target = workoutExercise.sets[idx];
    if (!target) return;
    const prevMatch = pairedPrevious[idx];
    const warmupFallbackRpe = target.setType === 'warmup' ? WARMUP_DEFAULT_RPE : null;

    const updatedSet: WorkoutSet = nextCompleted
      ? {
          ...target,
          weightKg: hasWeightCol ? (target.weightKg ?? prevMatch?.weightKg ?? null) : target.weightKg,
          reps: hasRepsCol ? (target.reps ?? prevMatch?.reps ?? null) : target.reps,
          durationSec: hasDurationCol
            ? (target.durationSec ?? prevMatch?.durationSec ?? null)
            : target.durationSec,
          rpe: target.rpe ?? prevMatch?.rpe ?? warmupFallbackRpe,
          completed: true,
          completedAt: new Date().toISOString(),
        }
      : {
          ...target,
          completed: false,
          completedAt: null,
          prFlags: [],
        };

    let nextSets = workoutExercise.sets.map((s, i) => (i === idx ? updatedSet : s));
    if (
      nextCompleted &&
      isUnilateral &&
      updatedSet.pairId &&
      updatedSet.side === 'R' &&
      updatedSet.weightKg !== null
    ) {
      nextSets = nextSets.map((s, i) =>
        i !== idx &&
        s.pairId === updatedSet.pairId &&
        s.side === 'L' &&
        s.weightKg === null &&
        !s.completed
          ? { ...s, weightKg: updatedSet.weightKg }
          : s,
      );
    }
    const nextExercise = { ...workoutExercise, sets: nextSets };
    onUpdate(nextExercise);
    if (nextCompleted && (!isUnilateral || isPairCompleted(nextSets, idx))) {
      onSetCompleted(nextExercise);
    }
  };

  const handleFillHoldDuration = (idx: number, durationSec: number) => {
    const target = workoutExercise.sets[idx];
    if (!target) return;
    handleSetChange(idx, { ...target, durationSec });
  };

  const handleLogHoldDuration = (idx: number, durationSec: number) => {
    const target = workoutExercise.sets[idx];
    if (!target) return;
    const prevMatch = pairedPrevious[idx];
    const warmupFallbackRpe = target.setType === 'warmup' ? WARMUP_DEFAULT_RPE : null;
    const updatedSet: WorkoutSet = {
      ...target,
      weightKg: hasWeightCol ? (target.weightKg ?? prevMatch?.weightKg ?? null) : target.weightKg,
      durationSec,
      rpe: target.rpe ?? prevMatch?.rpe ?? warmupFallbackRpe,
      completed: true,
      completedAt: new Date().toISOString(),
    };
    const nextSets = workoutExercise.sets.map((s, i) => (i === idx ? updatedSet : s));
    const nextExercise = { ...workoutExercise, sets: nextSets };
    onUpdate(nextExercise);
    if (!isUnilateral || isPairCompleted(nextSets, idx)) {
      onSetCompleted(nextExercise);
    }
  };

  const handleAddDropset = (idx: number) => {
    const parentSet = workoutExercise.sets[idx];
    if (!parentSet) return;

    if (isUnilateral) {
      const targetGroup = pairGroups.find((g) => g.indices.includes(idx));
      const insertAt = targetGroup
        ? Math.max(...targetGroup.indices) + 1
        : idx + 1;
      const [rightDrop, leftDrop] = createUnilateralPair({
        setType: 'dropset',
        weightKg: null,
        reps: null,
        durationSec: null,
      });
      const nextSets = [...workoutExercise.sets];
      nextSets.splice(insertAt, 0, rightDrop, leftDrop);
      onUpdate({ ...workoutExercise, sets: nextSets });
      return;
    }

    const dropSet: WorkoutSet = {
      id: generateId(),
      setType: 'dropset',
      weightKg: null,
      reps: null,
      durationSec: null,
      rpe: null,
      completed: false,
      completedAt: null,
      prFlags: [],
    };
    const nextSets = [...workoutExercise.sets];
    nextSets.splice(idx + 1, 0, dropSet);
    onUpdate({ ...workoutExercise, sets: nextSets });
  };

  const handleAddSet = () => {
    let lastWorking: WorkoutSet | undefined;
    for (let i = workoutExercise.sets.length - 1; i >= 0; i -= 1) {
      const s = workoutExercise.sets[i];
      if (s.setType !== 'warmup' && s.setType !== 'dropset') {
        lastWorking = s;
        break;
      }
    }
    if (isUnilateral) {
      const [rightSet, leftSet] = createUnilateralPair({
        setType: 'working',
        weightKg: lastWorking?.weightKg ?? null,
        reps: lastWorking?.reps ?? null,
        durationSec: lastWorking?.durationSec ?? null,
      });
      onUpdate({
        ...workoutExercise,
        sets: [...workoutExercise.sets, rightSet, leftSet],
      });
      return;
    }

    const newSet: WorkoutSet = {
      id: generateId(),
      setType: 'working',
      weightKg: lastWorking?.weightKg ?? null,
      reps: lastWorking?.reps ?? null,
      durationSec: lastWorking?.durationSec ?? null,
      rpe: null,
      completed: false,
      completedAt: null,
      prFlags: [],
    };
    onUpdate({
      ...workoutExercise,
      sets: [...workoutExercise.sets, newSet],
    });
  };

  const handleDeleteSet = (idx: number) => {
    if (isUnilateral) {
      if (pairGroups.length <= 1) return;
      const targetGroup = pairGroups.find((g) => g.indices.includes(idx));
      if (!targetGroup) return;
      const removeSetIndices = new Set(targetGroup.indices);
      onUpdate({
        ...workoutExercise,
        sets: workoutExercise.sets.filter((_, i) => !removeSetIndices.has(i)),
      });
      return;
    }

    if (workoutExercise.sets.length <= 1) return;
    onUpdate({
      ...workoutExercise,
      sets: workoutExercise.sets.filter((_, i) => i !== idx),
    });
  };

  const handleCopyAllPrevious = () => {
    setMenuOpen(false);
    const nextSets = workoutExercise.sets.map((s, idx) => {
      const prev = pairedPrevious[idx];
      if (!prev || s.completed) return s;
      return {
        ...s,
        weightKg: hasWeightCol ? (s.weightKg ?? prev.weightKg) : s.weightKg,
        reps: hasRepsCol ? (s.reps ?? prev.reps) : s.reps,
        durationSec: hasDurationCol ? (s.durationSec ?? prev.durationSec) : s.durationSec,
        rpe: s.rpe ?? prev.rpe,
      };
    });
    onUpdate({ ...workoutExercise, sets: nextSets });
  };

  return (
    <div
      className={`rounded-2xl border border-white/[0.08] bg-[#121217] px-2.5 py-3.5 ${
        supersetMeta ? `border-l-4 ${supersetMeta.style.border}` : ''
      }`}
    >
      {/* Card Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            {supersetMeta && (
              <span
                className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-bold ${supersetMeta.style.badgeBg} ${supersetMeta.style.text}`}
              >
                {supersetMeta.groupLabel}
              </span>
            )}
            <Link
              to={`/exercises/${workoutExercise.exerciseId}`}
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                  e.preventDefault();
                  onOpenExerciseStats(workoutExercise.exerciseId);
                }
              }}
              className="truncate rounded-md text-left text-base font-bold text-[#60A5FA] hover:text-[#93C5FD]"
            >
              {workoutExercise.exerciseNameSnapshot}
            </Link>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <div
            role="group"
            aria-label="Toggle bilateral or unilateral mode"
            className="inline-flex h-8 items-center rounded-lg border border-white/[0.08] bg-[#1B1B24] p-0.5 text-[11px] font-bold"
          >
            <button
              type="button"
              aria-pressed={!isUnilateral}
              onClick={() => handleToggleUnilateral(false)}
              className={`h-full rounded-md px-2 cursor-pointer transition-colors ${
                !isUnilateral ? 'bg-[#3B82F6] text-white' : 'text-[#8E8EA0] hover:text-[#F4F4F7]'
              }`}
            >
              Bi
            </button>
            <button
              type="button"
              aria-pressed={isUnilateral}
              onClick={() => handleToggleUnilateral(true)}
              className={`h-full rounded-md px-2 cursor-pointer transition-colors ${
                isUnilateral ? 'bg-[#38BDF8]/25 text-[#38BDF8]' : 'text-[#8E8EA0] hover:text-[#F4F4F7]'
              }`}
            >
              R/L
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-expanded={menuOpen}
            aria-label={`Options for ${workoutExercise.exerciseNameSnapshot}`}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#8E8EA0] hover:bg-white/[0.07] hover:text-[#F4F4F7] cursor-pointer"
          >
            <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Action Menu */}
      {menuOpen && (
        <div className="mt-2.5 grid grid-cols-2 gap-1.5 rounded-xl border border-white/[0.08] bg-[#1B1B24] p-2">
          <button
            type="button"
            onClick={() => {
              setShowNotes((v) => !v);
              setMenuOpen(false);
            }}
            className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-[#F4F4F7] hover:bg-white/[0.06] cursor-pointer"
          >
            <StickyNote className="h-3.5 w-3.5 text-[#8E8EA0]" aria-hidden="true" />
            {showNotes ? 'Hide Note' : 'Add Note'}
          </button>

          <button
            type="button"
            onClick={handleCopyAllPrevious}
            disabled={previousSets.length === 0}
            className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-[#F4F4F7] hover:bg-white/[0.06] disabled:opacity-40 cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5 text-[#8E8EA0]" aria-hidden="true" />
            Copy Previous
          </button>

          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onOpenExerciseStats(workoutExercise.exerciseId);
            }}
            className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-[#F4F4F7] hover:bg-white/[0.06] cursor-pointer"
          >
            <BarChart2 className="h-3.5 w-3.5 text-[#8E8EA0]" aria-hidden="true" />
            Charts & History
          </button>

          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onReplace();
            }}
            className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-[#F4F4F7] hover:bg-white/[0.06] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5 text-[#8E8EA0]" aria-hidden="true" />
            Replace
          </button>

          {exerciseIndex < totalExercises - 1 && (
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onToggleSupersetWithNext();
              }}
              className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-[#22D3EE] hover:bg-white/[0.06] cursor-pointer"
            >
              {isLinkedWithNext ? (
                <>
                  <Unlink className="h-3.5 w-3.5" aria-hidden="true" />
                  Unlink Superset
                </>
              ) : (
                <>
                  <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Superset Next
                </>
              )}
            </button>
          )}

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={exerciseIndex === 0}
              onClick={() => {
                setMenuOpen(false);
                onMove(-1);
              }}
              className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#121217] py-2 text-xs font-medium text-[#F4F4F7] hover:bg-white/[0.06] disabled:opacity-35 cursor-pointer"
            >
              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
              Up
            </button>
            <button
              type="button"
              disabled={exerciseIndex === totalExercises - 1}
              onClick={() => {
                setMenuOpen(false);
                onMove(1);
              }}
              className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#121217] py-2 text-xs font-medium text-[#F4F4F7] hover:bg-white/[0.06] disabled:opacity-35 cursor-pointer"
            >
              <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
              Down
            </button>
          </div>

          {totalExercises >= 2 && (
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onOpenReorder();
              }}
              className="col-span-2 flex items-center justify-center gap-1.5 rounded-lg bg-[#3B82F6]/15 py-2 text-xs font-semibold text-[#60A5FA] hover:bg-[#3B82F6]/25 cursor-pointer"
            >
              <ArrowUpDown className="h-3.5 w-3.5" aria-hidden="true" />
              Reorder All Exercises
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              setConfirmRemoveOpen(true);
            }}
            className="col-span-2 flex items-center justify-center gap-1.5 rounded-lg bg-[#EF4444]/15 py-2 text-xs font-semibold text-[#F87171] hover:bg-[#EF4444]/25 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Remove Exercise
          </button>
        </div>
      )}

      {/* Exercise Notes */}
      {showNotes && (
        <div className="mt-2.5">
          <input
            type="text"
            name="exerciseNotes"
            autoComplete="off"
            aria-label={`Notes for ${workoutExercise.exerciseNameSnapshot}`}
            value={workoutExercise.notes}
            onChange={(e) => onUpdate({ ...workoutExercise, notes: e.target.value })}
            placeholder="Exercise note (e.g. bench height, grip, tempo)…"
            className="h-9 w-full rounded-xl border border-white/[0.06] bg-[#1B1B24]/70 px-3 text-xs text-[#F4F4F7] placeholder:text-[#555568] focus:border-[#3B82F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
          />
        </div>
      )}

      {/* Hold Stopwatch Timer for Timed Exercises */}
      {hasDurationCol && (
        <HoldStopwatchBar
          sets={workoutExercise.sets}
          keepAwake={keepAwake}
          onFillDuration={handleFillHoldDuration}
          onLogDuration={handleLogHoldDuration}
        />
      )}

      {/* Set Grid Column Headers */}
      <div
        className="mt-3 grid items-center gap-1 px-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#8E8EA0]"
        style={{ gridTemplateColumns }}
      >
        <div className="text-center">SET</div>
        <div>PREVIOUS</div>
        {hasWeightCol && <div className="text-center">{weightHeader}</div>}
        {hasRepsCol && <div className="text-center">REPS</div>}
        {hasDurationCol && <div className="text-center">M:S</div>}
        <div className="text-center">{effortScale.toUpperCase()}</div>
        <div className="text-center">✓</div>
      </div>

      {/* Sets */}
      {isUnilateral ? (
        <div className="space-y-1.5">
          {pairGroups.map((group) => {
            const isDropGroup = group.sets.every((s) => s.setType === 'dropset');
            return (
              <div
                key={group.key}
                className={`space-y-0.5 rounded-xl border p-0.5 ${
                  isDropGroup
                    ? 'ml-3.5 border-[#38BDF8]/30 border-l-2 border-l-[#38BDF8]/70 bg-[#38BDF8]/[0.05]'
                    : 'border-white/[0.06] bg-[#16161F]/70'
                }`}
              >
                {group.indices.map((idx) => {
                  const s = workoutExercise.sets[idx];
                  return (
                    <SetRow
                      key={s.id}
                      set={s}
                      displayLabel={displayLabels[idx]}
                      previousSet={pairedPrevious[idx]}
                      trackingType={trackingType}
                      effortScale={effortScale}
                      priorBaseline={priorBaseline}
                      canDelete={pairGroups.length > 1}
                      isUnilateral
                      indentDropset={false}
                      deleteLabel="Remove Pair"
                      onChange={(next) => handleSetChange(idx, next)}
                      onAddDropset={() => handleAddDropset(idx)}
                      onDelete={() => handleDeleteSet(idx)}
                      onToggleComplete={(nextCompleted) => handleToggleSetComplete(idx, nextCompleted)}
                    />
                  );
                })}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-1">
          {workoutExercise.sets.map((s, idx) => (
            <SetRow
              key={s.id}
              set={s}
              displayLabel={displayLabels[idx]}
              previousSet={pairedPrevious[idx]}
              trackingType={trackingType}
              effortScale={effortScale}
              priorBaseline={priorBaseline}
              canDelete={workoutExercise.sets.length > 1}
              onChange={(next) => handleSetChange(idx, next)}
              onAddDropset={() => handleAddDropset(idx)}
              onDelete={() => handleDeleteSet(idx)}
              onToggleComplete={(nextCompleted) => handleToggleSetComplete(idx, nextCompleted)}
            />
          ))}
        </div>
      )}

      {/* Add Set / Add Pair */}
      <button
        type="button"
        onClick={handleAddSet}
        className="mt-2.5 flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-[#1B1B24]/80 text-xs font-semibold text-[#8E8EA0] hover:bg-[#1B1B24] hover:text-[#F4F4F7] cursor-pointer transition-colors"
      >
        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
        {isUnilateral ? 'Add Pair (R + L)' : 'Add Set'}
      </button>

      <ConfirmDialog
        open={confirmRemoveOpen}
        title="Remove Exercise?"
        description={`${workoutExercise.exerciseNameSnapshot} and its logged sets will be removed from this workout.`}
        confirmLabel="Remove"
        variant="danger"
        onCancel={() => setConfirmRemoveOpen(false)}
        onConfirm={() => {
          setConfirmRemoveOpen(false);
          onRemove();
        }}
      />
    </div>
  );
}
