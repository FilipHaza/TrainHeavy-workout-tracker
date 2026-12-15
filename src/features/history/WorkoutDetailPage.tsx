import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, BookmarkPlus, Check, Pencil, Trash2, Trophy, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { DurationInput } from '../../components/ui/DurationInput';
import { EffortPickerSheet } from '../../components/ui/EffortPickerSheet';
import { MuscleBodyMap } from '../../components/ui/MuscleBodyMap';
import { NumericInput } from '../../components/ui/NumericInput';
import { db } from '../../data/db';
import { settingsRepo } from '../../data/repositories/settingsRepo';
import { templateRepo } from '../../data/repositories/templateRepo';
import { workoutRepo, workoutToTemplateExercises } from '../../data/repositories/workoutRepo';
import { formatFullDateTime } from '../../domain/dates';
import { formatEffortValue } from '../../domain/effort';
import { calculateWorkoutTotalVolume, formatSetSummary as formatWorkoutSetSummary } from '../../domain/metrics';
import { computeWorkoutMuscles } from '../../domain/muscles';
import { formatDecimal, formatDuration } from '../../domain/numbers';
import { getSetDisplayLabel } from '../../domain/previousPairing';
import type { Workout, WorkoutSet } from '../../domain/types';
import { computeSupersetMeta } from '../../lib/supersets';
import { useAppUiStore } from '../../stores/useAppUiStore';

