import { Check, CornerDownRight, Plus, Trash2, TrendingUp, Trophy } from 'lucide-react';
import { useState } from 'react';
import { DurationInput } from '../../components/ui/DurationInput';
import { EffortPickerSheet } from '../../components/ui/EffortPickerSheet';
import { NumericInput } from '../../components/ui/NumericInput';
import { formatEffortValue, WARMUP_DEFAULT_RPE } from '../../domain/effort';
import { formatDecimal } from '../../domain/numbers';
import { didBeatPreviousSet, formatPreviousSetText } from '../../domain/previousPairing';
import { evaluateSetPRsAgainstBaseline, type ExerciseBaseline } from '../../domain/prEngine';
import type { EffortScale, SetType, TrackingType, WorkoutSet } from '../../domain/types';

interface SetRowProps {
  set: WorkoutSet;
  displayLabel: string;
  previousSet: WorkoutSet | null;
  trackingType: TrackingType;
  effortScale: EffortScale;
  priorBaseline: ExerciseBaseline;
  canDelete: boolean;
  isUnilateral?: boolean;
  indentDropset?: boolean;
  deleteLabel?: string;
  onChange: (updated: WorkoutSet) => void;
  onAddDropset: () => void;
  onDelete: () => void;
  onToggleComplete: (nextCompleted: boolean) => void;
}

const SET_TYPE_STYLES: Record<SetType, string> = {
  warmup: 'bg-[#F59E0B]/15 text-[#FBBF24] border-[#F59E0B]/30',
  working: 'bg-[#1B1B24] text-[#F4F4F7] border-white/[0.08]',
  dropset: 'bg-[#38BDF8]/15 text-[#38BDF8] border-[#38BDF8]/30',
  failure: 'bg-[#EF4444]/15 text-[#F87171] border-[#EF4444]/30',
};

