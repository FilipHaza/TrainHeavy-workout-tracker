import type { EffortScale, TrackingType, WorkoutSet } from './types';
import { formatEffortBadge } from './effort';
import { formatDecimal, formatDuration } from './numbers';

/**
 * Pairs current workout sets against previous workout sets:
 * - Warmup sets pair with previous warmup sets by warmup ordinal (0, 1, ...).
 * - Non-warmup sets ('working', 'dropset', 'failure') pair with previous non-warmup sets
 *   by non-warmup ordinal (0, 1, ...), completely independent of warmup count!
 */
export function pairSetsWithPrevious(
  currentSets: WorkoutSet[],
  previousSets: WorkoutSet[],
): Array<WorkoutSet | null> {
  const prevWarmups = previousSets.filter((s) => s.setType === 'warmup');
  const prevWorkings = previousSets.filter((s) => s.setType !== 'warmup');

  let warmupIdx = 0;
  let workingIdx = 0;

  return currentSets.map((set) => {
    if (set.setType === 'warmup') {
      const matched = prevWarmups[warmupIdx] ?? null;
      warmupIdx += 1;
      return matched;
    }
    const matched = prevWorkings[workingIdx] ?? null;
    workingIdx += 1;
    return matched;
  });
}

/**
 * Returns the 1-based display number for non-warmup sets (1, 2, 3...) regardless of warmup sets.
 */
export function getSetDisplayLabel(sets: WorkoutSet[], index: number): string {
  const target = sets[index];
  if (!target) return '';
  if (target.setType === 'warmup') return 'W';
  if (target.setType === 'dropset') return 'D';
  if (target.setType === 'failure') return 'F';

  let workingCount = 0;
  for (let i = 0; i <= index; i += 1) {
    if (sets[i]?.setType !== 'warmup') {
      workingCount += 1;
    }
  }
  return String(workingCount);
}

export function formatPreviousSetText(
  prev: WorkoutSet | null,
  trackingType: TrackingType,
  effortScale: EffortScale,
): string {
  if (!prev) return '—';
  const effort = prev.rpe !== null ? ` ${formatEffortBadge(prev.rpe, effortScale)}` : '';

  switch (trackingType) {
    case 'weight_reps': {
      const w = prev.weightKg !== null ? formatDecimal(prev.weightKg) : '0';
      const r = prev.reps !== null ? String(prev.reps) : '0';
      return `${w}×${r}${effort}`;
    }
    case 'weighted_bodyweight': {
      const w = prev.weightKg !== null && prev.weightKg > 0 ? `+${formatDecimal(prev.weightKg)}` : 'BW';
      const r = prev.reps !== null ? String(prev.reps) : '0';
      return `${w}×${r}${effort}`;
    }
    case 'assisted_bodyweight': {
      const w = prev.weightKg !== null && prev.weightKg > 0 ? `-${formatDecimal(prev.weightKg)}` : 'BW';
      const r = prev.reps !== null ? String(prev.reps) : '0';
      return `${w}×${r}${effort}`;
    }
    case 'bodyweight_reps': {
      const r = prev.reps !== null ? String(prev.reps) : '0';
      return `BW×${r}${effort}`;
    }
    case 'duration': {
      return `${formatDuration(prev.durationSec)}${effort}`;
    }
    case 'weighted_duration': {
      const w = prev.weightKg !== null && prev.weightKg > 0 ? `+${formatDecimal(prev.weightKg)} ` : '';
      return `${w}${formatDuration(prev.durationSec)}${effort}`;
    }
  }
}

export function didBeatPreviousSet(
  current: WorkoutSet,
  previous: WorkoutSet | null,
  trackingType: TrackingType,
): boolean {
  if (!current.completed || current.setType === 'warmup' || !previous) {
    return false;
  }

  switch (trackingType) {
    case 'weight_reps': {
      const cw = current.weightKg ?? 0;
      const cr = current.reps ?? 0;
      const pw = previous.weightKg ?? 0;
      const pr = previous.reps ?? 0;
      if (cw <= 0 || cr <= 0) return false;
      return (cw > pw && cr >= pr) || (cw >= pw && cr > pr);
    }
    case 'weighted_bodyweight': {
      const cw = current.weightKg ?? 0;
      const cr = current.reps ?? 0;
      const pw = previous.weightKg ?? 0;
      const pr = previous.reps ?? 0;
      if (cr <= 0) return false;
      return (cw > pw && cr >= pr) || (cw >= pw && cr > pr);
    }
    case 'assisted_bodyweight': {
      // Lower assistance weight means stronger!
      const cw = current.weightKg ?? 0;
      const cr = current.reps ?? 0;
      const pw = previous.weightKg ?? 0;
      const pr = previous.reps ?? 0;
      if (cr <= 0) return false;
      return (cw < pw && cr >= pr) || (cw <= pw && cr > pr);
    }
    case 'bodyweight_reps': {
      return (current.reps ?? 0) > (previous.reps ?? 0);
    }
    case 'duration': {
      return (current.durationSec ?? 0) > (previous.durationSec ?? 0);
    }
    case 'weighted_duration': {
      const cw = current.weightKg ?? 0;
      const cd = current.durationSec ?? 0;
      const pw = previous.weightKg ?? 0;
      const pd = previous.durationSec ?? 0;
      return (cw > pw && cd >= pd) || (cw >= pw && cd > pd);
    }
  }
}