export function WorkoutDetailPage() {
  const { workoutId } = useParams();
  const navigate = useNavigate();
  const pushToast = useAppUiStore((s) => s.pushToast);

  const workout = useLiveQuery(async () => {
    if (!workoutId) return undefined;
    return workoutRepo.getById(workoutId);
  }, [workoutId]);

  const settings = useLiveQuery(async () => settingsRepo.get(), []);
  const exercisesMap = useLiveQuery(async () => {
    const all = await db.exercises.toArray();
    return new Map(all.map((e) => [e.id, e]));
  }, []);

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Workout | null>(null);
  const [effortTarget, setEffortTarget] = useState<{ exIdx: number; sIdx: number } | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editing) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [editing]);

  const activeData = editing && draft ? draft : workout;

  const muscleBreakdown = useMemo(() => {
    if (!workout || !exercisesMap) return null;
    return computeWorkoutMuscles(workout, exercisesMap);
  }, [workout, exercisesMap]);

  const supersetMeta = useMemo(
    () => (activeData ? computeSupersetMeta(activeData.exercises) : new Map()),
    [activeData],
  );
  const totalVolume = useMemo(
    () => (activeData ? calculateWorkoutTotalVolume(activeData) : 0),
    [activeData],
  );

  const updateDraftSet = (exIdx: number, sIdx: number, patch: Partial<WorkoutSet>) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        exercises: prev.exercises.map((item, i) =>
          i === exIdx
            ? {
                ...item,
                sets: item.sets.map((setItem, j) => (j === sIdx ? { ...setItem, ...patch } : setItem)),
              }
            : item,
        ),
      };
    });
  };

  if (!workout || !activeData) {
    return (
      <div className="space-y-4">
        <Link
          to="/history"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#8E8EA0] hover:text-[#F4F4F7]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to History
        </Link>
        <div className="rounded-2xl border border-white/[0.08] bg-[#121217] p-6 text-center text-sm text-[#8E8EA0]">
          Workout not found.
        </div>
      </div>
    );
  }

  const effortScale = settings?.effortScale ?? 'rpe';

  const handleSaveEdit = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      await workoutRepo.updateCompletedWorkout(draft);
      setEditing(false);
      pushToast('Workout updated & PRs recalculated', 'success');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAsTemplate = async () => {
    await templateRepo.create({
      name: workout.name,
      notes: workout.notes,
      exercises: workoutToTemplateExercises(workout),
    });
    pushToast(`Saved “${workout.name}” as template`, 'success');
  };

  const handleDelete = async () => {
    await workoutRepo.softDeleteWorkout(workout.id);
    setDeleteOpen(false);
    pushToast('Workout deleted', 'info');
    navigate('/history');
  };

  const formatSetSummary = (exIdx: number, sIdx: number): string => {
    const ex = activeData.exercises[exIdx];
    const s = ex.sets[sIdx];
    return formatWorkoutSetSummary(s, ex.trackingTypeSnapshot, effortScale);
  };

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <Link
          to="/history"
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#121217] px-3 text-xs font-semibold text-[#C4C4D0] border border-white/[0.08] hover:bg-[#1B1B24] hover:text-[#F4F4F7]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          History
        </Link>

        {!editing ? (
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" onClick={handleSaveAsTemplate}>
              <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
              Save Template
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setDraft(structuredClone(workout));
                setEditing(true);
              }}
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Edit
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => setEditing(false)}>
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Cancel
            </Button>
            <Button size="sm" variant="success" onClick={handleSaveEdit} disabled={saving}>
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              {saving ? 'Saving…' : 'Save'}
            </Button>
          </div>
        )}
      </div>

      {/* Header Info */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#121217] p-4 space-y-2">
        {editing && draft ? (
          <>
            <input
              type="text"
              name="workoutName"
              autoComplete="off"
              aria-label="Workout name"
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              className="w-full rounded-xl border border-white/[0.08] bg-[#1B1B24] px-3 py-2 text-lg font-bold text-[#F4F4F7] focus:border-[#3B82F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
            />
            <textarea
              name="workoutNotes"
              autoComplete="off"
              aria-label="Workout notes"
              value={draft.notes}
              onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
              rows={2}
              placeholder="Workout notes…"
              className="w-full rounded-xl border border-white/[0.08] bg-[#1B1B24] p-2.5 text-xs text-[#F4F4F7] placeholder:text-[#555568] focus:border-[#3B82F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
            />
          </>
        ) : (
          <>
            <h1 className="text-balance break-words text-xl font-extrabold text-[#F4F4F7]">{workout.name}</h1>
            <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums text-[#8E8EA0]">
              <span>{formatFullDateTime(workout.startedAt)}</span>
              <span>·</span>
              <span>{formatDuration(workout.durationSec)}</span>
              {totalVolume > 0 && (
                <>
                  <span>·</span>
                  <span className="font-semibold text-[#60A5FA]">{formatDecimal(totalVolume)} kg volume</span>
                </>
              )}
            </div>
            {workout.notes && (
              <p className="pt-1 text-xs leading-relaxed text-[#C4C4D0]">{workout.notes}</p>
            )}
          </>
        )}
      </div>

      {/* Muscles Worked Map */}
      {!editing && muscleBreakdown && muscleBreakdown.muscleTags.length > 0 && (
        <MuscleBodyMap
          primary={muscleBreakdown.primary}
          secondary={muscleBreakdown.secondary}
          intensityByMuscle={muscleBreakdown.intensityByMuscle}
          muscleTags={muscleBreakdown.muscleTags}
          title="Muscles Worked"
        />
      )}

      {/* Exercise Breakdown */}
      <div className="space-y-3">
        {activeData.exercises.map((ex, exIdx) => {
          const ss = supersetMeta.get(exIdx);
          const tt = ex.trackingTypeSnapshot;
          const hasWeight =
            tt === 'weight_reps' ||
            tt === 'weighted_bodyweight' ||
            tt === 'assisted_bodyweight' ||
            tt === 'weighted_duration';
          const hasReps =
            tt === 'weight_reps' ||
            tt === 'bodyweight_reps' ||
            tt === 'weighted_bodyweight' ||
            tt === 'assisted_bodyweight';
          const hasDur = tt === 'duration' || tt === 'weighted_duration';

          return (
            <div
              key={ex.id}
              className={`rounded-2xl border border-white/[0.08] bg-[#121217] p-4 ${
                ss ? `border-l-4 ${ss.style.border}` : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {ss && (
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${ss.style.badgeBg} ${ss.style.text}`}
                    >
                      {ss.groupLabel}
                    </span>
                  )}
                  <Link
                    to={`/exercises/${ex.exerciseId}`}
                    className="truncate text-left text-base font-bold text-[#60A5FA] hover:underline"
                  >
                    {ex.exerciseNameSnapshot}
                  </Link>
                  {ex.isUnilateral && <Badge tone="cyan">R/L</Badge>}
                </div>
              </div>

              {ex.notes && !editing && (
                <p className="mt-1 text-xs text-[#8E8EA0]">{ex.notes}</p>
              )}

              <div className="mt-3 space-y-2">
                {ex.sets.map((s, sIdx) => {
                  const label = getSetDisplayLabel(ex.sets, sIdx);
                  const isDropset = s.setType === 'dropset';
                  const sideTint =
                    s.setType === 'working' && s.side === 'R'
                      ? 'bg-[#3B82F6]/15 text-[#60A5FA]'
                      : s.setType === 'working' && s.side === 'L'
                        ? 'bg-[#38BDF8]/15 text-[#38BDF8]'
                        : isDropset
                          ? 'bg-[#38BDF8]/15 text-[#38BDF8]'
                          : 'bg-[#121217] text-[#C4C4D0]';
                  if (!editing || !draft) {
                    return (
                      <div
                        key={s.id}
                        className={`flex items-center justify-between gap-2 rounded-xl bg-[#1B1B24]/60 px-3 py-2 text-xs tabular-nums ${
                          isDropset ? 'ml-4 border-l-2 border-[#38BDF8]/45' : ''
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`inline-flex h-6 min-w-[28px] items-center justify-center rounded-md px-1.5 text-[11px] font-bold ${sideTint}`}
                          >
                            {label}
                          </span>
                          <span className="font-semibold text-[#F4F4F7]">
                            {formatSetSummary(exIdx, sIdx)}
                          </span>
                        </div>
                        {s.prFlags.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {s.prFlags.map((flag) => (
                              <Badge key={flag} tone="amber">
                                <Trophy className="h-2.5 w-2.5" />
                                {flag.toUpperCase()}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  }

                  // Edit mode
                  const effortDisplay = s.rpe !== null ? formatEffortValue(s.rpe, effortScale) : '';

                  return (
                    <div
                      key={s.id}
                      className={`flex items-center gap-2 rounded-xl bg-[#1B1B24]/70 p-2 ${
                        isDropset ? 'ml-4 border-l-2 border-[#38BDF8]/45' : ''
                      }`}
                    >
                      <span
                        className={`inline-flex h-8 min-w-[28px] shrink-0 items-center justify-center rounded-lg px-1.5 text-xs font-bold ${sideTint}`}
                      >
                        {label}
                      </span>
                      {hasWeight && (
                        <NumericInput
                          mode="decimal"
                          value={s.weightKg}
                          ariaLabel={`Set ${label} weight`}
                          prefix={
                            tt === 'assisted_bodyweight'
                              ? '-'
                              : tt === 'weighted_bodyweight' || tt === 'weighted_duration'
                                ? '+'
                                : undefined
                          }
                          onCommit={(val) => updateDraftSet(exIdx, sIdx, { weightKg: val })}
                          className="flex-1"
                        />
                      )}
                      {hasReps && (
                        <NumericInput
                          mode="integer"
                          value={s.reps}
                          ariaLabel={`Set ${label} reps`}
                          onCommit={(val) => updateDraftSet(exIdx, sIdx, { reps: val })}
                          className="flex-1"
                        />
                      )}
                      {hasDur && (
                        <DurationInput
                          value={s.durationSec}
                          ariaLabel="Set duration"
                          onCommit={(val) => updateDraftSet(exIdx, sIdx, { durationSec: val })}
                          className="flex-1"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => setEffortTarget({ exIdx, sIdx })}
                        aria-label={`Edit set ${label} ${effortScale.toUpperCase()}`}
                        className={`flex h-10 w-14 shrink-0 items-center justify-center rounded-lg border text-xs font-bold tabular-nums hover:border-white/25 cursor-pointer ${
                          effortDisplay
                            ? 'border-white/[0.12] bg-[#121217] text-[#F4F4F7]'
                            : 'border-white/[0.06] bg-[#121217]/80 text-[#555568]'
                        }`}
                      >
                        {effortDisplay || effortScale.toUpperCase()}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {!editing && (
        <div className="pt-2">
          <Button variant="danger" className="w-full" onClick={() => setDeleteOpen(true)}>
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Delete Workout
          </Button>
        </div>
      )}

      {draft && effortTarget && (
        <EffortPickerSheet
          open={Boolean(effortTarget)}
          onClose={() => setEffortTarget(null)}
          effortScale={effortScale}
          valueRpe={draft.exercises[effortTarget.exIdx]?.sets[effortTarget.sIdx]?.rpe ?? null}
          setLabel={getSetDisplayLabel(
            draft.exercises[effortTarget.exIdx]?.sets ?? [],
            effortTarget.sIdx,
          )}
          onSelect={(nextRpe) => {
            updateDraftSet(effortTarget.exIdx, effortTarget.sIdx, { rpe: nextRpe });
          }}
        />
      )}

      <ConfirmDialog
        open={deleteOpen}
        title="Delete Workout?"
        description="This workout will be removed from History and all Personal Records will be recalculated."
        confirmLabel="Delete"
        onConfirm={handleDelete}
        onCancel={() => setDeleteOpen(false)}
      />
    </div>
  );
}
