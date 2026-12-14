import { generateId } from '../lib/id';
import { WARMUP_DEFAULT_RPE } from './effort';
import type { SetType, WorkoutSet } from './types';

export interface SetPairGroup {
  key: string;
  pairId: string | null;
  indices: number[];
  sets: WorkoutSet[];
}

/**
 * Groups unilateral R/L sets into logical set pairs (preserving order of first appearance).
 * Pairs sets with matching `pairId`, or adjacent `R` followed by `L` when `pairId` is absent.
 * Bilateral or unpaired sets form 1-element groups.
 */
export function groupUnilateralSets(sets: WorkoutSet[]): SetPairGroup[] {
  const groups: SetPairGroup[] = [];
  const byPairId = new Map<string, SetPairGroup>();
  const visited = new Set<number>();

  for (let i = 0; i < sets.length; i += 1) {
    if (visited.has(i)) continue;
    const set = sets[i];

    if (set.pairId) {
      let group = byPairId.get(set.pairId);
      if (!group) {
        group = { key: set.pairId, pairId: set.pairId, indices: [], sets: [] };
        byPairId.set(set.pairId, group);
        groups.push(group);
      }
      group.indices.push(i);
      group.sets.push(set);
      visited.add(i);
      continue;
    }

    if (
      set.side === 'R' &&
      i + 1 < sets.length &&
      !visited.has(i + 1) &&
      !sets[i + 1].pairId &&
      sets[i + 1].side === 'L'
    ) {
      groups.push({
        key: `${set.id}_${sets[i + 1].id}`,
        pairId: null,
        indices: [i, i + 1],
        sets: [set, sets[i + 1]],
      });
      visited.add(i);
      visited.add(i + 1);
      continue;
    }

    groups.push({
      key: set.id,
      pairId: null,
      indices: [i],
      sets: [set],
    });
    visited.add(i);
  }

  return groups;
}

export function countLogicalSets(sets: WorkoutSet[]): number {
  if (sets.length === 0) return 0;
  return groupUnilateralSets(sets).length;
}

export function createUnilateralPair(defaults?: {
  setType?: SetType;
  weightKg?: number | null;
  reps?: number | null;
  durationSec?: number | null;
  rpe?: number | null;
}): [WorkoutSet, WorkoutSet] {
  const pairId = generateId();
  const setType = defaults?.setType ?? 'working';
  const weightKg = defaults?.weightKg ?? null;
  const reps = defaults?.reps ?? null;
  const durationSec = defaults?.durationSec ?? null;
  const rpe = defaults?.rpe !== undefined ? defaults.rpe : setType === 'warmup' ? WARMUP_DEFAULT_RPE : null;

  return [
    {
      id: generateId(),
      setType,
      side: 'R',
      pairId,
      weightKg,
      reps,
      durationSec,
      rpe,
      completed: false,
      completedAt: null,
      prFlags: [],
    },
    {
      id: generateId(),
      setType,
      side: 'L',
      pairId,
      weightKg,
      reps,
      durationSec,
      rpe,
      completed: false,
      completedAt: null,
      prFlags: [],
    },
  ];
}

export function convertSetsToUnilateral(sets: WorkoutSet[]): WorkoutSet[] {
  if (sets.length === 0) {
    return createUnilateralPair();
  }

  const hasAnySide = sets.some((s) => s.side === 'R' || s.side === 'L');
  if (hasAnySide) {
    const groups = groupUnilateralSets(sets);
    const out: WorkoutSet[] = [];
    for (const g of groups) {
      const pairId = g.pairId ?? generateId();
      const existingR = g.sets.find((s) => s.side === 'R');
      const existingL = g.sets.find((s) => s.side === 'L');
      const base = existingR ?? existingL ?? g.sets[0];

      out.push(
        existingR
          ? { ...existingR, side: 'R', pairId }
          : {
              id: generateId(),
              setType: base.setType,
              side: 'R',
              pairId,
              weightKg: base.weightKg,
              reps: base.reps,
              durationSec: base.durationSec,
              rpe: null,
              completed: false,
              completedAt: null,
              prFlags: [],
            },
      );
      out.push(
        existingL
          ? { ...existingL, side: 'L', pairId }
          : {
              id: generateId(),
              setType: base.setType,
              side: 'L',
              pairId,
              weightKg: base.weightKg,
              reps: base.reps,
              durationSec: base.durationSec,
              rpe: null,
              completed: false,
              completedAt: null,
              prFlags: [],
            },
      );
    }
    return out;
  }

  const out: WorkoutSet[] = [];
  for (const s of sets) {
    const pairId = generateId();
    out.push({ ...s, side: 'R', pairId });
    out.push({
      id: generateId(),
      setType: s.setType,
      side: 'L',
      pairId,
      weightKg: s.weightKg,
      reps: s.reps,
      durationSec: s.durationSec,
      rpe: null,
      completed: false,
      completedAt: null,
      prFlags: [],
    });
  }
  return out;
}

export function convertSetsToBilateral(sets: WorkoutSet[]): WorkoutSet[] {
  const groups = groupUnilateralSets(sets);
  return groups.map((g) => {
    const right = g.sets.find((s) => s.side === 'R');
    const left = g.sets.find((s) => s.side === 'L');
    let chosen: WorkoutSet;
    if (right && left) {
      chosen = !right.completed && left.completed ? left : right;
    } else {
      chosen = right ?? left ?? g.sets[0];
    }
    const { side: _side, pairId: _pairId, ...rest } = chosen;
    return rest;
  });
}

export function isPairCompleted(sets: WorkoutSet[], index: number): boolean {
  const groups = groupUnilateralSets(sets);
  const group = groups.find((g) => g.indices.includes(index));
  if (!group) return false;
  return group.sets.every((s) => s.completed);
}
