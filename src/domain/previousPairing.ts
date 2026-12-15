import type { EffortScale, TrackingType, WorkoutSet } from './types';
import { formatEffortBadge } from './effort';
import { formatDecimal, formatDuration } from './numbers';
import { groupUnilateralSets } from './unilateral';

/**
 * Pairs current workout sets against previous workout sets:
 * - Warmup sets pair with previous warmup sets by warmup ordinal (0, 1, ...).
 * - Dropsets pair with previous dropsets by dropset ordinal (0, 1, ...), so inserting
 *   indented drop sets never shifts working-set comparison.
 * - Working sets (including legacy 'failure') pair with previous working sets by ordinal.
 * - Supports unilateral R/L pairs (matching R->R and L->L), plus bilateral <-> unilateral fallback.
 */
export function pairSetsWithPrevious(
  currentSets: WorkoutSet[],
  previousSets: WorkoutSet[],
): Array<WorkoutSet | null> {
  const hasCurrentSide = currentSets.some((s) => s.side === 'R' || s.side === 'L');
  const hasPrevSide = previousSets.some((s) => s.side === 'R' || s.side === 'L');

  const isWorking = (s: WorkoutSet) => s.setType !== 'warmup' && s.setType !== 'dropset';

  if (!hasCurrentSide && !hasPrevSide) {
    const prevWarmups: WorkoutSet[] = [];
    const prevDropsets: WorkoutSet[] = [];
    const prevWorkings: WorkoutSet[] = [];
    for (const s of previousSets) {
      if (s.setType === 'warmup') prevWarmups.push(s);
      else if (s.setType === 'dropset') prevDropsets.push(s);
      else prevWorkings.push(s);
    }

    let warmupIdx = 0;
    let dropsetIdx = 0;
    let workingIdx = 0;

    return currentSets.map((set) => {
      if (set.setType === 'warmup') {
        return prevWarmups[warmupIdx++] ?? null;
      }
      if (set.setType === 'dropset') {
        return prevDropsets[dropsetIdx++] ?? null;
      }
      return prevWorkings[workingIdx++] ?? null;
    });
  }

  if (hasCurrentSide && hasPrevSide) {
    const prevWarmupR: WorkoutSet[] = [];
    const prevWarmupL: WorkoutSet[] = [];
    const prevDropR: WorkoutSet[] = [];
    const prevDropL: WorkoutSet[] = [];
    const prevWorkR: WorkoutSet[] = [];
    const prevWorkL: WorkoutSet[] = [];
    for (const s of previousSets) {
      if (s.side === 'R') {
        if (s.setType === 'warmup') prevWarmupR.push(s);
        else if (s.setType === 'dropset') prevDropR.push(s);
        else prevWorkR.push(s);
      } else if (s.side === 'L') {
        if (s.setType === 'warmup') prevWarmupL.push(s);
        else if (s.setType === 'dropset') prevDropL.push(s);
        else prevWorkL.push(s);
      }
    }

    let warmupRIdx = 0;
    let warmupLIdx = 0;
    let dropRIdx = 0;
    let dropLIdx = 0;
    let workRIdx = 0;
    let workLIdx = 0;

    return currentSets.map((set) => {
      const isLeft = set.side === 'L';
      if (set.setType === 'warmup') {
        return isLeft ? (prevWarmupL[warmupLIdx++] ?? null) : (prevWarmupR[warmupRIdx++] ?? null);
      }
      if (set.setType === 'dropset') {
        return isLeft ? (prevDropL[dropLIdx++] ?? null) : (prevDropR[dropRIdx++] ?? null);
      }
      return isLeft ? (prevWorkL[workLIdx++] ?? null) : (prevWorkR[workRIdx++] ?? null);
    });
  }

  if (hasCurrentSide && !hasPrevSide) {
    const prevWarmups: WorkoutSet[] = [];
    const prevDropsets: WorkoutSet[] = [];
    const prevWorkings: WorkoutSet[] = [];
    for (const s of previousSets) {
      if (s.setType === 'warmup') prevWarmups.push(s);
      else if (s.setType === 'dropset') prevDropsets.push(s);
      else prevWorkings.push(s);
    }
    const groups = groupUnilateralSets(currentSets);
    const result: Array<WorkoutSet | null> = new Array(currentSets.length).fill(null);

    let warmupGroupIdx = 0;
    let dropGroupIdx = 0;
    let workingGroupIdx = 0;

    for (const g of groups) {
      const isWarmupGroup = g.sets.every((s) => s.setType === 'warmup');
      const isDropGroup = g.sets.every((s) => s.setType === 'dropset');
      const matched = isWarmupGroup
        ? (prevWarmups[warmupGroupIdx++] ?? null)
        : isDropGroup
          ? (prevDropsets[dropGroupIdx++] ?? null)
          : (prevWorkings[workingGroupIdx++] ?? null);
      for (const idx of g.indices) {
        result[idx] = matched;
      }
    }
    return result;
  }

  // !hasCurrentSide && hasPrevSide: collapse previous R/L pairs (preferring R)
  const prevWarmupPairs = groupUnilateralSets(
    previousSets.filter((s) => s.setType === 'warmup'),
  ).map((g) => g.sets.find((s) => s.side === 'R') ?? g.sets[0]);
  const prevDropPairs = groupUnilateralSets(
    previousSets.filter((s) => s.setType === 'dropset'),
  ).map((g) => g.sets.find((s) => s.side === 'R') ?? g.sets[0]);
  const prevWorkingPairs = groupUnilateralSets(previousSets.filter(isWorking)).map(
    (g) => g.sets.find((s) => s.side === 'R') ?? g.sets[0],
  );

  let warmupIdx = 0;
  let dropIdx = 0;
  let workingIdx = 0;

  return currentSets.map((set) => {
    if (set.setType === 'warmup') {
      return prevWarmupPairs[warmupIdx++] ?? null;
    }
    if (set.setType === 'dropset') {
      return prevDropPairs[dropIdx++] ?? null;
    }
    return prevWorkingPairs[workingIdx++] ?? null;
  });
}

/**
 * Returns the 1-based display number for working sets (1, 2, 3...) regardless of warmup or dropset sets,
 * or sided labels (`WR`, `WL`, `1R`, `1L`, `DR`, `DL`, `FR`, `FL`) for unilateral sets.
 */
export function getSetDisplayLabel(sets: WorkoutSet[], index: number): string {
  const target = sets[index];
  if (!target) return '';

  if (target.side) {
    if (target.setType === 'warmup') return `W${target.side}`;
    if (target.setType === 'dropset') return `D${target.side}`;
    if (target.setType === 'failure') return `F${target.side}`;

    const groups = groupUnilateralSets(sets);
    let workingGroupCount = 0;
    for (const g of groups) {
      const isWorkingGroup = g.sets.some(
        (s) => s.setType !== 'warmup' && s.setType !== 'dropset',
      );
      if (isWorkingGroup) {
        workingGroupCount += 1;
      }
      if (g.indices.includes(index)) {
        return `${Math.max(1, workingGroupCount)}${target.side}`;
      }
    }
    return `1${target.side}`;
  }

  if (target.setType === 'warmup') return 'W';
  if (target.setType === 'dropset') return 'D';
  if (target.setType === 'failure') return 'F';

  let workingCount = 0;
  for (let i = 0; i <= index; i += 1) {
    const st = sets[i]?.setType;
    if (st !== 'warmup' && st !== 'dropset') {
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