export function SetRow({
  set,
  displayLabel,
  previousSet,
  trackingType,
  effortScale,
  priorBaseline,
  canDelete,
  isUnilateral = false,
  indentDropset = true,
  deleteLabel,
  onChange,
  onAddDropset,
  onDelete,
  onToggleComplete,
}: SetRowProps) {
  const [typeMenuOpen, setTypeMenuOpen] = useState(false);
  const [effortPickerOpen, setEffortPickerOpen] = useState(false);

  const hasWeightCol =
    trackingType === 'weight_reps' ||
    trackingType === 'weighted_bodyweight' ||
    trackingType === 'assisted_bodyweight' ||
    trackingType === 'weighted_duration';

  const hasRepsCol =
    trackingType === 'weight_reps' ||
    trackingType === 'bodyweight_reps' ||
    trackingType === 'weighted_bodyweight' ||
    trackingType === 'assisted_bodyweight';

  const hasDurationCol = trackingType === 'duration' || trackingType === 'weighted_duration';

  const prevText = formatPreviousSetText(previousSet, trackingType, effortScale);

  const weightPlaceholder =
    previousSet?.weightKg !== null && previousSet?.weightKg !== undefined
      ? formatDecimal(previousSet.weightKg)
      : '0';
  const repsPlaceholder =
    previousSet?.reps !== null && previousSet?.reps !== undefined ? String(previousSet.reps) : '0';

  const effortDisplay =
    set.rpe !== null ? formatEffortValue(set.rpe, effortScale) : '';
  const effortPlaceholder =
    previousSet?.rpe !== null && previousSet?.rpe !== undefined
      ? formatEffortValue(previousSet.rpe, effortScale)
      : '—';

  const handleCopyPrevious = () => {
    if (!previousSet) return;
    onChange({
      ...set,
      weightKg: hasWeightCol ? previousSet.weightKg : set.weightKg,
      reps: hasRepsCol ? previousSet.reps : set.reps,
      durationSec: hasDurationCol ? previousSet.durationSec : set.durationSec,
      rpe: previousSet.rpe ?? set.rpe,
    });
  };

  const handleCheckTap = () => {
    const nextCompleted = !set.completed;
    if (nextCompleted) {
      const defaultRpe = set.setType === 'warmup' ? WARMUP_DEFAULT_RPE : null;
      if (previousSet || (set.setType === 'warmup' && set.rpe === null)) {
        const filled: WorkoutSet = {
          ...set,
          weightKg: hasWeightCol ? (set.weightKg ?? previousSet?.weightKg ?? null) : set.weightKg,
          reps: hasRepsCol ? (set.reps ?? previousSet?.reps ?? null) : set.reps,
          durationSec: hasDurationCol
            ? (set.durationSec ?? previousSet?.durationSec ?? null)
            : set.durationSec,
          rpe: set.rpe ?? previousSet?.rpe ?? defaultRpe,
          completed: true,
          completedAt: new Date().toISOString(),
        };
        onChange(filled);
        onToggleComplete(true);
        return;
      }
    }

    onToggleComplete(nextCompleted);
  };

  // Live PR check without mutating priorBaseline
  const livePRFlags =
    set.completed && set.setType !== 'warmup' && priorBaseline.hasPriorHistory
      ? evaluateSetPRsAgainstBaseline(set, trackingType, { ...priorBaseline })
      : [];
  const beatPrevious = didBeatPreviousSet(set, previousSet, trackingType);

  const setBadgeStyle =
    set.setType === 'working' && set.side === 'R'
      ? 'bg-[#3B82F6]/15 text-[#60A5FA] border-[#3B82F6]/35'
      : set.setType === 'working' && set.side === 'L'
        ? 'bg-[#38BDF8]/15 text-[#38BDF8] border-[#38BDF8]/35'
        : SET_TYPE_STYLES[set.setType];

  const isDropset = set.setType === 'dropset';
  const badgeColWidth = isUnilateral ? '36px' : '30px';

  return (
    <div
      className={`space-y-1.5 ${
        isDropset && indentDropset ? 'ml-3.5 border-l-2 border-[#38BDF8]/45 pl-1.5' : ''
      }`}
    >
      <div
        className={`grid items-center gap-1 rounded-xl px-1 py-1 transition-colors ${
          set.completed
            ? 'bg-[#10B981]/12'
            : isDropset
              ? 'bg-[#38BDF8]/[0.05]'
              : 'bg-transparent'
        }`}
        style={{
          gridTemplateColumns:
            hasWeightCol && hasRepsCol
              ? `${badgeColWidth} minmax(0,1fr) 58px 48px 40px 44px`
              : hasWeightCol && hasDurationCol
                ? `${badgeColWidth} minmax(0,1fr) 52px 78px 38px 44px`
                : hasDurationCol
                  ? `${badgeColWidth} minmax(0,1fr) 80px 42px 44px`
                  : `${badgeColWidth} minmax(0,1fr) 62px 44px 44px`,
        }}
      >
        {/* Set type badge */}
        <button
          type="button"
          onClick={() => setTypeMenuOpen((v) => !v)}
          aria-label={`Set ${displayLabel} options`}
          className={`flex h-9 ${
            isUnilateral ? 'w-[36px]' : 'w-[30px]'
          } items-center justify-center gap-0.5 rounded-lg border text-xs font-bold tabular-nums cursor-pointer ${setBadgeStyle}`}
        >
          {isDropset && !isUnilateral && <CornerDownRight className="h-2.5 w-2.5 shrink-0 opacity-80" />}
          <span>{displayLabel}</span>
        </button>

        {/* Previous paired performance (tap to copy) */}
        <button
          type="button"
          onClick={handleCopyPrevious}
          disabled={!previousSet}
          title={previousSet ? 'Tap to copy previous values' : undefined}
          className={`flex min-h-[36px] flex-col items-start justify-center rounded-lg px-1 text-left leading-tight tabular-nums ${
            previousSet
              ? 'text-[11px] font-medium text-[#8E8EA0] hover:bg-white/[0.05] hover:text-[#F4F4F7] cursor-pointer'
              : 'text-[11px] text-[#555568]'
          }`}
        >
          <span className="break-words">{prevText}</span>
          {set.completed && (livePRFlags.length > 0 || beatPrevious) && (
            <span className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-bold">
              {livePRFlags.length > 0 ? (
                <span className="inline-flex items-center gap-0.5 text-[#F59E0B]">
                  <Trophy className="h-2.5 w-2.5" />
                  PR
                </span>
              ) : (
                <span className="inline-flex items-center gap-0.5 text-[#10B981]">
                  <TrendingUp className="h-2.5 w-2.5" />
                </span>
              )}
            </span>
          )}
        </button>

        {/* Weight / Added / Assisted input */}
        {hasWeightCol && (
          <NumericInput
            mode="decimal"
            value={set.weightKg}
            placeholder={weightPlaceholder}
            prefix={
              trackingType === 'weighted_bodyweight' || trackingType === 'weighted_duration'
                ? '+'
                : trackingType === 'assisted_bodyweight'
                  ? '-'
                  : undefined
            }
            min={0}
            ariaLabel={`Set ${displayLabel} weight`}
            onCommit={(next) => onChange({ ...set, weightKg: next })}
          />
        )}

        {/* Reps input */}
        {hasRepsCol && (
          <NumericInput
            mode="integer"
            value={set.reps}
            placeholder={repsPlaceholder}
            min={0}
            ariaLabel={`Set ${displayLabel} reps`}
            onCommit={(next) => onChange({ ...set, reps: next })}
          />
        )}

        {/* Duration MM:SS input */}
        {hasDurationCol && (
          <DurationInput
            value={set.durationSec}
            placeholderSec={previousSet?.durationSec ?? null}
            ariaLabel={`Set ${displayLabel} duration`}
            onCommit={(next) => onChange({ ...set, durationSec: next })}
          />
        )}

        {/* RPE / RIR modal picker trigger button (no keyboard / no iOS zoom) */}
        <button
          type="button"
          onClick={() => setEffortPickerOpen(true)}
          aria-label={`Set ${displayLabel} ${effortScale.toUpperCase()}`}
          className={`flex h-10 w-full items-center justify-center rounded-lg border text-xs font-bold tabular-nums transition-colors cursor-pointer ${
            effortDisplay
              ? 'border-white/[0.12] bg-[#1B1B24] text-[#F4F4F7] hover:border-[#3B82F6]'
              : 'border-white/[0.06] bg-[#1B1B24]/90 text-[#555568] hover:border-white/[0.14]'
          }`}
        >
          {effortDisplay || effortPlaceholder}
        </button>

        {/* Check-off button (>=44x44px touch target) */}
        <button
          type="button"
          onClick={handleCheckTap}
          aria-label={set.completed ? `Uncheck set ${displayLabel}` : `Complete set ${displayLabel}`}
          className={`flex h-11 w-11 items-center justify-center rounded-xl border transition-all cursor-pointer ${
            set.completed
              ? 'border-[#10B981] bg-[#10B981] text-[#052E1C] shadow-xs'
              : 'border-white/[0.1] bg-[#1B1B24] text-[#8E8EA0] hover:border-white/25 hover:text-[#F4F4F7]'
          }`}
        >
          <Check className="h-5 w-5 stroke-[2.75]" />
        </button>
      </div>

      {/* Inline set type & dropset action bar (Failure removed) */}
      {typeMenuOpen && (
        <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-xl border border-white/[0.08] bg-[#1B1B24] px-2.5 py-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                onChange({ ...set, setType: 'warmup', rpe: WARMUP_DEFAULT_RPE });
                setTypeMenuOpen(false);
              }}
              className={`rounded-lg px-2 py-1 text-[11px] font-semibold cursor-pointer text-[#FBBF24] ${
                set.setType === 'warmup' ? 'bg-[#3B82F6]/20 ring-1 ring-[#3B82F6]' : 'bg-[#121217]'
              }`}
            >
              Warm-up (W)
            </button>

            <button
              type="button"
              onClick={() => {
                onChange({ ...set, setType: 'working' });
                setTypeMenuOpen(false);
              }}
              className={`rounded-lg px-2 py-1 text-[11px] font-semibold cursor-pointer text-[#F4F4F7] ${
                set.setType === 'working' ? 'bg-[#3B82F6]/20 ring-1 ring-[#3B82F6]' : 'bg-[#121217]'
              }`}
            >
              Working
            </button>

            <button
              type="button"
              onClick={() => {
                setTypeMenuOpen(false);
                onAddDropset();
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-[#38BDF8]/15 px-2 py-1 text-[11px] font-semibold text-[#38BDF8] hover:bg-[#38BDF8]/25 cursor-pointer"
            >
              <Plus className="h-3 w-3" />
              Dropset (D)
            </button>
          </div>

          {canDelete && (
            <button
              type="button"
              onClick={() => {
                setTypeMenuOpen(false);
                onDelete();
              }}
              aria-label={deleteLabel ?? 'Delete set'}
              className="flex h-8 items-center gap-1 rounded-lg bg-[#EF4444]/15 px-2.5 text-[11px] font-semibold text-[#F87171] cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {deleteLabel ?? 'Remove'}
            </button>
          )}
        </div>
      )}

      {/* Effort Picker Modal */}
      <EffortPickerSheet
        open={effortPickerOpen}
        onClose={() => setEffortPickerOpen(false)}
        effortScale={effortScale}
        valueRpe={set.rpe}
        setLabel={displayLabel}
        onSelect={(nextRpe) => onChange({ ...set, rpe: nextRpe })}
      />
    </div>
  );
}
